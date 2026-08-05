from pydantic import BaseModel, Field
from typing import Optional, List, Dict
from datetime import datetime
from uuid import UUID

# ===== 科目相关 Schema =====

class SubjectResponse(BaseModel):
    """"""科目响应"""""""""id: UUID
    code: str
    name: str
    category: Optional[str] = None
    total_score: int
    duration: int
    description: Optional[str] = None
    exam_structure: Optional[Dict] = None
    
    class Config:
        from_attributes = True

class SubjectSelectionCreate(BaseModel):"""""""""科目组合选择请求"""""""""politics: bool = True
    english_type: str = Field(default=""""english_1", pattern="^(english_1|english_2)$")
    math_type: str = Field(default="math_1", pattern="^(math_1|math_2|math_3|no_math)$")
    major_category: Optional[str] = None
    major_code: Optional[str] = None
    unified_exam_code: Optional[str] = None
    self_defined_exam: Optional[str] = None
    
    class Config:
        json_schema_extra = {
            "example": {
                "politics": True,
                "english_type": "english_1",
                "math_type": "math_1",
                "major_category": "08_工学",
                "major_code": "0812",
                "unified_exam_code": "408",
                "self_defined_exam": None
            }
        }

class SubjectSelectionResponse(BaseModel):
    """"""科目组合选择响应"""""""""id: UUID
    user_id: UUID
    politics: bool
    english_type: str
    math_type: str
    major_category: Optional[str] = None
    major_code: Optional[str] = None
    unified_exam_code: Optional[str] = None
    self_defined_exam: Optional[str] = None
    created_at: datetime
    
    class Config:
        from_attributes = True

# ===== 知识点相关 Schema =====

class KnowledgePointResponse(BaseModel):"""""""""知识点响应"""""""""id: UUID
    subject_id: UUID
    parent_id: Optional[UUID] = None
    code: Optional[str] = None
    name: str
    level: int
    description: Optional[str] = None
    exam_frequency: int
    importance: float
    
    class Config:
        from_attributes = True

class KnowledgePointTree(BaseModel):"""""""""知识点树含子节点""""""
    id: UUID
    name: str
    level: int
    children: List['KnowledgePointTree'] = []
    
    class Config:
        from_attributes = True
