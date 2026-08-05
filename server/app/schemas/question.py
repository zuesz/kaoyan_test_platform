from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from uuid import UUID

# ===== 题目相关 Schema =====

class QuestionCreate(BaseModel):
    """"""题目创建请求"""""""""subject_id: UUID
    type: str = Field(..., pattern=""""^(choice|multi_choice|true_false|fill_blank|short_answer|calculation|case_analysis)$")
    stem: str
    stem_media: Optional[List[Dict[str, Any]]] = None
    options: Optional[List[Dict[str, Any]]] = None
    correct_answer: str
    correct_answer_media: Optional[List[Dict[str, Any]]] = None
    analysis: Optional[str] = None
    knowledge_point_ids: Optional[List[str]] = None
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    score: float = 5.0
    source: Optional[str] = None
    year: Optional[int] = None

class QuestionResponse(BaseModel):
    """"""题目响应不含答案"""""""""id: UUID
    subject_id: UUID
    type: str
    stem: str
    stem_media: Optional[List[Dict[str, Any]]] = None
    options: Optional[List[Dict[str, Any]]] = None
    difficulty: str
    score: float
    knowledge_point_ids: Optional[List[str]] = None
    
    class Config:
        from_attributes = True

class QuestionDetailResponse(QuestionResponse):"""""""""题目详情响应含答案"""""""""correct_answer: str
    analysis: Optional[str] = None
    source: Optional[str] = None
    year: Optional[int] = None

class QuestionListResponse(BaseModel):"""""""""题目列表响应""""""
    items: List[QuestionResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
