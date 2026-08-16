"""考研测试平台 - Celery 异步任务。

爬虫调度、库更新、提醒通知、向量同步等。
"""
from celery import Celery
from celery.schedules import crontab
from datetime import datetime, timedelta
import logging
import re
import unicodedata
import uuid

logger = logging.getLogger(__name__)

# 创建 Celery 应用
celery_app = Celery(
    "kaoyan_tasks",
    broker="redis://:kaoyan2026@localhost:6379/0",
    backend="redis://:kaoyan2026@localhost:6379/1",
)

# Celery 配置
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Shanghai",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 小时超时
    worker_prefetch_multiplier=1,
    task_acks_late=True,  # 任务完成后再确认
)

# 定时任务配置
celery_app.conf.beat_schedule = {
    # 每天凌晨 2 点运行全量爬取
    "crawl-daily-full": {
        "task": "app.tasks.crawler_tasks.run_full_crawl",
        "schedule": crontab(hour=2, minute=0),
        "options": {"queue": "crawler"},
    },
    # 每小时运行增量爬取
    "crawl-hourly-incremental": {
        "task": "app.tasks.crawler_tasks.run_incremental_crawl",
        "schedule": crontab(minute=0),
        "options": {"queue": "crawler"},
    },
    # 每天早上 8 点发送学习提醒
    "send-study-reminder": {
        "task": "app.tasks.notification_tasks.send_study_reminder",
        "schedule": crontab(hour=8, minute=0),
        "options": {"queue": "notification"},
    },
    # 每周一上午 9 点发送周报
    "send-weekly-report": {
        "task": "app.tasks.notification_tasks.send_weekly_report",
        "schedule": crontab(hour=9, minute=0, day_of_week=1),
        "options": {"queue": "notification"},
    },
}

# ============= 辅助函数 =============

async def _save_parsed_questions(parsed_questions, results) -> tuple[int, int, int]:
    """解析爬取结果并幂等入库。

    Returns:
        (imported, skipped, errors)
    """
    from sqlalchemy import select
    from app.core.database import AsyncSessionLocal
    from app.models.question import Question
    from app.models.subject import Subject

    def _normalize(text: str) -> str:
        text = unicodedata.normalize("NFKC", text or "")
        text = re.sub(r"\s+", "", text)
        return text.lower()

    imported = 0
    skipped = 0
    errors = 0

    async with AsyncSessionLocal() as db:
        # 加载已有题目的归一化 content
        existing_result = await db.execute(select(Question.content))
        existing_norms = {_normalize(row[0]) for row in existing_result.all()}

        for pq in parsed_questions:
            try:
                norm = _normalize(pq.stem)
                if norm in existing_norms:
                    skipped += 1
                    continue

                # 查找或创建目标科目（从第一个爬取结果的元数据推断）
                # 简单策略：用第一个有效结果的 source 映射科目
                subj_result = await db.execute(select(Subject).limit(1))
                subject = subj_result.scalar_one_or_none()
                if not subject:
                    errors += 1
                    continue

                q = Question(
                    id=str(uuid.uuid4()),
                    subject_id=subject.id,
                    type=pq.type.value if hasattr(pq.type, 'value') else str(pq.type),
                    difficulty=pq.difficulty.value if hasattr(pq.difficulty, 'value') else "medium",
                    content=pq.stem,
                    options=pq.options if isinstance(pq.options, dict) else None,
                    answer=pq.correct_answer,
                    analysis=pq.analysis or "",
                    source=pq.source or "",
                    year=pq.year or 2024,
                )
                db.add(q)
                existing_norms.add(norm)
                imported += 1
            except Exception:
                errors += 1

        await db.commit()

    return imported, skipped, errors


# ============= 爬虫任务 =============

@celery_app.task(bind=True, max_retries=3, default_retry_delay=300)
def run_full_crawl(self):
    """全量爬取任务。

    每天运行，爬取所有数据源的最新内容。
    """
    logger.info("开始全量爬取任务")

    try:
        from app.services.crawler_manager import CrawlerManager
        from app.services.question_parser import QuestionParser

        # 初始化爬虫管理器
        crawler_manager = CrawlerManager()

        # 运行所有爬虫
        async def _run():
            return await crawler_manager.run_all()

        # 由于 Celery 任务不直接支持 async，这里用 asyncio
        import asyncio
        results = asyncio.run(_run())

        # 解析结果
        parser = QuestionParser()
        parsed_questions = []

        for result in results:
            if result.error:
                continue

            questions = parser.parse(result.content, result.metadata)
            for q in questions:
                is_valid, _ = parser.validate(q)
                if is_valid:
                    parsed_questions.append(q)

        logger.info(f"全量爬取完成，共解析 {len(parsed_questions)} 道题目")

        # 存入数据库
        imported, skipped, errors = asyncio.run(_save_parsed_questions(parsed_questions, results))
        logger.info(f"入库完成: imported={imported}, skipped={skipped}, errors={errors}")

        return {
            "status": "success",
            "crawled": len(results),
            "parsed": len(parsed_questions),
            "imported": imported,
            "skipped": skipped,
            "errors": errors,
            "timestamp": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"全量爬取失败: {e}")
        raise self.retry(exc=e)


@celery_app.task(bind=True, max_retries=3)
def run_incremental_crawl(self, source: str = None):
    """增量爬取任务。

    每小时运行，只爬取更新内容。
    """
    logger.info(f"开始增量爬取任务 source={source}")

    try:
        from app.services.crawler_manager import CrawlerManager

        crawler_manager = CrawlerManager()

        if source:
            async def _run():
                return await crawler_manager.run_crawler(source)

            import asyncio
            results = asyncio.run(_run())
        else:
            # 只运行高优先级爬虫
            async def _run():
                tasks = []
                for name, config in crawler_manager.crawlers.items():
                    if config.enabled and config.priority >= 4:
                        tasks.append(crawler_manager.run_crawler(name))
                return await asyncio.gather(*tasks)

            import asyncio
            all_results = asyncio.run(_run())
            results = [r for sublist in all_results for r in sublist]

        logger.info(f"增量爬取完成，获取 {len(results)} 条数据")

        return {
            "status": "success",
            "crawled": len(results),
            "timestamp": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"增量爬取失败: {e}")
        raise self.retry(exc=e)


# ============= 通知任务 =============

@celery_app.task
def send_study_reminder(user_id: str):
    """发送学习提醒。

    每天早上提醒用户完成今日学习任务。
    """
    logger.info(f"发送学习提醒 user_id={user_id}")

    try:
        # TODO: 调用数据库获取用户信息和今日任务
        # TODO: 发送邮件/微信/通知

        return {
            "status": "success",
            "user_id": user_id,
            "sent_at": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"发送学习提醒失败: {e}")
        raise


@celery_app.task
def send_weekly_report(user_id: str):
    """发送周报。

    每周汇总用户的学习情况。
    """
    logger.info(f"发送周报 user_id={user_id}")

    try:
        # TODO: 汇总本周学习数据
        # TODO: 生成报告内容
        # TODO: 发送邮件

        return {
            "status": "success",
            "user_id": user_id,
            "period": "weekly",
            "sent_at": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"发送周报失败: {e}")
        raise


@celery_app.task
def notify_question_added(question_count: int, source: str):
    """通知题库更新。

    当新题目入库时通知管理员。
    """
    logger.info(f"题库更新通知: {question_count} 道新题目 from {source}")

    # TODO: 发送企业微信/邮件通知
    pass


# ============= 数据同步任务 =============

@celery_app.task
def sync_question_embeddings():
    """同步题目向量。

    为所有题目更新向量嵌入。
    """
    logger.info("开始同步题目向量")

    try:
        # TODO: 调用 sentence-transformers 生成向量
        # TODO: 更新数据库中的 embedding 字段

        return {
            "status": "success",
            "timestamp": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"同步题目向量失败: {e}")
        raise


# ============= 健康检查 =============

@celery_app.task
def health_check():
    """健康检查任务。"""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "celery": "running",
    }
