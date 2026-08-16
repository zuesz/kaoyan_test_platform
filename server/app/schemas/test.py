"""Test schemas for request/response validation."""
from pydantic import BaseModel, Field
from typing import Optional, List, Union, Dict
from datetime import datetime


class TestStartRequest(BaseModel):
    """Schema for starting a test session (JSON body from frontend)."""
    mode: str = Field(default="PRACTICE", description="PRACTICE | MOCK_EXAM | CHAPTER_TEST")
    subject_id: Optional[str] = None  # 单一科目（兼容旧版）
    subject_ids: Optional[List[str]] = None  # 多科目
    subject_order: Optional[List[str]] = None  # 科目答题顺序
    question_count: int = Field(default=20, ge=1, le=200)
    per_subject_question_counts: Optional[Dict[str, int]] = None  # 按科目指定题量（参考考研题型结构）
    difficulty: Optional[str] = None
    time_limit: Optional[int] = None
    shuffle: bool = True
    seed: Optional[str] = None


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
