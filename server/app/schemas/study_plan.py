"""Study plan schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class PlanTaskBase(BaseModel):
    """Base plan task schema."""
    title: str
    type: str = "practice"
    description: Optional[str] = None
    knowledge_point_ids: Optional[List[str]] = None
    resource_url: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    expected_duration: Optional[int] = None
    priority: int = 3
    day_index: int = 0


class PlanTaskCreate(PlanTaskBase):
    """Schema for plan task creation."""
    study_plan_id: str
    subject_id: Optional[str] = None


class PlanTaskResponse(PlanTaskBase):
    """Schema for plan task response."""
    id: str
    study_plan_id: str
    subject_id: Optional[str] = None
    status: str
    completed_date: Optional[datetime] = None
    actual_duration: Optional[int] = None
    notes: Optional[str] = None
    hours: float = 0.0
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class StudyPlanBase(BaseModel):
    """Base study plan schema."""
    title: str
    subject_id: Optional[str] = None
    target_score: float = 70.0
    daily_hours: float = 4.0
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None


class StudyPlanCreate(StudyPlanBase):
    """Schema for study plan creation."""
    phase: str = "basic"


class StudyPlanResponse(StudyPlanBase):
    """Schema for study plan response."""
    id: str
    user_id: str
    phase: str
    phase_name: str = ""
    status: str
    target_date: Optional[datetime] = None
    progress: float = 0.0
    total_tasks: int = 0
    completed_tasks: int = 0
    total_days: int = 0
    completed_days: int = 0
    tasks: List[PlanTaskResponse] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
