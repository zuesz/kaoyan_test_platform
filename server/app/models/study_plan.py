"""Study plan and task models."""
from sqlalchemy import Column, String, Integer, Float, ForeignKey, DateTime, Text, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID, JSONB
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


class TaskType(str, enum.Enum):
    """Task type enumeration."""
    VIDEO = "video"
    READING = "reading"
    PRACTICE = "practice"
    REVIEW = "review"
    EXAM = "exam"
    SUMMARY = "summary"


class TaskStatus(str, enum.Enum):
    """Task status enumeration."""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"


class StudyPlan(Base):
    """Study plan model."""
    __tablename__ = "study_plans"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Plan info
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    phase = Column(SQLEnum(PlanPhase), default=PlanPhase.BASIC, nullable=False)

    # Configuration
    target_date = Column(DateTime, nullable=True)
    daily_hours = Column(Float, default=4.0)
    subject_focus = Column(JSONB, default=dict)  # {"subject_id": weight}

    # Progress
    progress = Column(Integer, default=0)  # 0-100
    completed_tasks = Column(Integer, default=0)
    total_tasks = Column(Integer, default=0)

    # Dates
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="study_plans")
    tasks = relationship("PlanTask", back_populates="study_plan", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<StudyPlan {self.id} user={self.user_id} phase={self.phase.value}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "name": self.name,
            "description": self.description,
            "phase": self.phase.value,
            "target_date": self.target_date.isoformat() if self.target_date else None,
            "daily_hours": self.daily_hours,
            "progress": self.progress,
            "completed_tasks": self.completed_tasks,
            "total_tasks": self.total_tasks,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
        }


class PlanTask(Base):
    """Plan task model."""
    __tablename__ = "plan_tasks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    study_plan_id = Column(UUID(as_uuid=True), ForeignKey("study_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=True)

    # Task info
    type = Column(SQLEnum(TaskType), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)

    # Content reference
    knowledge_point_ids = Column(JSONB, nullable=True)  # List of knowledge point IDs
    resource_url = Column(String(500), nullable=True)

    # Status
    status = Column(SQLEnum(TaskStatus), default=TaskStatus.PENDING, nullable=False)

    # Timing
    scheduled_date = Column(DateTime, nullable=True, index=True)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Duration (minutes)
    expected_duration = Column(Integer, nullable=True)
    actual_duration = Column(Integer, nullable=True)

    # Priority (1-5)
    priority = Column(Integer, default=3)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    study_plan = relationship("StudyPlan", back_populates="tasks")

    def __repr__(self):
        return f"<PlanTask {self.id} title={self.title} status={self.status.value}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "study_plan_id": str(self.study_plan_id),
            "subject_id": str(self.subject_id) if self.subject_id else None,
            "type": self.type.value,
            "title": self.title,
            "description": self.description,
            "status": self.status.value,
            "scheduled_date": self.scheduled_date.isoformat() if self.scheduled_date else None,
            "priority": self.priority,
            "expected_duration": self.expected_duration,
        }
