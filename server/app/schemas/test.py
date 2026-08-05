"""Test schemas for request/response validation."""
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class TestSessionCreate(BaseModel):
    """Schema for test session creation."""
    mode: str = "practice"
    subject_ids: List[str]
    question_count: int = 20
    time_limit: Optional[int] = None


class TestSessionResponse(BaseModel):
    """Schema for test session response."""
    id: str
    user_id: str
    mode: str
    subject_ids: List[str]
    question_count: int
    time_limit: Optional[int] = None
    status: str
    current_question_index: int
    total_score: Optional[float] = None
    correct_count: int = 0
    wrong_count: int = 0
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TestAnswerCreate(BaseModel):
    """Schema for test answer submission."""
    question_id: str
    user_answer: Optional[str] = None


class TestAnswerResponse(BaseModel):
    """Schema for test answer response."""
    id: str
    test_session_id: str
    question_id: str
    user_answer: Optional[str] = None
    type: str
    is_correct: bool
    score: float

    class Config:
        from_attributes = True
