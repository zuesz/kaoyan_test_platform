"""Subject schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, Dict, Any
from datetime import datetime


class SubjectBase(BaseModel):
    """Base subject schema."""
    code: str
    name: str
    category: Optional[str] = None
    total_score: Optional[int] = 100
    duration: Optional[int] = 180
    description: Optional[str] = None
    exam_structure: Optional[Dict[str, Any]] = {}


class SubjectCreate(SubjectBase):
    """Schema for subject creation."""
    pass


class SubjectResponse(BaseModel):
    """Schema for subject response."""
    id: str
    code: str
    name: str
    category: Optional[str] = None
    total_score: int
    duration: int
    description: Optional[str] = None
    exam_structure: Dict[str, Any]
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
