"""Study plan management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.study_plan import StudyPlan, PlanTask
from app.schemas.study_plan import StudyPlanCreate, StudyPlanResponse, PlanTaskCreate, PlanTaskResponse
from typing import List

router = APIRouter(prefix="/study-plans", tags=["Study Plans"])


@router.post("", response_model=StudyPlanResponse, status_code=status.HTTP_201_CREATED)
async def create_study_plan(
    plan_data: StudyPlanCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new study plan."""
    new_plan = StudyPlan(
        user_id=str(current_user.id),
        subject_id=plan_data.subject_id,
        title=plan_data.title,
        target_score=plan_data.target_score,
        daily_hours=plan_data.daily_hours,
        description=plan_data.description,
    )

    db.add(new_plan)
    await db.commit()
    await db.refresh(new_plan)

    return new_plan


@router.get("", response_model=List[StudyPlanResponse])
async def list_study_plans(
    skip: int = 0,
    limit: int = 20,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List current user's study plans."""
    result = await db.execute(
        select(StudyPlan)
        .where(StudyPlan.user_id == str(current_user.id))
        .order_by(StudyPlan.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    plans = result.scalars().all()

    return plans


@router.get("/{plan_id}", response_model=StudyPlanResponse)
async def get_study_plan(
    plan_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get study plan by ID."""
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == str(current_user.id)
        )
    )
    plan = result.scalar_one_or_none()

    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Study plan not found"
        )

    return plan


@router.put("/{plan_id}", response_model=StudyPlanResponse)
async def update_study_plan(
    plan_id: str,
    plan_data: StudyPlanCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update a study plan."""
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == str(current_user.id)
        )
    )
    plan = result.scalar_one_or_none()

    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Study plan not found"
        )

    plan.name = plan_data.name
    plan.description = plan_data.description
    plan.phase = plan_data.phase
    plan.target_date = plan_data.target_date
    plan.daily_hours = plan_data.daily_hours

    await db.commit()
    await db.refresh(plan)

    return plan


@router.post("/{plan_id}/tasks", response_model=PlanTaskResponse, status_code=status.HTTP_201_CREATED)
async def create_plan_task(
    plan_id: str,
    task_data: PlanTaskCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a task in a study plan."""
    # Verify plan ownership
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == str(current_user.id)
        )
    )
    plan = result.scalar_one_or_none()

    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Study plan not found"
        )

    new_task = PlanTask(
        study_plan_id=plan_id,
        type=task_data.type,
        title=task_data.title,
        description=task_data.description,
        knowledge_point_ids=task_data.knowledge_point_ids,
        resource_url=task_data.resource_url,
        scheduled_date=task_data.scheduled_date,
        expected_duration=task_data.expected_duration,
        priority=task_data.priority
    )

    db.add(new_task)
    await db.commit()
    await db.refresh(new_task)

    return new_task
