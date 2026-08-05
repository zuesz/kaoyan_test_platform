from sqlalchemy import Column, String, Integer, Boolean, ForeignKey, Enum as SQLEnum, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from app.core.database import Base

class MajorCategory(str, enum.Enum):
    """"""专业门类"""""""""PHILOSOPHY =""""01_哲学""""ECONOMICS =""""02_经济学""""LAW =""""03_法学""""EDUCATION =""""04_教育学""""LITERATURE =""""05_文学""""HISTORY =""""06_历史学""""SCIENCE =""""07_理学""""ENGINEERING =""""08_工学""""AGRICULTURE =""""09_农学""""MEDICINE =""""10_医学""""MILITARY =""""11_军事学""""MANAGEMENT =""""12_管理学""""ARTS =""""13_艺术学""""class EnglishType(str, enum.Enum):"""""""""英语类型"""""""""ENGLISH_1 =""""english_1""""# 英语一
    ENGLISH_2 =""""english_2""""# 英语二

class MathType(str, enum.Enum):"""""""""数学类型"""""""""MATH_1 =""""math_1""""# 数学一
    MATH_2 =""""math_2""""# 数学二
    MATH_3 =""""math_3""""# 数学三
    NO_MATH =""""no_math""""# 不考数学

class Subject(Base):"""""""""科目模型"""""""""__tablename__ =""""subjects""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    code = Column(String(50), unique=True, nullable=False, index=True)  # 科目代码politics, math_1, english_1, 408
    name = Column(String(100), nullable=False)  # 科目名称政治数学一英语一计算机学科专业基础
    category = Column(String(50), nullable=True)  # 科目分类公共课统考专业课自命题专业课
    total_score = Column(Integer, default=100)  # 总分
    duration = Column(Integer, default=180)  # 考试时长分钟
    description = Column(Text, nullable=True)  # 科目说明
    exam_structure = Column(JSONB, default=dict)  # 考试结构题型分布分值
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    knowledge_points = relationship(""""KnowledgePoint", back_populates="subject", cascade="all, delete-orphan")
    questions = relationship("Question", back_populates="subject", cascade="all, delete-orphan")
    
    def __repr__(self):
        return f"<Subject {self.code}: {self.name}>""""def to_dict(self):
        return {""""id": str(self.id),
            "code": self.code,
            "name": self.name,
            "category": self.category,
            "total_score": self.total_score,
            "duration": self.duration,
            "description": self.description,
            "exam_structure": self.exam_structure,
        }

class SubjectSelection(Base):
    """"""用户科目组合选择"""""""""__tablename__ =""""subject_selections""""id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey(""""users.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # 统考科目
    politics = Column(Boolean, default=True)  # 政治必考
    english_type = Column(SQLEnum(EnglishType), default=EnglishType.ENGLISH_1)
    math_type = Column(SQLEnum(MathType), default=MathType.MATH_1)
    
    # 专业课
    major_category = Column(SQLEnum(MajorCategory), nullable=True)  # 专业门类
    major_code = Column(String(50), nullable=True)  # 专业代码如 0812 计算机科学与技术
    unified_exam_code = Column(String(50), nullable=True)  # 统考科目代码如 408
    self_defined_exam = Column(String(100), nullable=True)  # 自命题专业课名称
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    user = relationship("User", back_populates="subject_selection")
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "politics": self.politics,
            "english_type": self.english_type.value if self.english_type else None,
            "math_type": self.math_type.value if self.math_type else None,
            "major_category": self.major_category.value if self.major_category else None,
            "major_code": self.major_code,
            "unified_exam_code": self.unified_exam_code,
            "self_defined_exam": self.self_defined_exam,
        }
