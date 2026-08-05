"""Study plan schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class StudyPlanBase(BaseModel):
    """Base study plan schema."""
    name: str
    description: Optional[str] = None
    phase: str = "basic"
    target_date: Optional[datetime] = None
    daily_hours: float = 4.0


class StudyPlanCreate(StudyPlanBase):
    """Schema for study plan creation."""
    pass


class StudyPlanResponse(BaseModel):
    """Schema for study plan response."""
    id: str
    user_id: str
    name: str
    description: Optional[str] = None
    phase: str
    target_date: Optional[datetime] = None
    daily_hours: float
    progress: int
    completed_tasks: int
    total_tasks: int
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PlanTaskCreate(BaseModel):
    """Schema for plan task creation."""
    type: str
    title: str
    description: Optional[str] = None
    knowledge_point_ids: Optional[List[str]] = None
    resource_url: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    expected_duration: Optional[int] = None
    priority: int = 3


class PlanTaskResponse(BaseModel):
    """Schema for plan task response."""
    id: str
    study_plan_id: str
    subject_id: Optional[str] = None
    type: str
    title: str
    description: Optional[str] = None
    status: str
    scheduled_date: Optional[datetime] = None
    priority: int
    expected_duration: Optional[int] = None
    actual_duration: Optional[int] = None

    class Config:
        from_attributes = True
