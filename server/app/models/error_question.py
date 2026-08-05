"""""""""Kaoyan Test Platform - Error Question Model""""""""""""import uuid
from datetime import datetime
from sqlalchemy import Column, String, Integer, Boolean, DateTime, Text, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.core.database import Base

class ErrorQuestion(Base):"""""""""Error Question Record"""""""""__tablename__ =""""error_questions""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey(""""users.id"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id"), nullable=False, index=True)
    
    # Question snapshot
    question_type = Column(String(20), nullable=False)
    stem = Column(Text, nullable=False)
    options = Column(JSON, default=list)  # [{"key": "A", "text": "..."}]
    correct_answer = Column(String(500), nullable=False)
    
    # User answer
    user_answer = Column(String(500), nullable=True)
    
    # Error statistics
    wrong_count = Column(Integer, default=1)
    last_wrong_at = Column(DateTime, default=func.now())
    
    # Review tracking
    review_count = Column(Integer, default=0)
    next_review_at = Column(DateTime, nullable=True)
    mastered = Column(Boolean, default=False)
    
    # Metadata
    note = Column(Text, nullable=True)  # User notes
    tags = Column(JSON, default=list)  # ["calculation", "concept"]
    
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="error_questions")
    question = relationship("Question", back_populates="error_questions")
    review_records = relationship("ReviewRecord", back_populates="error_question", cascade="all, delete-orphan")

class ReviewRecord(Base):
    """"""Review Record"""""""""__tablename__ =""""review_records""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    error_question_id = Column(UUID(as_uuid=True), ForeignKey(""""error_questions.id"), nullable=False, index=True)
    
    # Review result
    is_correct = Column(Boolean, nullable=False)
    user_answer = Column(String(500), nullable=True)
    
    # Time tracking
    time_spent_seconds = Column(Integer, nullable=True)
    
    created_at = Column(DateTime, default=func.now())
    
    # Relationships
    error_question = relationship("ErrorQuestion", back_populates="review_records")
