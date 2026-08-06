"""Subject schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, Dict, Any, List
from datetime import datetime


class SubjectBase(BaseModel):
    """Base subject schema."""
    code: str
    name: str
    category: str
    total_score: Optional[int] = 100
    description: Optional[str] = None
    year: Optional[int] = 2024
    exam_type: Optional[str] = None
    pass_score: Optional[int] = 60
    weight: Optional[int] = 100


class SubjectCreate(SubjectBase):
    """Schema for subject creation."""
    pass


class SubjectResponse(BaseModel):
    """Schema for subject response."""
    id: str
    code: str
    name: str
    category: str
    description: Optional[str] = None
    year: Optional[int] = None
    exam_type: Optional[str] = None
    total_score: int
    pass_score: int
    weight: int
    is_active: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class KnowledgePointBase(BaseModel):
    """Base knowledge point schema."""
    name: str
    code: Optional[str] = None
    parent_id: Optional[str] = None
    level: Optional[int] = 1
    description: Optional[str] = None
    importance: Optional[int] = 1
    frequency: Optional[int] = 0


class KnowledgePointCreate(KnowledgePointBase):
    """Schema for knowledge point creation."""
    subject_id: str


class KnowledgePointResponse(KnowledgePointBase):
    """Schema for knowledge point response."""
    id: str
    subject_id: str
    is_active: bool
    weight: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class SubjectSelectionBase(BaseModel):
    """Base subject selection schema."""
    politics: bool = True
    english_type: str = "english_1"
    math_type: str = "math_1"
    major_category: Optional[str] = None
    major_code: Optional[str] = None
    unified_exam_code: Optional[str] = None
    self_defined_exam: Optional[str] = None


class SubjectSelectionCreate(SubjectSelectionBase):
    """Schema for subject selection creation."""
    pass


class SubjectSelectionResponse(BaseModel):
    """Schema for subject selection response."""
    id: str
    user_id: str
    politics: bool
    english_type: str
    math_type: str
    major_category: Optional[str] = None
    major_code: Optional[str] = None
    unified_exam_code: Optional[str] = None
    self_defined_exam: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
