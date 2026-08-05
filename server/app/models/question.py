"""Question and knowledge point models."""
from sqlalchemy import Column, String, Integer, ForeignKey, Enum as SQLEnum, Text, Float, Boolean, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class QuestionType(str, enum.Enum):
    """Question type enumeration."""
    CHOICE = "choice"
    MULTI_CHOICE = "multi_choice"
    TRUE_FALSE = "true_false"
    FILL_BLANK = "fill_blank"
    SHORT_ANSWER = "short_answer"
    CALCULATION = "calculation"
    CASE_ANALYSIS = "case_analysis"


class Difficulty(str, enum.Enum):
    """Difficulty level enumeration."""
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class KnowledgePoint(Base):
    """Knowledge point model."""
    __tablename__ = "knowledge_points"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    parent_id = Column(UUID(as_uuid=True), ForeignKey("knowledge_points.id", ondelete="SET NULL"), nullable=True)

    code = Column(String(50), nullable=True, index=True)
    name = Column(String(200), nullable=False)
    level = Column(Integer, default=1)
    weight = Column(Float, default=1.0)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    subject = relationship("Subject", back_populates="knowledge_points")
    questions = relationship("Question", back_populates="knowledge_point")

    def __repr__(self):
        return f"<KnowledgePoint {self.code}: {self.name}>"


class Question(Base):
    """Question model."""
    __tablename__ = "questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    knowledge_point_id = Column(UUID(as_uuid=True), ForeignKey("knowledge_points.id", ondelete="SET NULL"), nullable=True, index=True)

    type = Column(SQLEnum(QuestionType), nullable=False)
    difficulty = Column(SQLEnum(Difficulty), default=Difficulty.MEDIUM, nullable=False)

    # Content
    content = Column(Text, nullable=False)
    options = Column(JSONB, nullable=True)  # For choice questions: [{"label": "A", "content": "..."}]
    answer = Column(Text, nullable=False)
    analysis = Column(Text, nullable=True)
    point_value = Column(Integer, default=5)

    # Source info
    source = Column(String(200), nullable=True)
    year = Column(Integer, nullable=True)
    is_official = Column(Boolean, default=True)

    # Metadata
    usage_count = Column(Integer, default=0)
    correct_rate = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    subject = relationship("Subject", back_populates="questions")
    knowledge_point = relationship("KnowledgePoint", back_populates="questions")
    test_answers = relationship("TestAnswer", back_populates="question")
    error_questions = relationship("ErrorQuestion", back_populates="question", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Question {self.type.value}: {self.content[:50]}>"

    def to_dict(self):
        """Convert to dict."""
        return {
            "id": str(self.id),
            "subject_id": str(self.subject_id),
            "knowledge_point_id": str(self.knowledge_point_id) if self.knowledge_point_id else None,
            "type": self.type.value,
            "difficulty": self.difficulty.value,
            "content": self.content,
            "options": self.options,
            "answer": self.answer,
            "analysis": self.analysis,
            "point_value": self.point_value,
            "source": self.source,
            "year": self.year,
            "is_official": self.is_official,
            "usage_count": self.usage_count,
            "correct_rate": self.correct_rate,
        }
