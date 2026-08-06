"""Question model for exam questions."""
from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class QuestionType(str, enum.Enum):
    """Question type enumeration."""
    SINGLE_CHOICE = "single_choice"
    MULTIPLE_CHOICE = "multiple_choice"
    TRUE_FALSE = "true_false"
    BLANK = "blank"
    SHORT_ANSWER = "short_answer"
    ESSAY = "essay"


class Difficulty(str, enum.Enum):
    """Question difficulty enumeration."""
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class Question(Base):
    """Question model."""
    __tablename__ = "questions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    subject_id = Column(String(36), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    knowledge_point_id = Column(String(36), ForeignKey("knowledge_points.id", ondelete="SET NULL"), nullable=True, index=True)
    type = Column(String(50), nullable=False)     # "single_choice" / "multiple_choice" / etc.
    difficulty = Column(String(20), default="medium", nullable=False)
    content = Column(Text, nullable=False)
    options = Column(JSON, nullable=True)
    answer = Column(Text, nullable=False)
    analysis = Column(Text, nullable=True)
    source = Column(String(200), nullable=True)
    year = Column(Integer, nullable=True)
    correct_count = Column(Integer, default=0, nullable=False)
    wrong_count = Column(Integer, default=0, nullable=False)
    is_master = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    subject = relationship("Subject", back_populates="questions")
    knowledge_point = relationship("KnowledgePoint", back_populates="questions")

    def __repr__(self):
        return f"<Question {self.id} type={self.type}>"

    @property
    def accuracy_rate(self) -> float:
        """Calculate accuracy rate."""
        total = self.correct_count + self.wrong_count
        if total == 0:
            return 0.0
        return self.correct_count / total
