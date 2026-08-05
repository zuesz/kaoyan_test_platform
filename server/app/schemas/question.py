"""Question schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class QuestionBase(BaseModel):
    """Base question schema."""
    type: str
    difficulty: str = "medium"
    content: str
    options: Optional[List[Dict[str, Any]]] = None
    answer: str
    analysis: Optional[str] = None
    point_value: int = 5


class QuestionCreate(QuestionBase):
    """Schema for question creation."""
    subject_id: str
    knowledge_point_id: Optional[str] = None
    source: Optional[str] = None
    year: Optional[int] = None


class QuestionResponse(BaseModel):
    """Schema for question response."""
    id: str
    subject_id: str
    knowledge_point_id: Optional[str] = None
    type: str
    difficulty: str
    content: str
    options: Optional[List[Dict[str, Any]]] = None
    answer: str
    analysis: Optional[str] = None
    point_value: int
    source: Optional[str] = None
    year: Optional[int] = None
    usage_count: int = 0
    correct_rate: Optional[float] = None

    class Config:
        from_attributes = True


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


class KnowledgePointResponse(BaseModel):
    """Schema for knowledge point response."""
    id: str
    subject_id: str
    parent_id: Optional[str] = None
    code: Optional[str] = None
    name: str
    level: int
    weight: float
    description: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
