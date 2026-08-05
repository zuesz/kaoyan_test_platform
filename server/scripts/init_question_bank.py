"""""""""Kaoyan Test Platform - Question Bank Initialization Script
Initialize basic subjects and knowledge points with real weights""""""""""""import asyncio
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.database import AsyncSessionLocal, init_db
from app.models.subject import Subject, MajorCategory
from app.models.question import KnowledgePoint
from sqlalchemy import select

async def init_subjects():"""""""""Initialize subjects"""""""""async with AsyncSessionLocal() as session:
        # Check if subjects already exist
        result = await session.execute(select(Subject))
        if result.scalars().first():
            print(""""Subjects already initialized")
            return
        
        subjects = [
            Subject(
                code="politics",
                name="Politics",
                category=MajorCategory.PHILOSOPHY.value,
                total_score=100,
                duration=180,
                description="Politics for graduate entrance exam""""),
            Subject(
                code=""""english_1",
                name="English I",
                category=MajorCategory.LITERATURE.value,
                total_score=100,
                duration=180,
                description="English I for graduate entrance exam""""),
            Subject(
                code=""""math_1",
                name="Mathematics I",
                category=MajorCategory.SCIENCE.value,
                total_score=150,
                duration=180,
                description="Mathematics I for graduate entrance exam""""),
            Subject(
                code=""""computer_408",
                name="Computer Science 408",
                category=MajorCategory.ENGINEERING.value,
                total_score=150,
                duration=180,
                description="Computer Science comprehensive exam""""),
        ]
        
        session.add_all(subjects)
        await session.commit()
        print(f""""Created {len(subjects)} subjects")
        return subjects

async def init_knowledge_points():
    """"""Initialize knowledge points with real weights"""""""""async with AsyncSessionLocal() as session:
        # Get math subject
        result = await session.execute(select(Subject).where(Subject.code ==""""math_1"))
        math_subject = result.scalars().first()
        
        if not math_subject:
            print("Math subject not found")
            return
        
        # Check if knowledge points already exist
        result = await session.execute(select(KnowledgePoint))
        if result.scalars().first():
            print("Knowledge points already initialized")
            return
        
        knowledge_points = [
            # High frequency, high importance
            KnowledgePoint(
                subject_id=math_subject.id,
                name="Limits and Continuity",
                level=1,
                exam_frequency=5,
                importance=1.0,
                description="Limits, continuity, and related theorems""""),
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Derivatives and Differentiation",
                level=1,
                exam_frequency=5,
                importance=1.0,
                description="Derivative calculation and applications""""),
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Integrals",
                level=1,
                exam_frequency=5,
                importance=0.95,
                description="Indefinite and definite integrals""""),
            # Medium frequency, medium importance
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Differential Equations",
                level=1,
                exam_frequency=3,
                importance=0.8,
                description="First and second order differential equations""""),
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Infinite Series",
                level=1,
                exam_frequency=3,
                importance=0.75,
                description="Series convergence and power series""""),
            # Lower frequency but important
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Multivariable Calculus",
                level=1,
                exam_frequency=4,
                importance=0.85,
                description="Partial derivatives, multiple integrals""""),
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Linear Algebra",
                level=1,
                exam_frequency=4,
                importance=0.9,
                description="Vectors, matrices, eigenvalues""""),
            KnowledgePoint(
                subject_id=math_subject.id,
                name=""""Probability Theory",
                level=1,
                exam_frequency=3,
                importance=0.7,
                description="Probability distributions, statistics""""),
        ]
        
        session.add_all(knowledge_points)
        await session.commit()
        print(f""""Created {len(knowledge_points)} knowledge points")

async def main():
    print("Initializing database...")
    await init_db()
    
    print("Initializing subjects...")
    await init_subjects()
    
    print("Initializing knowledge points...")
    await init_knowledge_points()
    
    print("Question bank initialization completed!")

if __name__ == "__main__":
    asyncio.run(main())
