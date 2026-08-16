"""Subject and knowledge point models."""
from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, ForeignKey, Enum as SQLEnum, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base


class SubjectCategory(str, enum.Enum):
    """Subject category enumeration."""
    POLITICAL = "political"
    ENGLISH = "english"
    MATH = "math"
    SPECIALIZED = "specialized"


class Subject(Base):
    """Subject model."""
    __tablename__ = "subjects"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    name = Column(String(100), nullable=False)
    code = Column(String(50), nullable=False, unique=True, index=True)
    category = Column(SQLEnum(SubjectCategory), nullable=False)
    description = Column(Text, nullable=True)
    year = Column(Integer, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    exam_type = Column(String(50), nullable=True)
    total_score = Column(Integer, default=100, nullable=False)
    pass_score = Column(Integer, default=60, nullable=False)
    weight = Column(Integer, default=100, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    knowledge_points = relationship("KnowledgePoint", back_populates="subject", cascade="all, delete-orphan")
    questions = relationship("Question", back_populates="subject", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Subject {self.name}>"


class KnowledgePoint(Base):
    """Knowledge point model."""
    __tablename__ = "knowledge_points"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    subject_id = Column(String(36), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    code = Column(String(50), nullable=True)
    parent_id = Column(String(36), ForeignKey("knowledge_points.id", ondelete="SET NULL"), nullable=True, index=True)
    level = Column(Integer, default=1, nullable=False)
    description = Column(Text, nullable=True)
    importance = Column(Integer, default=1, nullable=False)  # 1-5
    frequency = Column(Integer, default=0, nullable=False)  # Appeared in exams count
    is_active = Column(Boolean, default=True, nullable=False)
    weight = Column(Integer, default=100, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    subject = relationship("Subject", back_populates="knowledge_points")
    questions = relationship("Question", back_populates="knowledge_point")
    parent = relationship("KnowledgePoint", remote_side=[id], backref="children")

    def __repr__(self):
        return f"<KnowledgePoint {self.name}>"


class SubjectSelection(Base):
    """Subject selection for user (exam-type based, not subject-based)."""
    __tablename__ = "subject_selections"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
    politics = Column(Boolean, default=True, nullable=False)
    english_type = Column(String(50), default='english_1', nullable=False)
    math_type = Column(String(50), default='math_1', nullable=False)
    major_category = Column(String(50), nullable=True)
    major_code = Column(String(50), nullable=True)
    unified_exam_code = Column(String(50), nullable=True)
    self_defined_exam = Column(String(50), nullable=True)
    degree_type = Column(String(20), default='academic', nullable=True)  # academic(学硕) / professional(专硕)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    def __repr__(self):
        return f"<SubjectSelection user={self.user_id} politics={self.politics}>"
