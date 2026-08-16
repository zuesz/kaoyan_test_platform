"""Schemas for user solutions."""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class UserSolutionCreate(BaseModel):
    question_id: str
    content: Optional[str] = None          # LaTeX text
    images: Optional[List[str]] = None       # list of URLs
    is_correct: Optional[bool] = None       # self-assessment


class UserSolutionUpdate(BaseModel):
    content: Optional[str] = None
    images: Optional[List[str]] = None
    is_correct: Optional[bool] = None


class UserSolutionResponse(BaseModel):
    id: str
    user_id: str
    question_id: str
    content: Optional[str] = None
    images: Optional[List[str]] = None
    is_correct: Optional[bool] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
