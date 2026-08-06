"""User management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.api.deps import get_current_admin_user
from app.models.user import User
from app.models.test import TestSession
from app.models.study_plan import StudyPlan, PlanTask
from app.models.error_question import ErrorQuestion
from app.schemas.user import UserResponse, UserUpdate
from typing import List

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: User = Depends(get_current_active_user)
):
    """Get current user information."""
    return current_user


@router.get("/me/stats")
async def get_my_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get statistics for the current user."""
    uid = str(current_user.id)
    # Test sessions
    test_res = await db.execute(select(func.count(TestSession.id)).where(TestSession.user_id == uid))
    total_tests = test_res.scalar() or 0
    test_score_res = await db.execute(
        select(func.avg(TestSession.score))
        .where(TestSession.user_id == uid)
    )
    avg_score = round(test_score_res.scalar() or 0, 1)
    # Study plans
    plan_res = await db.execute(select(func.count(StudyPlan.id)).where(StudyPlan.user_id == uid))
    total_plans = plan_res.scalar() or 0
    # Tasks completed
    task_res = await db.execute(
        select(func.count(PlanTask.id))
        .join(StudyPlan, PlanTask.study_plan_id == StudyPlan.id)
        .where(StudyPlan.user_id == uid, PlanTask.status == "completed")
    )
    tasks_completed = task_res.scalar() or 0
    # Error questions
    eq_res = await db.execute(select(func.count(ErrorQuestion.id)).where(ErrorQuestion.user_id == uid))
    total_errors = eq_res.scalar() or 0
    return {
        "total_tests": total_tests,
        "avg_score": avg_score,
        "total_plans": total_plans,
        "tasks_completed": tasks_completed,
        "total_error_questions": total_errors
    }


# User settings are stored in profile fields (nickname/avatar); no separate model needed yet.
# GET/PUT /users/me/settings returns current user profile as settings.
@router.get("/me/settings")
async def get_my_settings(
    current_user: User = Depends(get_current_active_user)
):
    """Get current user settings (profile-based)."""
    return {
        "nickname": current_user.nickname,
        "avatar": current_user.avatar,
        "email": current_user.email,
        "role": current_user.role,
    }


@router.put("/me/settings")
async def update_my_settings(
    settings_data: dict,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update current user settings."""
    if "nickname" in settings_data:
        current_user.nickname = settings_data["nickname"]
    if "avatar" in settings_data:
        current_user.avatar = settings_data["avatar"]
    await db.commit()
    await db.refresh(current_user)
    return {
        "nickname": current_user.nickname,
        "avatar": current_user.avatar,
    }


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    user_data: UserUpdate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update current user information."""
    if user_data.nickname is not None:
        current_user.nickname = user_data.nickname
    if user_data.avatar is not None:
        current_user.avatar = user_data.avatar

    await db.commit()
    await db.refresh(current_user)

    return current_user


@router.get("", response_model=List[UserResponse])
async def list_users(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """List all users (admin only)."""
    result = await db.execute(select(User).offset(skip).limit(limit))
    users = result.scalars().all()

    return users


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    current_user: User = Depends(get_current_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Get user by ID (admin only)."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return user


@router.put("/{user_id}/deactivate")
async def deactivate_user(
    user_id: str,
    current_user: User = Depends(get_current_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Deactivate a user (admin only)."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    user.is_active = False
    await db.commit()

    return {"message": "User deactivated successfully"}


@router.put("/{user_id}/activate")
async def activate_user(
    user_id: str,
    current_user: User = Depends(get_current_admin_user),
    db: AsyncSession = Depends(get_db)
):
    """Activate a user (admin only)."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    user.is_active = True
    await db.commit()

    return {"message": "User activated successfully"}
