"""Error question and review record models."""
from sqlalchemy import Column, String, Integer, ForeignKey, DateTime, Text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from app.core.database import Base


class ErrorQuestion(Base):
    """Error question model - tracks questions user got wrong."""
    __tablename__ = "error_questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)

    # Error context
    test_session_id = Column(UUID(as_uuid=True), ForeignKey("test_sessions.id", ondelete="CASCADE"), nullable=True)
    user_answer = Column(Text, nullable=True)
    is_mastered = Column(Integer, default=0)  # 0=not, 1=reviewing, 2=mastered

    # Review tracking
    review_count = Column(Integer, default=0)
    last_reviewed_at = Column(DateTime, nullable=True)
    next_review_at = Column(DateTime, nullable=True)

    # Statistics
    times_wrong = Column(Integer, default=1)
    times_correct = Column(Integer, default=0)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="error_questions")
    question = relationship("Question", back_populates="error_questions")
    test_session = relationship("TestSession", back_populates="error_questions")
    review_records = relationship("ReviewRecord", back_populates="error_question", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<ErrorQuestion user={self.user_id} question={self.question_id}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "question_id": str(self.question_id),
            "test_session_id": str(self.test_session_id) if self.test_session_id else None,
            "user_answer": self.user_answer,
            "is_mastered": self.is_mastered,
            "review_count": self.review_count,
            "times_wrong": self.times_wrong,
            "times_correct": self.times_correct,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ReviewRecord(Base):
    """Review record for error questions."""
    __tablename__ = "review_records"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    error_question_id = Column(UUID(as_uuid=True), ForeignKey("error_questions.id", ondelete="CASCADE"), nullable=False, index=True)

    # Review result
    result = Column(String(20), nullable=False)  # correct, wrong, skip
    user_answer = Column(Text, nullable=True)
    time_spent = Column(Integer, nullable=True)  # seconds

    # Notes
    note = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    # Relationships
    error_question = relationship("ErrorQuestion", back_populates="review_records")

    def __repr__(self):
        return f"<ReviewRecord {self.id} result={self.result}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "error_question_id": str(self.error_question_id),
            "result": self.result,
            "user_answer": self.user_answer,
            "time_spent": self.time_spent,
            "note": self.note,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
