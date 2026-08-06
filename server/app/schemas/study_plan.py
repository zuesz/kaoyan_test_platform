"""Study plan schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class StudyPlanCreate(BaseModel):
    """Schema for study plan creation."""
    subject_id: str
    title: str
    target_score: Optional[float] = 70.0
    daily_hours: float = 3.0
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None


class StudyPlanResponse(BaseModel):
    """Schema for study plan response."""
    id: str
    user_id: str
    subject_id: str
    title: str
    target_score: float
    daily_hours: float
    progress: float
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    status: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PlanTaskCreate(BaseModel):
    """Schema for plan task creation."""
    study_plan_id: str
    subject_id: Optional[str] = None
    title: str
    task_type: str = "review"
    description: Optional[str] = None
    knowledge_point_ids: Optional[List[str]] = None
    scheduled_date: Optional[datetime] = None
    expected_duration: Optional[int] = None
    priority: int = 3


class PlanTaskResponse(BaseModel):
    """Schema for plan task response."""
    id: str
    study_plan_id: str
    subject_id: Optional[str] = None
    title: str
    task_type: str
    description: Optional[str] = None
    status: str
    scheduled_date: Optional[datetime] = None
    expected_duration: Optional[int] = None
    actual_duration: Optional[int] = None
    priority: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
