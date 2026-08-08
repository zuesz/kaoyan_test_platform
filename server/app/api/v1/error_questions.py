"""Error question management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.error_question import ErrorQuestion, ReviewRecord
from app.models.question import Question
from app.models.subject import KnowledgePoint
from typing import List

router = APIRouter(prefix="/error-questions", tags=["Error Questions"])


def _eq_to_dict(e: ErrorQuestion, question: Question | None = None, kp_names: dict[str, str] | None = None) -> dict:
    """Serialize an ErrorQuestion, optionally embedding its question details."""
    kp_names = kp_names or {}
    d = {
        "id": e.id,
        "user_id": e.user_id,
        "question_id": e.question_id,
        "test_session_id": e.test_session_id,
        "wrong_answer": e.wrong_answer,
        "user_answer": e.user_answer,
        "is_mastered": e.is_mastered,
        "mastery_level": e.mastery_level,
        "review_count": e.review_count,
        "last_reviewed_at": e.last_reviewed_at.isoformat() if e.last_reviewed_at else None,
        "notes": e.notes,
        "tags": e.tags,
        "created_at": e.created_at.isoformat() if e.created_at else None,
        "updated_at": e.updated_at.isoformat() if e.updated_at else None,
    }
    if question is not None:
        d["question"] = {
            "id": str(question.id),
            "type": question.type,
            "content": question.content,
            "options": question.options,
            "answer": question.answer,
            "analysis": question.analysis,
            "difficulty": question.difficulty,
            "knowledge_point_id": question.knowledge_point_id,
            "knowledge_point_name": kp_names.get(str(question.knowledge_point_id), "") if question.knowledge_point_id else "",
        }
    return d


@router.get("")
async def list_error_questions(
    mastered: bool = None,
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List current user's error questions (with embedded question details)."""
    uid = str(current_user.id)
    query = select(ErrorQuestion).where(ErrorQuestion.user_id == uid)

    if mastered is not None:
        is_mastered = 2 if mastered else 0
        query = query.where(ErrorQuestion.is_mastered == is_mastered)

    query = query.order_by(ErrorQuestion.created_at.desc()).offset(skip).limit(limit)

    result = await db.execute(query)
    errors = result.scalars().all()

    # Real total (not page count)
    total = await db.execute(
        select(func.count()).select_from(ErrorQuestion).where(ErrorQuestion.user_id == uid)
    )
    total_count = total.scalar() or 0

    # Load questions for embedding
    qids = list({e.question_id for e in errors if e.question_id})
    qmap: dict[str, Question] = {}
    kp_names: dict[str, str] = {}
    if qids:
        q_result = await db.execute(select(Question).where(Question.id.in_(qids)))
        qmap = {str(q.id): q for q in q_result.scalars().all()}
        kp_ids = list({str(q.knowledge_point_id) for q in qmap.values() if q.knowledge_point_id})
        if kp_ids:
            kp_result = await db.execute(
                select(KnowledgePoint).where(KnowledgePoint.id.in_(kp_ids))
            )
            kp_names = {str(kp.id): kp.name for kp in kp_result.scalars().all()}

    items = [_eq_to_dict(e, qmap.get(e.question_id), kp_names) for e in errors]
    return {"items": items, "total": total_count}


@router.get("/{error_id}")
async def get_error_question(
    error_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get error question by ID."""
    result = await db.execute(
        select(ErrorQuestion).where(
            ErrorQuestion.id == error_id,
            ErrorQuestion.user_id == str(current_user.id)
        )
    )
    error_q = result.scalar_one_or_none()

    if not error_q:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Error question not found"
        )

    return error_q


@router.post("/{error_id}/review")
async def record_review(
    error_id: str,
    result: str,
    note: str = None,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Record a review for error question."""
    # Verify ownership
    result_db = await db.execute(
        select(ErrorQuestion).where(
            ErrorQuestion.id == error_id,
            ErrorQuestion.user_id == str(current_user.id)
        )
    )
    error_q = result_db.scalar_one_or_none()

    if not error_q:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Error question not found"
        )

    # Update review count
    error_q.review_count += 1
    error_q.last_reviewed_at = func.now()

    # Create review record
    review = ReviewRecord(
        error_question_id=error_id,
        result=result,
        note=note
    )
    db.add(review)

    await db.commit()
    await db.refresh(error_q)

    return {"message": "Review recorded", "review_count": error_q.review_count}


@router.patch("/{error_id}")
async def update_error_question(
    error_id: str,
    body: dict,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update mastery status / notes of an error question."""
    result_db = await db.execute(
        select(ErrorQuestion).where(
            ErrorQuestion.id == error_id,
            ErrorQuestion.user_id == str(current_user.id)
        )
    )
    error_q = result_db.scalar_one_or_none()

    if not error_q:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Error question not found"
        )

    if "is_mastered" in body:
        error_q.is_mastered = int(body["is_mastered"])
    if "mastery_level" in body:
        error_q.mastery_level = int(body["mastery_level"])
    if "notes" in body:
        error_q.notes = body["notes"]

    await db.commit()
    await db.refresh(error_q)
    return _eq_to_dict(error_q)


@router.delete("/{error_id}")
async def delete_error_question(
    error_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete an error question from the book."""
    result_db = await db.execute(
        select(ErrorQuestion).where(
            ErrorQuestion.id == error_id,
            ErrorQuestion.user_id == str(current_user.id)
        )
    )
    error_q = result_db.scalar_one_or_none()

    if not error_q:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Error question not found"
        )

    await db.delete(error_q)
    await db.commit()
    return {"message": "Deleted"}
