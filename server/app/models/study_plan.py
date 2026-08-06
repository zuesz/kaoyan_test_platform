"""Study plan and task models."""
from sqlalchemy import Column, String, Integer, Float, ForeignKey, DateTime, Text, Enum as SQLEnum, JSON, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class PlanPhase(str, enum.Enum):
    """Study plan phase enumeration."""
    PREPARATION = "preparation"
    BASIC = "basic"
    INTENSIVE = "intensive"
    ADVANCED = "advanced"
    MOCK_EXAM = "mock_exam"
    REVIEW = "review"


class PlanStatus(str, enum.Enum):
    """Plan status enumeration."""
    ACTIVE = "active"
    PAUSED = "paused"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class TaskStatus(str, enum.Enum):
    """Task status enumeration."""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"


class TaskType(str, enum.Enum):
    """Task type enumeration."""
    VIDEO = "video"
    READING = "reading"
    PRACTICE = "practice"
    REVIEW = "review"
    MOCK_TEST = "mock_test"
    OTHER = "other"


class StudyPlan(Base):
    """Study plan model."""
    __tablename__ = "study_plans"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    phase = Column(SQLEnum(PlanPhase), default=PlanPhase.BASIC, nullable=False)
    status = Column(SQLEnum(PlanStatus), default=PlanStatus.ACTIVE, nullable=False)
    target_date = Column(DateTime, nullable=True)
    daily_hours = Column(Float, default=4.0, nullable=False)
    progress = Column(Float, default=0.0, nullable=False)  # 0-100
    total_tasks = Column(Integer, default=0, nullable=False)
    completed_tasks = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    user = relationship("User", back_populates="study_plans")
    tasks = relationship("PlanTask", back_populates="study_plan", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<StudyPlan {self.name}>"

    def update_progress(self):
        """Update plan progress."""
        if self.total_tasks > 0:
            self.progress = (self.completed_tasks / self.total_tasks) * 100


class PlanTask(Base):
    """Plan task model."""
    __tablename__ = "plan_tasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    study_plan_id = Column(String(36), ForeignKey("study_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(SQLEnum(TaskType), default=TaskType.PRACTICE, nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    knowledge_point_ids = Column(JSON, default=list, nullable=False)
    resource_url = Column(String(500), nullable=True)
    scheduled_date = Column(DateTime, nullable=True)
    completed_date = Column(DateTime, nullable=True)
    expected_duration = Column(Integer, nullable=True)  # Minutes
    actual_duration = Column(Integer, nullable=True)  # Minutes
    priority = Column(Integer, default=1, nullable=False)  # 1-5
    status = Column(SQLEnum(TaskStatus), default=TaskStatus.PENDING, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    study_plan = relationship("StudyPlan", back_populates="tasks")

    def __repr__(self):
        return f"<PlanTask {self.title}>"

    def complete(self):
        """Mark task as completed."""
        self.status = TaskStatus.COMPLETED
        self.completed_date = datetime.utcnow()
