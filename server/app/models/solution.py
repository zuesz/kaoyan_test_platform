"""User solution model - student's written answers (text + photos)."""
from sqlalchemy import Column, String, Text, JSON, DateTime, ForeignKey, Boolean
from sqlalchemy.sql import func
from app.core.database import Base


class UserSolution(Base):
    """Student's own written solution for a question.
    
    Stores LaTeX text and/or photo URLs of handwritten work,
    associated with a specific question and the student's knowledge point.
    """
    __tablename__ = "user_solutions"

    id = Column(String(36), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(String(36), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    # LaTeX text solution
    content = Column(Text, nullable=True)
    # JSON array of image URLs
    images = Column(JSON, nullable=True)
    # Optional: self-assessment correct/incorrect
    is_correct = Column(Boolean, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
