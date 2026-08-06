"""Error question tracking and review model."""
from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, ForeignKey, Enum as SQLEnum, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class MasteryLevel(int, enum.Enum):
    """Error mastery level (0-2)."""
    NOT_MASTERED = 0
    LEARNING = 1
    MASTERED = 2


class ErrorQuestion(Base):
    """Error question model."""
    __tablename__ = "error_questions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(String(36), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    test_session_id = Column(String(36), ForeignKey("test_sessions.id", ondelete="CASCADE"), nullable=True)
    wrong_answer = Column(Text, nullable=True)
    user_answer = Column(Text, nullable=True)
    is_mastered = Column(Integer, default=MasteryLevel.NOT_MASTERED.value, nullable=False)
    mastery_level = Column(Integer, default=MasteryLevel.NOT_MASTERED.value, nullable=False)
    review_count = Column(Integer, default=0, nullable=False)
    last_reviewed_at = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)
    tags = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    user = relationship("User", back_populates="error_questions")
    question = relationship("Question")
    test_session = relationship("TestSession", back_populates="error_questions")
    reviews = relationship("ReviewRecord", back_populates="error_question", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<ErrorQuestion user={self.user_id} question={self.question_id}>"

    def mark_reviewed(self):
        """Mark as reviewed."""
        self.review_count += 1
        self.last_reviewed_at = datetime.utcnow()

    def update_mastery(self, level: MasteryLevel):
        """Update mastery level."""
        self.mastery_level = level.value
        self.is_mastered = level.value


class ReviewRecord(Base):
    """Review record for error questions."""
    __tablename__ = "review_records"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    error_question_id = Column(String(36), ForeignKey("error_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    result = Column(String(50), nullable=False)  # correct, wrong, partial
    note = Column(Text, nullable=True)
    duration = Column(Integer, nullable=True)  # Review duration in seconds
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    error_question = relationship("ErrorQuestion", back_populates="reviews")

    def __repr__(self):
        return f"<ReviewRecord {self.id} result={self.result}>"
