"""考研测试平台 - 规则引擎：薄弱点分析器。

根据用户的测试作答结果，识别薄弱知识点，并按优先级排序；
StudyPlanGenerator 则基于薄弱点生成个性化的每日复习计划。
"""
from typing import List, Dict, Any, Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.models.question import Question
from app.models.subject import KnowledgePoint
from app.models.test import TestSession, TestAnswer


class WeakPointAnalyzer:
    """薄弱点分析器。

    通过用户的测试作答记录，按知识点聚合正确率，结合知识点本身的
    重要性(importance)与考频(frequency)计算优先级，输出薄弱知识点列表。
    """

    # 正确率低于该阈值的知识点判定为薄弱点
    WEAK_THRESHOLD = 0.6  # 60%

    # 高频考点权重基数（考频越高，权重越大）
    HIGH_FREQUENCY_WEIGHT = 1.5

    # 最小作答次数，避免样本过少导致的不准确
    MIN_ATTEMPTS = 2

    def __init__(self, db: AsyncSession):
        self.db = db

    async def analyze_user_weak_points(
        self,
        user_id: UUID,
        subject_id: Optional[UUID] = None,
        days: int = 30,
    ) -> List[Dict[str, Any]]:
        """分析用户的薄弱知识点。

        Args:
            user_id: 用户ID
            subject_id: 科目ID（可选，不指定则分析所有科目）
            days: 分析最近多少天内的数据

        Returns:
            薄弱知识点列表，按优先级降序排列
        """
        query = (
            select(TestAnswer)
            .join(TestSession, TestAnswer.test_session_id == TestSession.id)
            .where(
                TestSession.user_id == user_id,
                TestSession.status == "completed",
            )
        )

        if subject_id:
            query = query.where(TestSession.subject_id == subject_id)

        result = await self.db.execute(query)
        answers = result.scalars().all()

        if not answers:
            return []

        # 按知识点聚合统计
        kp_stats = await self._aggregate_knowledge_point_stats(answers)

        # 计算优先级分数
        weak_points = await self._calculate_priority_scores(kp_stats)

        # 按优先级降序排列
        weak_points.sort(key=lambda x: x["priority_score"], reverse=True)

        return weak_points

    async def _aggregate_knowledge_point_stats(
        self,
        answers: List[TestAnswer],
    ) -> Dict[str, Dict[str, Any]]:
        """聚合每个知识点的统计数据。"""
        kp_stats: Dict[str, Dict[str, Any]] = {}

        for answer in answers:
            # 获取题目信息
            result = await self.db.execute(
                select(Question).where(Question.id == answer.question_id)
            )
            question = result.scalar_one_or_none()

            # 题目可能未关联知识点，跳过
            if not question or not question.knowledge_point_id:
                continue

            kp_id = question.knowledge_point_id
            if kp_id not in kp_stats:
                kp_stats[kp_id] = {
                    "kp_id": kp_id,
                    "total_attempts": 0,
                    "correct_attempts": 0,
                    "total_score": 0.0,
                    "exam_frequency": 0,
                }

            kp_stats[kp_id]["total_attempts"] += 1
            if answer.is_correct:
                kp_stats[kp_id]["correct_attempts"] += 1
                kp_stats[kp_id]["total_score"] += answer.score

        return kp_stats

    async def _calculate_priority_scores(
        self,
        kp_stats: Dict[str, Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """计算每个知识点的优先级分数（从数据库获取真实权重）。"""
        weak_points: List[Dict[str, Any]] = []

        # 批量查询知识点的权重信息
        kp_ids = [UUID(kp_id) for kp_id in kp_stats.keys()]

        result = await self.db.execute(
            select(KnowledgePoint).where(KnowledgePoint.id.in_(kp_ids))
        )
        kps = result.scalars().all()
        kp_map = {str(kp.id): kp for kp in kps}

        for kp_id, stats in kp_stats.items():
            # 跳过作答次数过少的考点
            if stats["total_attempts"] < self.MIN_ATTEMPTS:
                continue

            # 计算正确率
            accuracy = stats["correct_attempts"] / stats["total_attempts"]

            # 获取真实的考点权重
            kp_info = kp_map.get(kp_id)
            if kp_info:
                # 使用数据库中的真实考频/重要性
                freq = kp_info.frequency or 0
                exam_frequency_weight = (
                    (freq / 5.0) * self.HIGH_FREQUENCY_WEIGHT
                    if freq > 0
                    else self.HIGH_FREQUENCY_WEIGHT
                )
                importance = kp_info.importance if kp_info.importance else 1.0
            else:
                # 若未找到知识点信息，使用默认值
                exam_frequency_weight = self.HIGH_FREQUENCY_WEIGHT
                importance = 1.0

            # 优先级分数 = (1 - 正确率) × 高频权重 × 重要性权重 × 100
            # 分数越高，说明越需要加强
            priority_score = (1 - accuracy) * exam_frequency_weight * importance * 100

            # 仅保留薄弱知识点（正确率 < 阈值）
            if accuracy < self.WEAK_THRESHOLD:
                weak_points.append(
                    {
                        "kp_id": kp_id,
                        "accuracy": round(accuracy, 4),
                        "total_attempts": stats["total_attempts"],
                        "correct_attempts": stats["correct_attempts"],
                        "priority_score": round(priority_score, 2),
                        "diagnosis": self._get_diagnosis(accuracy),
                    }
                )

        return weak_points

    def _get_diagnosis(self, accuracy: float) -> str:
        """根据正确率给出诊断建议。"""
        if accuracy < 0.3:
            return "概念理解不清，需要系统学习基础知识"
        elif accuracy < 0.5:
            return "基础薄弱，需要加强练习"
        elif accuracy < 0.6:
            return "部分掌握，需要针对薄弱点强化"
        else:
            return "接近达标，需要巩固提升"

    async def get_prerequisite_knowledge(self, kp_id: str) -> List[str]:
        """获取知识点的前置知识点（用于推荐学习路径）。"""
        result = await self.db.execute(
            select(KnowledgePoint).where(KnowledgePoint.id == UUID(kp_id))
        )
        kp = result.scalar_one_or_none()

        if not kp or not kp.parent_id:
            return []

        # 返回父知识点 ID
        return [kp.parent_id]


class StudyPlanGenerator:
    """学习计划生成器。

    基于薄弱点优先级，分配复习时间并生成每日任务。
    """

    # 复习阶段配置
    PHASE_CONFIG = {
        "foundation": {
            "name": "基础阶段",
            "days": 30,
            "daily_tasks": [
                {"type": "review", "hours": 1.5, "description": "知识点系统学习"},
                {"type": "practice", "hours": 1.0, "description": "基础题目练习"},
                {"type": "error_review", "hours": 0.5, "description": "错题回顾"},
            ],
        },
        "reinforce": {
            "name": "强化阶段",
            "days": 40,
            "daily_tasks": [
                {"type": "review", "hours": 1.0, "description": "重点知识强化"},
                {"type": "practice", "hours": 1.5, "description": "综合题目练习"},
                {"type": "mock_test", "hours": 0.5, "description": "阶段测试"},
            ],
        },
        "sprint": {
            "name": "冲刺阶段",
            "days": 20,
            "daily_tasks": [
                {"type": "review", "hours": 1.0, "description": "高频考点速记"},
                {"type": "practice", "hours": 1.0, "description": "真题演练"},
                {"type": "mock_test", "hours": 1.0, "description": "模拟考试"},
            ],
        },
    }

    def __init__(self, db: AsyncSession):
        self.db = db

    async def generate_plan(
        self,
        user_id: UUID,
        weak_points: List[Dict[str, Any]],
        phase: str = "foundation",
        total_days: int = 30,
        daily_study_hours: int = 3,
        target_score: int = 120,
    ) -> Dict[str, Any]:
        """生成学习计划。

        Args:
            user_id: 用户ID
            weak_points: 薄弱知识点列表
            phase: 复习阶段
            total_days: 计划总天数
            daily_study_hours: 每日学习时长
            target_score: 目标分数

        Returns:
            学习计划详情
        """
        phase_config = self.PHASE_CONFIG.get(phase, self.PHASE_CONFIG["foundation"])

        # 计算每个薄弱点的分配时间
        kp_time_distribution = self._distribute_time(
            weak_points, total_days, daily_study_hours
        )

        # 生成每日任务
        daily_tasks = self._generate_daily_tasks(
            weak_points, kp_time_distribution, phase_config, total_days
        )

        # 计算里程碑
        milestones = self._calculate_milestones(phase, total_days)

        return {
            "phase": phase,
            "phase_name": phase_config["name"],
            "total_days": total_days,
            "daily_study_hours": daily_study_hours,
            "target_score": target_score,
            "weak_points_count": len(weak_points),
            "total_tasks": len(daily_tasks),
            "weak_points": weak_points[:10],  # 最多保留10个薄弱点
            "daily_tasks": daily_tasks,
            "milestones": milestones,
        }

    def _distribute_time(
        self,
        weak_points: List[Dict[str, Any]],
        total_days: int,
        daily_study_hours: float,
    ) -> Dict[str, float]:
        """根据优先级分配复习时间。"""
        total_hours = total_days * daily_study_hours

        # 计算总优先级
        total_priority = sum(wp["priority_score"] for wp in weak_points)

        if total_priority == 0:
            # 平均分配
            return {
                wp["kp_id"]: total_hours / len(weak_points) for wp in weak_points
            }

        # 按优先级比例分配
        time_distribution: Dict[str, float] = {}
        for wp in weak_points:
            ratio = wp["priority_score"] / total_priority
            time_distribution[wp["kp_id"]] = total_hours * ratio

        return time_distribution

    def _generate_daily_tasks(
        self,
        weak_points: List[Dict[str, Any]],
        time_distribution: Dict[str, float],
        phase_config: Dict[str, Any],
        total_days: int,
    ) -> List[Dict[str, Any]]:
        """生成每日任务。"""
        tasks: List[Dict[str, Any]] = []

        for day in range(1, total_days + 1):
            for task_config in phase_config["daily_tasks"]:
                # 选择当天重点学习的知识点
                target_kp = self._select_daily_kp(weak_points, time_distribution, day)

                task = {
                    "day_index": day,
                    "type": task_config["type"],
                    "hours": task_config["hours"],
                    "description": task_config["description"],
                    "knowledge_point_id": target_kp,
                    "status": "pending",
                }
                tasks.append(task)

        return tasks

    def _select_daily_kp(
        self,
        weak_points: List[Dict[str, Any]],
        time_distribution: Dict[str, float],
        day: int,
    ) -> Optional[str]:
        """选择当天重点学习的知识点。"""
        if not weak_points:
            return None

        # 轮转选择，保证每个薄弱点都能覆盖
        index = (day - 1) % len(weak_points)
        return weak_points[index]["kp_id"]

    def _calculate_milestones(
        self,
        phase: str,
        total_days: int,
    ) -> List[Dict[str, Any]]:
        """计算里程碑节点。"""
        if phase == "foundation":
            milestones = [
                {"day": 7, "name": "第一周完成", "description": "完成基础知识梳理"},
                {"day": 15, "name": "第二周完成", "description": "完成第一轮全面复习"},
                {"day": 30, "name": "基础阶段结束", "description": "进行阶段性测试"},
            ]
        elif phase == "reinforce":
            milestones = [
                {"day": 10, "name": "第一阶段完成", "description": "完成专项强化"},
                {"day": 25, "name": "第二阶段完成", "description": "完成综合提升"},
                {"day": 40, "name": "强化阶段结束", "description": "进入冲刺模考"},
            ]
        else:  # sprint
            milestones = [
                {"day": 7, "name": "冲刺开始", "description": "高频考点速记"},
                {"day": 14, "name": "真题演练", "description": "完成近年真题"},
                {"day": 20, "name": "最后冲刺", "description": "模拟考试+查漏补缺"},
            ]

        return [m for m in milestones if m["day"] <= total_days]
