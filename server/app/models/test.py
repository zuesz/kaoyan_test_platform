"""Test session model for exam practice."""
from sqlalchemy import Column, String, Text, Integer, Boolean, Float, DateTime, ForeignKey, Enum as SQLEnum, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class TestMode(str, enum.Enum):
    """Test mode enumeration."""
    RANDOM = "random"
    CHAPTER = "chapter"
    MOCK = "mock"
    REVIEW = "review"


class TestStatus(str, enum.Enum):
    """Test status enumeration."""
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ABANDONED = "abandoned"


class TestSession(Base):
    """Test session model."""
    __tablename__ = "test_sessions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = Column(String(36), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    mode = Column(SQLEnum(TestMode), default=TestMode.RANDOM, nullable=False)
    status = Column(SQLEnum(TestStatus), default=TestStatus.IN_PROGRESS, nullable=False)
    title = Column(String(200), nullable=True)
    total_questions = Column(Integer, default=0, nullable=False)
    correct_count = Column(Integer, default=0, nullable=False)
    wrong_count = Column(Integer, default=0, nullable=False)
    blank_count = Column(Integer, default=0, nullable=False)
    score = Column(Float, nullable=True)
    duration = Column(Integer, nullable=True)  # Duration in seconds
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    config = Column(JSON, default=dict, nullable=False)

    # Relationships
    user = relationship("User", back_populates="test_sessions")
    subject = relationship("Subject")
    answers = relationship("TestAnswer", back_populates="test_session", cascade="all, delete-orphan")
    error_questions = relationship("ErrorQuestion", back_populates="test_session", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<TestSession {self.id} status={self.status}>"

    @property
    def accuracy_rate(self) -> float:
        """Calculate accuracy rate."""
        if self.total_questions == 0:
            return 0.0
        return self.correct_count / self.total_questions

    def submit(self):
        """Submit the test."""
        self.status = TestStatus.COMPLETED
        self.submitted_at = datetime.utcnow()
        self.score = self.accuracy_rate * 100


class TestAnswer(Base):
    """Test answer model."""
    __tablename__ = "test_answers"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    test_session_id = Column(String(36), ForeignKey("test_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(String(36), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_answer = Column(Text, nullable=True)
    is_correct = Column(Boolean, default=False, nullable=False)
    is_blank = Column(Boolean, default=False, nullable=False)
    score = Column(Float, default=0.0, nullable=False)
    time_spent = Column(Integer, nullable=True)  # Time spent in seconds
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    test_session = relationship("TestSession", back_populates="answers")
    question = relationship("Question")

    def __repr__(self):
        return f"<TestAnswer {self.id} correct={self.is_correct}>"
