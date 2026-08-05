"""""""鑰冪爺娴嬭瘯骞冲彴 - Celery 寮傛浠诲姟
鐖櫕璋冨害銆侀搴撴洿鏂般侀偖浠堕氱煡""""""""""from celery import Celery
from celery.schedules import crontab
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)

# 鍒涘缓 Celery 搴旂敤
celery_app = Celery(""""kaoyan_tasks",
    broker="redis://:kaoyan2026@localhost:6379/0",
    backend="redis://:kaoyan2026@localhost:6379/1",
)

# Celery 閰嶇疆
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Shanghai",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 灏忔椂瓒呮椂
    worker_prefetch_multiplier=1,
    task_acks_late=True,  # 浠诲姟瀹屾垚鍚庡啀纭
)

# 瀹氭椂浠诲姟閰嶇疆
celery_app.conf.beat_schedule = {
    # 姣忓鍑屾櫒 2 鐐硅繍琛屽叏閲忕埇鍙?    "crawl-daily-full": {
        "task": "app.tasks.crawler_tasks.run_full_crawl",
        "schedule": crontab(hour=2, minute=0),
        "options": {"queue": "crawler"},
    },
    # 姣忓皬鏃惰繍琛屽閲忕埇鍙?    "crawl-hourly-incremental": {
        "task": "app.tasks.crawler_tasks.run_incremental_crawl",
        "schedule": crontab(minute=0),
        "options": {"queue": "crawler"},
    },
    # 姣忓鏃笂 8 鐐瑰彂閫佸涔犳彁閱?    "send-study-reminder": {
        "task": "app.tasks.notification_tasks.send_study_reminder",
        "schedule": crontab(hour=8, minute=0),
        "options": {"queue": "notification"},
    },
    # 姣忓懆涓鏃笂 9 鐐瑰彂閫佸懆鎶?    "send-weekly-report": {
        "task": "app.tasks.notification_tasks.send_weekly_report",
        "schedule": crontab(hour=9, minute=0, day_of_week=1),
        "options": {"queue": "notification"},
    },
}

# ============= 鐖櫕浠诲姟 =============

@celery_app.task(bind=True, max_retries=3, default_retry_delay=300)
def run_full_crawl(self):
    """""""鍏噺鐖彇浠诲姟
    姣忓鍑屾櫒杩愯锛岀埇鍙栨墍鏈夋暟鎹簮鐨勬渶鏂板唴瀹?""""""""""logger.info(""""寮濮嬪叏閲忕埇鍙栦换鍔?)
    
    try:
        from app.services.crawler_manager import CrawlerManager
        from app.services.question_parser import QuestionParser
        
        # 鍒濆鍖栫埇铏鐞嗗櫒
        crawler_manager = CrawlerManager()
        
        # 杩愯鎵鏈夌埇铏?        async def _run():
            return await crawler_manager.run_all()
        
        # 鐢变簬 Celery 浠诲姟涓嶆敮鎸佺洿鎺繍琛?async锛岃繖閲岀敤 asyncio
        import asyncio
        results = asyncio.run(_run())
        
        # 瑙瀽缁撴灉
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
        
        logger.info(f"鍏噺鐖彇瀹屾垚锛屽叡瑙瀽 {len(parsed_questions)} 閬撻鐩?)
        
        # TODO: 瀛樺叆鏁版嵁搴擄紙闇瑕佽皟鐢暟鎹簱鏈嶅姟锛?        # await save_questions_to_db(parsed_questions)
        
        return {
            "status": "success",
            "crawled": len(results),
            "parsed": len(parsed_questions),
            "timestamp": datetime.now().isoformat(),
        }
    
    except Exception as e:
        logger.error(f"鍏噺鐖彇澶辫触: {e}")
        raise self.retry(exc=e)

@celery_app.task(bind=True, max_retries=3)
def run_incremental_crawl(self, source: str = None):
    """""""澧為噺鐖彇浠诲姟
    姣忓皬鏃惰繍琛岋紝鍙埇鍙栨洿鏂板唴瀹?""""""""""logger.info(f""""寮濮嬪閲忕埇鍙栦换鍔? source={source}")
    
    try:
        from app.services.crawler_manager import CrawlerManager
        
        crawler_manager = CrawlerManager()
        
        if source:
            async def _run():
                return await crawler_manager.run_crawler(source)
            
            import asyncio
            results = asyncio.run(_run())
        else:
            # 鍙繍琛岄珮浼樺厛绾埇铏?            async def _run():
                tasks = []
                for name, config in crawler_manager.crawlers.items():
                    if config.enabled and config.priority >= 4:
                        tasks.append(crawler_manager.run_crawler(name))
                return await asyncio.gather(*tasks)
            
            import asyncio
            all_results = asyncio.run(_run())
            results = [r for sublist in all_results for r in sublist]
        
        logger.info(f"澧為噺鐖彇瀹屾垚锛岃幏鍙?{len(results)} 鏉暟鎹?)
        
        return {
            "status": "success",
            "crawled": len(results),
            "timestamp": datetime.now().isoformat(),
        }
    
    except Exception as e:
        logger.error(f"澧為噺鐖彇澶辫触: {e}")
        raise self.retry(exc=e)

# ============= 閫氱煡浠诲姟 =============

@celery_app.task
def send_study_reminder(user_id: str):
    """""""鍙戦佸涔犳彁閱?    姣忓鏃笂鎻愰啋鐢埛瀹屾垚浠婃棩瀛範浠诲姟""""""""""logger.info(f""""鍙戦佸涔犳彁閱? user_id={user_id}")
    
    try:
        # TODO: 璋冪敤鏁版嵁搴撹幏鍙栫敤鎴蜂俊鎭拰浠婃棩浠诲姟
        # TODO: 鍙戦侀偖浠?鐭俊/鎺侀氱煡
        
        return {
            "status": "success",
            "user_id": user_id,
            "sent_at": datetime.now().isoformat(),
        }
    
    except Exception as e:
        logger.error(f"鍙戦佸涔犳彁閱掑璐? {e}")
        raise

@celery_app.task
def send_weekly_report(user_id: str):
    """""""鍙戦佸懆鎶?    姣忓懆姹囨荤敤鎴风殑瀛範鎯呭喌""""""""""logger.info(f""""鍙戦佸懆鎶? user_id={user_id}")
    
    try:
        # TODO: 姹囨绘湰鍛涔犳暟鎹?        # TODO: 鐢熸垚鍛姤鍐呭
        # TODO: 鍙戦侀偖浠?        
        return {
            "status": "success",
            "user_id": user_id,
            "period": "weekly",
            "sent_at": datetime.now().isoformat(),
        }
    
    except Exception as e:
        logger.error(f"鍙戦佸懆鎶璐? {e}")
        raise

@celery_app.task
def notify_question_added(question_count: int, source: str):
    """""""閫氱煡棰樺簱鏇存柊
    褰撴柊棰樼洰鍏簱鏃堕氱煡绠悊鍛?""""""""""logger.info(f""""棰樺簱鏇存柊閫氱煡: {question_count} 閬撴柊棰樼洰 from {source}")
    
    # TODO: 鍙戦侀拤閽?浼佷笟寰俊/閭欢閫氱煡
    pass

# ============= 鏁版嵁鍚屾浠诲姟 =============

@celery_app.task
def sync_question_embeddings():
    """""""鍚屾棰樼洰鍚戦噺
    涓烘墍鏈夐鐩敓鎴?鏇存柊鍚戦噺宓屽叆""""""""""logger.info(""""寮濮嬪悓姝鐩悜閲?)
    
    try:
        # TODO: 璋冪敤 sentence-transformers 鐢熸垚鍚戦噺
        # TODO: 鏇存柊鏁版嵁搴撲腑鐨?embedding 瀛楁
        
        return {
            "status": "success",
            "timestamp": datetime.now().isoformat(),
        }
    
    except Exception as e:
        logger.error(f"鍚屾棰樼洰鍚戦噺澶辫触: {e}")
        raise

# ============= 鍋悍妫鏌?=============

@celery_app.task
def health_check():
    """鍋悍妫鏌换鍔?""""return {"""status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "celery": "running",
    }
