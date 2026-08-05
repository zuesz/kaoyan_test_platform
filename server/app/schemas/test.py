from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from uuid import UUID

# ===== 测试相关 Schema =====

class TestSessionStart(BaseModel):
    """"""开始测试请求"""""""""subject_id: UUID
    mode: str = Field(default=""""practice", pattern="^(practice|mock_exam|daily_recommend|weak_point|chapter_test)$")
    question_count: int = Field(default=20, ge=5, le=100)
    knowledge_point_ids: Optional[List[str]] = None  # 指定知识点
    shuffle: bool = True  # 是否随机打乱
    
    class Config:
        json_schema_extra = {
            "example": {
                "subject_id": "123e4567-e89b-12d3-a456-426614174000",
                "mode": "practice",
                "question_count": 20,
                "shuffle": True
            }
        }

class TestAnswerSubmit(BaseModel):
    """"""提交单题答案请求"""""""""question_id: UUID
    answer_type: str = Field(default=""""choice", pattern="^(choice|text|file|drawing)$")
    selected_options: Optional[List[str]] = None
    text_content: Optional[str] = None
    file_urls: Optional[List[str]] = None
    time_spent: int = 0  # 答题用时秒

class TestSessionSubmit(BaseModel):
    """"""提交整个测试请求"""""""""answers: List[TestAnswerSubmit]

class TestAnswerResponse(BaseModel):"""""""""测试答案响应"""""""""id: UUID
    question_id: UUID
    answer_type: str
    selected_options: Optional[List[str]] = None
    text_content: Optional[str] = None
    is_correct: bool
    score: float
    max_score: float
    time_spent: int
    
    class Config:
        from_attributes = True

class TestSessionResponse(BaseModel):"""""""""测试会话响应"""""""""id: UUID
    user_id: UUID
    subject_id: UUID
    mode: str
    question_count: int
    status: str
    total_score: float
    max_score: float
    accuracy: float
    started_at: datetime
    submitted_at: Optional[datetime] = None
    duration: int
    weak_points: Optional[List[Dict[str, Any]]] = None
    score_by_type: Optional[Dict[str, Any]] = None
    
    class Config:
        from_attributes = True

class TestSessionDetailResponse(TestSessionResponse):"""""""""测试会话详情响应含题目和答案"""""""""question_ids: List[str]
    answers: List[TestAnswerResponse] = []

class TestSessionListResponse(BaseModel):"""""""""测试历史列表响应""""""
    items: List[TestSessionResponse]
    total: int
    page: int
    page_size: int
