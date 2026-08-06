"""Study plan and task models."""
from sqlalchemy import Column, String, Integer, Float, ForeignKey, DateTime, Text, JSON
from sqlalchemy.orm import relationship, synonym
from datetime import datetime
import uuid

from app.core.database import Base


class StudyPlan(Base):
    """Study plan model."""
    __tablename__ = "study_plans"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = Column(String(36), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True, index=True)
    name = Column(String(200), nullable=False, index=True)
    description = Column(Text, nullable=True)
    phase = Column(String(50), default="basic", nullable=False)
    status = Column(String(20), default="active", nullable=False)
    target_score = Column(Float, default=70.0, nullable=False)
    start_date = Column(DateTime, nullable=True)
    end_date = Column(DateTime, nullable=True)
    target_date = Column(DateTime, nullable=True)
    daily_hours = Column(Float, default=4.0, nullable=False)
    progress = Column(Float, default=0.0, nullable=False)
    total_tasks = Column(Integer, default=0, nullable=False)
    completed_tasks = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Virtual: 'title' is a synonym for 'name' (title used in API, name is DB column)
    title = synonym('name')

    # Relationships
    user = relationship("User", back_populates="study_plans")
    subject = relationship("Subject")
    tasks = relationship("PlanTask", back_populates="study_plan", cascade="all, delete-orphan")

    @property
    def phase_name(self) -> str:
        names = {
            "preparation": "准备阶段",
            "basic": "基础阶段",
            "intensive": "强化阶段",
            "advanced": "冲刺阶段",
            "mock_exam": "模拟考试",
            "review": "复习回顾",
        }
        return names.get(self.phase, self.phase)

    @property
    def total_days(self) -> int:
        if self.start_date and self.end_date:
            return (self.end_date - self.start_date).days + 1
        if self.start_date and self.target_date:
            return (self.target_date - self.start_date).days + 1
        return 0

    def update_progress(self):
        if self.total_tasks > 0:
            self.progress = (self.completed_tasks / self.total_tasks) * 100

    def __repr__(self):
        return f"<StudyPlan {self.name}>"


class PlanTask(Base):
    """Plan task model."""
    __tablename__ = "plan_tasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    study_plan_id = Column(String(36), ForeignKey("study_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), default="practice", nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    knowledge_point_ids = Column(JSON, default=list, nullable=False)
    resource_url = Column(String(500), nullable=True)
    scheduled_date = Column(DateTime, nullable=True)
    completed_date = Column(DateTime, nullable=True)
    expected_duration = Column(Integer, nullable=True)
    actual_duration = Column(Integer, nullable=True)
    priority = Column(Integer, default=3, nullable=False)
    status = Column(String(20), default="pending", nullable=False)
    day_index = Column(Integer, default=0, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    study_plan = relationship("StudyPlan", back_populates="tasks")

    @property
    def hours(self) -> float:
        if self.expected_duration:
            return round(self.expected_duration / 60, 1)
        return 0.0

    def complete(self):
        self.status = "completed"
        self.completed_date = datetime.utcnow()

    def __repr__(self):
        return f"<PlanTask {self.title}>"
