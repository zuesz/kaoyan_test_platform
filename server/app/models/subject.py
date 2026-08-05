"""Subject and selection models."""
from sqlalchemy import Column, String, Integer, Boolean, ForeignKey, Enum as SQLEnum, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class MajorCategory(str, enum.Enum):
    """Major category enumeration."""
    PHILOSOPHY = "01_philosophy"
    ECONOMICS = "02_economics"
    LAW = "03_law"
    EDUCATION = "04_education"
    LITERATURE = "05_literature"
    HISTORY = "06_history"
    SCIENCE = "07_science"
    ENGINEERING = "08_engineering"
    AGRICULTURE = "09_agriculture"
    MEDICINE = "10_medicine"
    MILITARY = "11_military"
    MANAGEMENT = "12_management"
    ARTS = "13_arts"


class EnglishType(str, enum.Enum):
    """English type enumeration."""
    ENGLISH_1 = "english_1"
    ENGLISH_2 = "english_2"


class MathType(str, enum.Enum):
    """Math type enumeration."""
    MATH_1 = "math_1"
    MATH_2 = "math_2"
    MATH_3 = "math_3"
    NO_MATH = "no_math"


class Subject(Base):
    """Subject model."""
    __tablename__ = "subjects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=True)
    total_score = Column(Integer, default=100)
    duration = Column(Integer, default=180)
    description = Column(Text, nullable=True)
    exam_structure = Column(JSONB, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    knowledge_points = relationship("KnowledgePoint", back_populates="subject", cascade="all, delete-orphan")
    questions = relationship("Question", back_populates="subject", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Subject {self.code}: {self.name}>"

    def to_dict(self):
        return {
            "id": str(self.id),
            "code": self.code,
            "name": self.name,
            "category": self.category,
            "total_score": self.total_score,
            "duration": self.duration,
            "description": self.description,
            "exam_structure": self.exam_structure,
        }


class SubjectSelection(Base):
    """User subject selection model."""
    __tablename__ = "subject_selections"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Unified exam subjects
    politics = Column(Boolean, default=True)
    english_type = Column(SQLEnum(EnglishType), default=EnglishType.ENGLISH_1)
    math_type = Column(SQLEnum(MathType), default=MathType.MATH_1)

    # Major subjects
    major_category = Column(SQLEnum(MajorCategory), nullable=True)
    major_code = Column(String(50), nullable=True)
    unified_exam_code = Column(String(50), nullable=True)
    self_defined_exam = Column(String(100), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="subject_selection")

    def to_dict(self):
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "politics": self.politics,
            "english_type": self.english_type.value if self.english_type else None,
            "math_type": self.math_type.value if self.math_type else None,
            "major_category": self.major_category.value if self.major_category else None,
            "major_code": self.major_code,
            "unified_exam_code": self.unified_exam_code,
            "self_defined_exam": self.self_defined_exam,
        }
