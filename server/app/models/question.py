from sqlalchemy import Column, String, Integer, ForeignKey, Enum as SQLEnum, Text, Float, Boolean, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base

class QuestionType(str, enum.Enum):
    """"""题目类型"""""""""CHOICE =""""choice""""# 单选题
    MULTI_CHOICE =""""multi_choice""""# 多选题
    TRUE_FALSE =""""true_false""""# 判断题
    FILL_BLANK =""""fill_blank""""# 填空题
    SHORT_ANSWER =""""short_answer""""# 简答题
    CALCULATION =""""calculation""""# 计算题
    CASE_ANALYSIS =""""case_analysis""""# 案例分析题

class Difficulty(str, enum.Enum):"""""""""难度等级"""""""""EASY =""""easy""""# 简单
    MEDIUM =""""medium""""# 中等
    HARD =""""hard""""# 困难

class KnowledgePoint(Base):"""""""""知识点模型"""""""""__tablename__ =""""knowledge_points""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey(""""subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    parent_id = Column(UUID(as_uuid=True), ForeignKey("knowledge_points.id", ondelete="SET NULL"), nullable=True)
    
    code = Column(String(50), nullable=True, index=True)  # 知识点代码
    name = Column(String(200), nullable=False)  # 知识点名称
    level = Column(Integer, default=1)  # 层级1-一级知识点2-二级知识点
    
    description = Column(Text, nullable=True)
    exam_frequency = Column(Integer, default=0)  # 真题出现频次
    importance = Column(Float, default=1.0)  # 重要性权重 0-1
    
    # 前置知识点依赖关系
    prerequisites = Column(JSONB, default=list)  # [{"kp_id": "uuid", "strength": 0.8}]
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    subject = relationship("Subject", back_populates="knowledge_points")
    children = relationship("KnowledgePoint", backref="parent", remote_side=[id])
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "subject_id": str(self.subject_id),
            "parent_id": str(self.parent_id) if self.parent_id else None,
            "code": self.code,
            "name": self.name,
            "level": self.level,
            "description": self.description,
            "exam_frequency": self.exam_frequency,
            "importance": self.importance,
            "prerequisites": self.prerequisites,
        }

class Question(Base):
    """"""题目模型"""""""""__tablename__ =""""questions""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey(""""subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 题目基本信息
    type = Column(SQLEnum(QuestionType), nullable=False, index=True)
    stem = Column(Text, nullable=False)  # 题干
    stem_media = Column(JSONB, default=list)  # 题干媒体[{"type": "image", "url": "..."}]
    
    # 选项选择题/判断题
    options = Column(JSONB, default=list)  # [{"key": "A", "text": "选项内容", "media": null}]
    
    # 正确答案
    correct_answer = Column(String(500), nullable=False)  # 单选"A"多选"A,B,C"填空"答案文本""""correct_answer_media = Column(JSONB, default=list)  # 答案图片如公式图形
    
    # 解析
    analysis = Column(Text, nullable=True)  # 题目解析
    analysis_media = Column(JSONB, default=list)  # 解析媒体
    
    # 知识点关联多知识点支持
    knowledge_point_ids = Column(JSONB, default=list)  # [""""uuid1", "uuid2"]
    primary_kp_id = Column(UUID(as_uuid=True), nullable=True)  # 主知识点
    kp_weights = Column(JSONB, default=dict)  # {"uuid1": 0.6, "uuid2": 0.3, "uuid3": 0.1}
    
    # 难度与评分
    difficulty = Column(SQLEnum(Difficulty), default=Difficulty.MEDIUM, index=True)
    score = Column(Float, default=5.0)  # 题目分值
    
    # 来源与统计
    source = Column(String(100), nullable=True)  # 来源考研帮新东方真题
    source_url = Column(String(500), nullable=True)
    year = Column(Integer, nullable=True)  # 真题年份
    exam_frequency = Column(Integer, default=0)  # 真题出现频次
    
    # 统计数据
    total_attempts = Column(Integer, default=0)  # 总答题次数
    correct_attempts = Column(Integer, default=0)  # 正确次数
    
    # 内容哈希用于去重基于题干+选项+答案
    content_hash = Column(String(64), nullable=True, index=True)
    
    # 审核状态
    is_verified = Column(Boolean, default=False)  # 是否已人工审核
    verified_by = Column(UUID(as_uuid=True), nullable=True)  # 审核人
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    subject = relationship("Subject", back_populates="questions")
    error_questions = relationship("ErrorQuestion", back_populates="question", cascade="all, delete-orphan")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "subject_id": str(self.subject_id),
            "type": self.type.value,
            "stem": self.stem,
            "stem_media": self.stem_media,
            "options": self.options,
            "correct_answer": self.correct_answer,
            "analysis": self.analysis,
            "knowledge_point_ids": self.knowledge_point_ids,
            "difficulty": self.difficulty.value if self.difficulty else None,
            "score": self.score,
            "source": self.source,
            "year": self.year,
        }
