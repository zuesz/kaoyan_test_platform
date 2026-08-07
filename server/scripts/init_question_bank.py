"""Kaoyan Test Platform - Question Bank Initialization Script
Initialize basic subjects and knowledge points with real weights.
"""
import asyncio
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.database import AsyncSessionLocal, init_db
from app.models.subject import Subject, SubjectCategory
from app.models.question import KnowledgePoint
from sqlalchemy import select


async def init_subjects():
    """Initialize subjects."""
    async with AsyncSessionLocal() as session:
        # Check if subjects already exist
        result = await session.execute(select(Subject))
        if result.scalars().first():
            print("Subjects already initialized")
            return

        subjects = [
            Subject(
                code="politics",
                name="Politics",
                category=SubjectCategory.POLITICAL.value,
                total_score=100,
                description="Politics for graduate entrance exam",
            ),
            Subject(
                code="english_1",
                name="English I",
                category=SubjectCategory.ENGLISH.value,
                total_score=100,
                description="English I for graduate entrance exam",
            ),
            Subject(
                code="math_1",
                name="Mathematics I",
                category=SubjectCategory.MATH.value,
                total_score=150,
                description="Mathematics I for graduate entrance exam",
            ),
            Subject(
                code="computer_408",
                name="Computer Science 408",
                category=SubjectCategory.SPECIALIZED.value,
                total_score=150,
                description="Computer Science comprehensive exam",
            ),
        ]

        session.add_all(subjects)
        await session.commit()
        print(f"Created {len(subjects)} subjects")
        return subjects


async def init_knowledge_points():
    """Initialize knowledge points with real weights."""
    async with AsyncSessionLocal() as session:
        # Get math subject
        result = await session.execute(select(Subject).where(Subject.code == "math_1"))
        math_subject = result.scalars().first()
        if not math_subject:
            print("math_1 subject not found, skipping knowledge points")
            return

        result2 = await session.execute(
            select(KnowledgePoint).where(KnowledgePoint.subject_id == math_subject.id)
        )
        if result2.scalars().first():
            print("Knowledge points already initialized")
            return

        kps = [
            KnowledgePoint(subject_id=math_subject.id, name="极限与连续", code="math_limit", level=1, importance=5, frequency=8, description="Limits, continuity, and related theorems"),
            KnowledgePoint(subject_id=math_subject.id, name="导数与微分", code="math_derivative", level=1, importance=5, frequency=10, description="Derivative calculation and applications"),
            KnowledgePoint(subject_id=math_subject.id, name="积分", code="math_integral", level=1, importance=5, frequency=9, description="Indefinite and definite integrals"),
            KnowledgePoint(subject_id=math_subject.id, name="微分方程", code="math_de", level=2, importance=4, frequency=6, description="First and second order differential equations"),
            KnowledgePoint(subject_id=math_subject.id, name="级数", code="math_series", level=2, importance=4, frequency=5, description="Series convergence and power series"),
            KnowledgePoint(subject_id=math_subject.id, name="多元函数", code="math_multi", level=2, importance=4, frequency=7, description="Partial derivatives, multiple integrals"),
            KnowledgePoint(subject_id=math_subject.id, name="线性代数", code="math_linear", level=2, importance=5, frequency=8, description="Vectors, matrices, eigenvalues"),
        ]

        session.add_all(kps)
        await session.commit()
        print(f"Created {len(kps)} knowledge points for math_1")


async def main():
    await init_db()
    await init_subjects()
    await init_knowledge_points()


if __name__ == "__main__":
    asyncio.run(main())
