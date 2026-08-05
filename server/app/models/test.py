from sqlalchemy import Column, String, Integer, Float, ForeignKey, Enum as SQLEnum, DateTime, Text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base

class TestMode(str, enum.Enum):
    """"""测试模式"""""""""PRACTICE =""""practice""""# 练习模式
    MOCK_EXAM =""""mock_exam""""# 模拟考试
    DAILY_RECOMMEND =""""daily_recommend""""# 每日推荐
    WEAK_POINT =""""weak_point""""# 薄弱点专项
    CHAPTER_TEST =""""chapter_test""""# 章节测试

class TestStatus(str, enum.Enum):"""""""""测试状态"""""""""IN_PROGRESS =""""in_progress""""# 进行中
    SUBMITTED =""""submitted""""# 已提交
    ABANDONED =""""abandoned""""# 已放弃

class TestSession(Base):"""""""""测试会话模型"""""""""__tablename__ =""""test_sessions""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey(""""users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 测试配置
    mode = Column(SQLEnum(TestMode), default=TestMode.PRACTICE, nullable=False)
    question_count = Column(Integer, default=20)
    shuffle_seed = Column(String(50), nullable=True)  # 随机种子userId+timestamp
    
    # 题目列表
    question_ids = Column(JSONB, default=list)  # ["uuid1", "uuid2", ...]
    
    # 状态
    status = Column(SQLEnum(TestStatus), default=TestStatus.IN_PROGRESS, nullable=False, index=True)
    
    # 成绩
    total_score = Column(Float, default=0.0)
    max_score = Column(Float, default=100.0)
    accuracy = Column(Float, default=0.0)  # 正确率
    
    # 时间
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    duration = Column(Integer, default=0)  # 答题时长秒
    
    # 分析结果
    weak_points = Column(JSONB, default=list)  # 薄弱知识点
    score_by_type = Column(JSONB, default=dict)  # 按题型得分明细
    score_by_kp = Column(JSONB, default=dict)  # 按知识点得分明细
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    user = relationship("User", back_populates="test_sessions")
    subject = relationship("Subject")
    answers = relationship("TestAnswer", back_populates="session", cascade="all, delete-orphan")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "subject_id": str(self.subject_id),
            "mode": self.mode.value,
            "question_count": self.question_count,
            "status": self.status.value,
            "total_score": self.total_score,
            "max_score": self.max_score,
            "accuracy": self.accuracy,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
            "duration": self.duration,
            "weak_points": self.weak_points,
            "score_by_type": self.score_by_type,
            "score_by_kp": self.score_by_kp,
        }

class AnswerType(str, enum.Enum):
    """"""答案类型"""""""""CHOICE =""""choice""""# 选择题答案
    TEXT =""""text""""# 文本答案
    FILE =""""file""""# 文件答案图片PDF
    DRAWING =""""drawing""""# 绘图答案

class TestAnswer(Base):"""""""""测试答案模型"""""""""__tablename__ =""""test_answers""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey(""""test_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 答案内容
    answer_type = Column(SQLEnum(AnswerType), default=AnswerType.CHOICE)
    selected_options = Column(JSONB, default=list)  # 选择的选项["A"] 或 ["A", "B", "C"]
    text_content = Column(Text, nullable=True)  # 文本答案
    file_urls = Column(JSONB, default=list)  # 文件URL列表
    
    # 评分结果
    is_correct = Column(UUID(as_uuid=False), default=False)
    score = Column(Float, default=0.0)
    max_score = Column(Float, default=5.0)
    
    # AI 评分结果主观题
    ai_score = Column(Float, nullable=True)
    ai_feedback = Column(Text, nullable=True)
    
    # 时间
    answered_at = Column(DateTime, default=datetime.utcnow)
    time_spent = Column(Integer, default=0)  # 答题用时秒
    
    # 关系
    session = relationship("TestSession", back_populates="answers")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "session_id": str(self.session_id),
            "question_id": str(self.question_id),
            "answer_type": self.answer_type.value,
            "selected_options": self.selected_options,
            "text_content": self.text_content,
            "is_correct": self.is_correct,
            "score": self.score,
            "max_score": self.max_score,
            "time_spent": self.time_spent,
        }
