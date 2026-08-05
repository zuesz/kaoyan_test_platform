from sqlalchemy import Column, String, Integer, ForeignKey, Enum as SQLEnum, DateTime, Text, Boolean
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base

class PlanPhase(str, enum.Enum):
    """"""复习阶段"""""""""FOUNDATION =""""foundation""""# 基础阶段30天
    REINFORCE =""""reinforce""""# 强化阶段40天
    SPRINT =""""sprint""""# 冲刺阶段20天

class TaskType(str, enum.Enum):"""""""""任务类型"""""""""REVIEW =""""review""""# 知识点复习
    PRACTICE =""""practice""""# 习题练习
    ERROR_REVIEW =""""error_review""""# 错题回顾
    MOCK_TEST =""""mock_test""""# 模拟测试

class TaskStatus(str, enum.Enum):"""""""""任务状态"""""""""PENDING =""""pending""""# 待完成
    IN_PROGRESS =""""in_progress""""# 进行中
    COMPLETED =""""completed""""# 已完成
    SKIPPED =""""skipped""""# 已跳过

class StudyPlan(Base):"""""""""学习计划模型"""""""""__tablename__ =""""study_plans""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey(""""users.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 阶段信息
    phase = Column(SQLEnum(PlanPhase), default=PlanPhase.FOUNDATION, nullable=False)
    total_days = Column(Integer, default=30)
    
    # 薄弱点分析结果
    weak_points = Column(JSONB, default=list)  # [{"kp_id": "uuid", "accuracy": 0.45, "priority_score": 8.5}]
    
    # 计划配置
    daily_study_hours = Column(Integer, default=3)  # 每日学习时长小时
    target_score = Column(Integer, default=120)  # 目标分数
    
    # 进度
    completed_days = Column(Integer, default=0)
    total_tasks = Column(Integer, default=0)
    completed_tasks = Column(Integer, default=0)
    
    # 时间
    start_date = Column(DateTime, default=datetime.utcnow)
    end_date = Column(DateTime, nullable=True)
    generated_at = Column(DateTime, default=datetime.utcnow)
    
    is_active = Column(Boolean, default=True, index=True)
    
    # Relationships
    user = relationship("User", back_populates="study_plans")
    tasks = relationship("PlanTask", back_populates="plan", cascade="all, delete-orphan")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "phase": self.phase.value,
            "total_days": self.total_days,
            "weak_points": self.weak_points,
            "daily_study_hours": self.daily_study_hours,
            "target_score": self.target_score,
            "completed_days": self.completed_days,
            "total_tasks": self.total_tasks,
            "completed_tasks": self.completed_tasks,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "is_active": self.is_active,
        }

class PlanTask(Base):
    """"""计划任务模型"""""""""__tablename__ =""""plan_tasks""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    plan_id = Column(UUID(as_uuid=True), ForeignKey(""""study_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 任务信息
    type = Column(SQLEnum(TaskType), default=TaskType.REVIEW, nullable=False)
    day_index = Column(Integer, default=1)  # 第几天
    order = Column(Integer, default=1)  # 当天任务顺序
    
    # 任务内容
    knowledge_point_id = Column(UUID(as_uuid=True), nullable=True)  # 知识点ID
    knowledge_point_name = Column(String(200), nullable=True)
    question_ids = Column(JSONB, default=list)  # 题目ID列表
    
    # 状态
    status = Column(SQLEnum(TaskStatus), default=TaskStatus.PENDING, index=True)
    
    # 时间
    scheduled_date = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    time_spent = Column(Integer, default=0)  # 实际用时分钟
    
    # 结果
    score = Column(Integer, nullable=True)  # 得分如果是练习/测试
    accuracy = Column(Integer, nullable=True)  # 正确率
    
    # 关系
    plan = relationship("StudyPlan", back_populates="tasks")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "plan_id": str(self.plan_id),
            "type": self.type.value,
            "day_index": self.day_index,
            "order": self.order,
            "knowledge_point_id": str(self.knowledge_point_id) if self.knowledge_point_id else None,
            "knowledge_point_name": self.knowledge_point_name,
            "question_ids": self.question_ids,
            "status": self.status.value,
            "scheduled_date": self.scheduled_date.isoformat() if self.scheduled_date else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "time_spent": self.time_spent,
            "score": self.score,
            "accuracy": self.accuracy,
        }
