"""Question schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class KnowledgePointBase(BaseModel):
    """Base knowledge point schema."""
    code: Optional[str] = None
    name: str
    level: int = 1
    weight: float = 1.0
    description: Optional[str] = None


class KnowledgePointCreate(KnowledgePointBase):
    """Schema for knowledge point creation."""
    subject_id: str
    parent_id: Optional[str] = None


class KnowledgePointResponse(KnowledgePointBase):
    """Schema for knowledge point response."""
    id: str
    subject_id: str
    parent_id: Optional[str] = None
    is_active: bool = True
    importance: int = 1
    frequency: int = 0
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class QuestionCreate(BaseModel):
    """Schema for question creation (request)."""
    subject_id: str
    content: str
    question_type: str
    difficulty: str = "medium"
    options: Optional[Dict[str, str]] = None
    correct_answer: str
    analysis: Optional[str] = None
    knowledge_point_id: Optional[str] = None
    source: Optional[str] = None
    year: Optional[int] = None


class QuestionResponse(BaseModel):
    """Schema for question response (matches Question model)."""
    id: str
    subject_id: str
    content: str
    type: str
    difficulty: str
    options: Optional[Dict[str, str]] = None
    answer: str
    analysis: Optional[str] = None
    knowledge_point_id: Optional[str] = None
    source: Optional[str] = None
    year: Optional[int] = None
    correct_count: int = 0
    wrong_count: int = 0
    is_master: bool = False
    is_active: bool = True
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
