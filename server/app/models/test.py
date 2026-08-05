"""Test session and answer models."""
from sqlalchemy import Column, String, Integer, Float, ForeignKey, DateTime, Text, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class TestMode(str, enum.Enum):
    """Test mode enumeration."""
    PRACTICE = "practice"
    EXAM = "exam"
    MOCK = "mock"


class TestStatus(str, enum.Enum):
    """Test status enumeration."""
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ABANDONED = "abandoned"


class AnswerType(str, enum.Enum):
    """Answer type enumeration."""
    CORRECT = "correct"
    WRONG = "wrong"
    SKIPPED = "skipped"


class TestSession(Base):
    """Test session model."""
    __tablename__ = "test_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Test configuration
    mode = Column(SQLEnum(TestMode), default=TestMode.PRACTICE, nullable=False)
    subject_ids = Column(JSONB, nullable=False)  # List of subject IDs
    question_count = Column(Integer, default=20)
    time_limit = Column(Integer, nullable=True)  # minutes

    # Progress
    status = Column(SQLEnum(TestStatus), default=TestStatus.IN_PROGRESS, nullable=False)
    current_question_index = Column(Integer, default=0)

    # Results
    total_score = Column(Float, nullable=True)
    correct_count = Column(Integer, default=0)
    wrong_count = Column(Integer, default=0)
    skipped_count = Column(Integer, default=0)

    # Timing
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="test_sessions")
    answers = relationship("TestAnswer", back_populates="test_session", cascade="all, delete-orphan")
    error_questions = relationship("ErrorQuestion", back_populates="test_session")

    def __repr__(self):
        return f"<TestSession {self.id} user={self.user_id} status={self.status.value}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "mode": self.mode.value,
            "subject_ids": self.subject_ids,
            "question_count": self.question_count,
            "time_limit": self.time_limit,
            "status": self.status.value,
            "total_score": self.total_score,
            "correct_count": self.correct_count,
            "wrong_count": self.wrong_count,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
        }


class TestAnswer(Base):
    """Test answer model."""
    __tablename__ = "test_answers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    test_session_id = Column(UUID(as_uuid=True), ForeignKey("test_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)

    # Answer content
    user_answer = Column(Text, nullable=True)
    type = Column(SQLEnum(AnswerType), nullable=False)
    is_correct = Column(Integer, default=0)

    # Scoring
    score = Column(Float, default=0)
    max_score = Column(Float, default=5)

    # Timing
    time_spent = Column(Integer, nullable=True)  # seconds
    answered_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    test_session = relationship("TestSession", back_populates="answers")
    question = relationship("Question", back_populates="test_answers")

    def __repr__(self):
        return f"<TestAnswer {self.id} question={self.question_id} correct={self.is_correct}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "test_session_id": str(self.test_session_id),
            "question_id": str(self.question_id),
            "user_answer": self.user_answer,
            "type": self.type.value,
            "is_correct": bool(self.is_correct),
            "score": self.score,
        }
