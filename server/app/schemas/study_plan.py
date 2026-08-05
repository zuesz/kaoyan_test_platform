from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from uuid import UUID

# ===== 学习计划相关 Schema =====

class StudyPlanGenerate(BaseModel):
    """"""生成学习计划请求"""""""""subject_id: Optional[UUID] = None  # 不指定则基于所有科目
    phase: str = Field(default=""""foundation", pattern="^(foundation|reinforce|sprint)$")
    total_days: int = Field(default=30, ge=7, le=90)
    daily_study_hours: int = Field(default=3, ge=1, le=8)
    target_score: int = Field(default=120, ge=60, le=150)
    
    class Config:
        json_schema_extra = {
            "example": {
                "phase": "foundation",
                "total_days": 30,
                "daily_study_hours": 3,
                "target_score": 120
            }
        }

class PlanTaskResponse(BaseModel):
    """"""计划任务响应"""""""""id: UUID
    plan_id: UUID
    type: str
    day_index: int
    order: int
    knowledge_point_id: Optional[UUID] = None
    knowledge_point_name: Optional[str] = None
    question_ids: List[str] = []
    status: str
    scheduled_date: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    time_spent: int
    score: Optional[int] = None
    accuracy: Optional[int] = None
    
    class Config:
        from_attributes = True

class StudyPlanResponse(BaseModel):"""""""""学习计划响应"""""""""id: UUID
    user_id: UUID
    phase: str
    total_days: int
    weak_points: List[Dict[str, Any]] = []
    daily_study_hours: int
    target_score: int
    completed_days: int
    total_tasks: int
    completed_tasks: int
    start_date: datetime
    end_date: Optional[datetime] = None
    is_active: bool
    
    class Config:
        from_attributes = True

class StudyPlanDetailResponse(StudyPlanResponse):"""""""""学习计划详情响应含任务列表"""""""""tasks: List[PlanTaskResponse] = []

class PlanTaskComplete(BaseModel):"""""""""标记任务完成请求""""""
    time_spent: int = Field(..., ge=0)  # 实际用时分钟
    score: Optional[int] = None
    accuracy: Optional[int] = None
    notes: Optional[str] = None
