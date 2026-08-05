"""Error question management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.error_question import ErrorQuestion, ReviewRecord
from typing import List

router = APIRouter(prefix="/error-questions", tags=["Error Questions"])


@router.get("")
async def list_error_questions(
    mastered: bool = None,
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List current user's error questions."""
    query = select(ErrorQuestion).where(ErrorQuestion.user_id == str(current_user.id))

    if mastered is not None:
        is_mastered = 2 if mastered else 0
        query = query.where(ErrorQuestion.is_mastered == is_mastered)

    query = query.order_by(ErrorQuestion.created_at.desc()).offset(skip).limit(limit)

    result = await db.execute(query)
    errors = result.scalars().all()

    return {"items": errors, "total": len(errors)}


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
