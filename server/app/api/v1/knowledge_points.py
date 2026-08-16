"""Knowledge point API endpoints."""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional

from app.core.database import get_db
from app.models.subject import KnowledgePoint
from app.models.question import Question

router = APIRouter(prefix="/knowledge-points", tags=["KnowledgePoints"])


@router.get("")
async def list_knowledge_points(
    subject_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """List knowledge points with per-KP question count.

    Used by the admin review console (dropdown + overview) and the
    WeakPointAnalyzer tuning UI. Publicly readable so the practice/analysis
    pages can display KP labels without admin auth.
    """
    stmt = (
        select(
            KnowledgePoint,
            func.count(Question.id).label("question_count"),
        )
        .outerjoin(
            Question,
            Question.knowledge_point_id == KnowledgePoint.id,
        )
    )
    if subject_id:
        stmt = stmt.where(KnowledgePoint.subject_id == subject_id)
    stmt = stmt.group_by(KnowledgePoint.id).order_by(
        KnowledgePoint.subject_id, KnowledgePoint.level, KnowledgePoint.name
    )

    result = await db.execute(stmt)
    rows = result.all()

    return [
        {
            "id": kp.id,
            "subject_id": kp.subject_id,
            "name": kp.name,
            "code": kp.code,
            "level": kp.level,
            "importance": kp.importance,
            "frequency": kp.frequency,
            "question_count": qc or 0,
            "is_active": kp.is_active,
        }
        for kp, qc in rows
    ]
