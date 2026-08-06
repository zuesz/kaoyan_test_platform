"""Study plan management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.study_plan import StudyPlan, PlanTask
from app.schemas.study_plan import (
    StudyPlanCreate, PlanTaskCreate
)
from app.models.question import Question
from app.models.subject import KnowledgePoint
from app.models.error_question import ErrorQuestion, MasteryLevel
from typing import List, Optional
from datetime import datetime, date as date_type, timedelta
import random
import uuid

from pydantic import BaseModel

router = APIRouter(prefix="/study-plans", tags=["Study Plans"])


def _build_plan_response(plan: StudyPlan, tasks: List[PlanTask]) -> dict:
    """Build a plan dict with tasks, matching StudyPlanResponse schema.
    
    IMPORTANT: Only access plain columns (no @property, no relationship lazy-load).
    Compute derived fields in Python only.
    """
    phase_name_map = {
        "preparation": "准备阶段",
        "basic": "基础阶段",
        "intensive": "强化阶段",
        "advanced": "冲刺阶段",
        "mock_exam": "模拟考试",
        "review": "复习回顾",
    }

    total_days = 0
    if plan.start_date and plan.end_date:
        total_days = (plan.end_date - plan.start_date).days + 1
    elif plan.start_date and plan.target_date:
        total_days = (plan.target_date - plan.start_date).days + 1

    return {
        "id": plan.id,
        "user_id": plan.user_id,
        "subject_id": plan.subject_id,
        "title": plan.name,
        "description": plan.description,
        "phase": plan.phase,
        "phase_name": phase_name_map.get(plan.phase, plan.phase),
        "status": plan.status,
        "target_score": plan.target_score,
        "daily_hours": plan.daily_hours,
        "target_date": plan.target_date,
        "start_date": plan.start_date,
        "end_date": plan.end_date,
        "progress": plan.progress,
        "total_tasks": plan.total_tasks,
        "completed_tasks": plan.completed_tasks,
        "total_days": total_days,
        "completed_days": 0,
        "tasks": [
            {
                "id": t.id,
                "study_plan_id": t.study_plan_id,
                "subject_id": None,
                "title": t.title,
                "type": t.type,
                "description": t.description,
                "status": t.status,
                "priority": t.priority,
                "day_index": t.day_index,
                "knowledge_point_ids": t.knowledge_point_ids,
                "resource_url": t.resource_url,
                "scheduled_date": t.scheduled_date,
                "completed_date": t.completed_date,
                "expected_duration": t.expected_duration,
                "actual_duration": t.actual_duration,
                "notes": t.notes,
                "hours": round(t.expected_duration / 60, 1) if t.expected_duration else 0.0,
                "created_at": t.created_at,
            }
            for t in tasks
        ],
        "created_at": plan.created_at,
        "updated_at": plan.updated_at,
    }


@router.get("/active")
async def get_active_plan(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get the current active study plan for the user."""
    result = await db.execute(
        select(StudyPlan)
        .where(
            StudyPlan.user_id == str(current_user.id),
            StudyPlan.status == "active"
        )
        .order_by(StudyPlan.created_at.desc())
        .limit(1)
    )
    plan = result.scalar_one_or_none()
    if not plan:
        raise HTTPException(status_code=404, detail="No active study plan found")

    tasks_result = await db.execute(
        select(PlanTask).where(PlanTask.study_plan_id == plan.id).order_by(PlanTask.day_index)
    )
    tasks = tasks_result.scalars().all()

    return _build_plan_response(plan, list(tasks))


class StudyPlanGenerateParams(BaseModel):
    """Parameters for auto-generating a study plan."""
    subject_id: str
    target_score: float = 70.0
    start_date: date_type
    end_date: date_type
    daily_hours: float = 4.0
    phase: str = "basic"


TASK_TYPE_TITLES = {
    "practice": ["专项练习", "巩固练习", "强化训练", "综合练习"],
    "review": ["知识点回顾", "章节复习", "概念梳理", "重点复习"],
    "error_review": ["错题回顾", "易错点突破", "错误分析", "错题重做"],
}


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_study_plan(
    params: StudyPlanGenerateParams,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Auto-generate a study plan with daily tasks."""
    total_days = (params.end_date - params.start_date).days + 1

    # Fetch distinct knowledge_point_ids from questions for the subject
    kp_result = await db.execute(
        select(Question.knowledge_point_id)
        .where(
            Question.subject_id == params.subject_id,
            Question.knowledge_point_id.isnot(None),
            Question.is_active == True,
        )
        .distinct()
    )
    kp_ids = [row[0] for row in kp_result.fetchall()]

    # Create the plan
    plan = StudyPlan(
        user_id=str(current_user.id),
        subject_id=params.subject_id,
        name=f"{params.phase}阶段学习计划",
        target_score=params.target_score,
        daily_hours=params.daily_hours,
        phase=params.phase,
        start_date=datetime.combine(params.start_date, datetime.min.time()),
        end_date=datetime.combine(params.end_date, datetime.min.time()),
        status="active",
        total_tasks=0,
        completed_tasks=0,
        progress=0.0,
    )
    db.add(plan)
    await db.flush()

    tasks_to_add = []
    task_types = list(TASK_TYPE_TITLES.keys())

    for day_index in range(total_days):
        # Generate 1-2 tasks per day
        num_tasks = random.randint(1, 2)
        for _ in range(num_tasks):
            task_type = random.choice(task_types)
            title = random.choice(TASK_TYPE_TITLES[task_type])
            scheduled_date = datetime.combine(
                params.start_date + timedelta(days=day_index), datetime.min.time()
            )
            # Assign random knowledge_point_ids (max 3)
            selected_kps = random.sample(kp_ids, min(len(kp_ids), 3)) if kp_ids else None
            task = PlanTask(
                study_plan_id=plan.id,
                type=task_type,
                title=title,
                description=f"第{day_index + 1}天 {title}",
                scheduled_date=scheduled_date,
                expected_duration=int(params.daily_hours * 60 / num_tasks),
                priority=random.randint(1, 5),
                day_index=day_index,
                knowledge_point_ids=selected_kps,
                status="pending",
            )
            tasks_to_add.append(task)

    db.add_all(tasks_to_add)
    plan.total_tasks = len(tasks_to_add)
    await db.commit()

    # Refresh to get created_at/updated_at
    await db.refresh(plan)
    return _build_plan_response(plan, tasks_to_add)


@router.get("/weak-points")
async def get_weak_points(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get weak knowledge points for the current user."""
    # Count correct (mastered) and wrong per knowledge_point_id
    result = await db.execute(
        select(
            Question.knowledge_point_id,
            func.sum(
                case((ErrorQuestion.is_mastered == MasteryLevel.MASTERED.value, 1), else_=0)
            ).label("correct"),
            func.sum(
                case((ErrorQuestion.is_mastered != MasteryLevel.MASTERED.value, 1), else_=0)
            ).label("wrong"),
        )
        .join(Question, Question.id == ErrorQuestion.question_id)
        .where(
            ErrorQuestion.user_id == str(current_user.id),
            Question.knowledge_point_id.isnot(None),
        )
        .group_by(Question.knowledge_point_id)
    )
    rows = result.all()

    if not rows:
        return []

    # Fetch knowledge point names
    kp_ids = [row[0] for row in rows]
    kp_result = await db.execute(
        select(KnowledgePoint).where(KnowledgePoint.id.in_(kp_ids))
    )
    kp_map = {kp.id: kp.name for kp in kp_result.scalars().all()}

    weak_points = []
    for kp_id, correct, wrong in rows:
        total = (correct or 0) + (wrong or 0)
        if total == 0:
            continue
        accuracy = correct / total
        priority = round((1 - accuracy) * 100, 1)
        weak_points.append({
            "id": kp_id,
            "name": kp_map.get(kp_id, f"知识点{kp_id[:8]}"),
            "accuracy": round(accuracy, 3),
            "priority": priority,
        })

    # Sort by priority descending
    weak_points.sort(key=lambda x: x["priority"], reverse=True)
    return weak_points


@router.get("")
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

    responses = []
    for plan in plans:
        tasks_result = await db.execute(
            select(PlanTask).where(PlanTask.study_plan_id == plan.id).order_by(PlanTask.day_index)
        )
        tasks = tasks_result.scalars().all()
        responses.append(_build_plan_response(plan, list(tasks)))

    return responses


@router.get("/{plan_id}")
async def get_study_plan(
    plan_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get study plan by ID with tasks."""
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == str(current_user.id)
        )
    )
    plan = result.scalar_one_or_none()

    if not plan:
        raise HTTPException(status_code=404, detail="Study plan not found")

    tasks_result = await db.execute(
        select(PlanTask).where(PlanTask.study_plan_id == plan.id).order_by(PlanTask.day_index)
    )
    tasks = tasks_result.scalars().all()

    return _build_plan_response(plan, list(tasks))


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_study_plan(
    plan_data: StudyPlanCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new study plan."""
    new_plan = StudyPlan(
        user_id=str(current_user.id),
        subject_id=plan_data.subject_id,
        name=plan_data.title,
        target_score=plan_data.target_score,
        daily_hours=plan_data.daily_hours,
        description=plan_data.description,
        start_date=plan_data.start_date,
        end_date=plan_data.end_date,
    )

    db.add(new_plan)
    await db.commit()

    return _build_plan_response(new_plan, [])


@router.put("/{plan_id}")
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
        raise HTTPException(status_code=404, detail="Study plan not found")

    plan.name = plan_data.title
    plan.description = plan_data.description
    plan.target_score = plan_data.target_score
    plan.daily_hours = plan_data.daily_hours
    if plan_data.start_date:
        plan.start_date = plan_data.start_date
    if plan_data.end_date:
        plan.end_date = plan_data.end_date

    await db.commit()
    await db.refresh(plan)

    tasks_result = await db.execute(
        select(PlanTask).where(PlanTask.study_plan_id == plan.id).order_by(PlanTask.day_index)
    )
    tasks = tasks_result.scalars().all()

    return _build_plan_response(plan, list(tasks))


@router.post("/{plan_id}/tasks", status_code=status.HTTP_201_CREATED)
async def create_plan_task(
    plan_id: str,
    task_data: PlanTaskCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a task in a study plan."""
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == str(current_user.id)
        )
    )
    plan = result.scalar_one_or_none()

    if not plan:
        raise HTTPException(status_code=404, detail="Study plan not found")

    new_task = PlanTask(
        study_plan_id=plan_id,
        type=task_data.type,
        title=task_data.title,
        description=task_data.description,
        knowledge_point_ids=task_data.knowledge_point_ids,
        resource_url=task_data.resource_url,
        scheduled_date=task_data.scheduled_date,
        expected_duration=task_data.expected_duration,
        priority=task_data.priority,
        day_index=task_data.day_index,
    )

    db.add(new_task)
    plan.total_tasks += 1
    await db.commit()

    return {
        "id": new_task.id,
        "study_plan_id": new_task.study_plan_id,
        "subject_id": None,
        "title": new_task.title,
        "type": new_task.type,
        "description": new_task.description,
        "status": new_task.status,
        "priority": new_task.priority,
        "day_index": new_task.day_index,
        "knowledge_point_ids": new_task.knowledge_point_ids,
        "resource_url": new_task.resource_url,
        "scheduled_date": new_task.scheduled_date,
        "completed_date": new_task.completed_date,
        "expected_duration": new_task.expected_duration,
        "actual_duration": new_task.actual_duration,
        "notes": new_task.notes,
        "hours": new_task.hours,
        "created_at": new_task.created_at,
    }


@router.patch("/{plan_id}/tasks/{task_id}")
async def update_task_status(
    plan_id: str,
    task_id: str,
    status: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update a task's status."""
    result = await db.execute(
        select(PlanTask).where(
            PlanTask.id == task_id,
            PlanTask.study_plan_id == plan_id
        )
    )
    task = result.scalar_one_or_none()

    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    old_status = task.status
    task.status = status

    if status == "completed":
        task.completed_date = datetime.utcnow()
        # Update plan counters
        plan_result = await db.execute(
            select(StudyPlan).where(StudyPlan.id == plan_id)
        )
        plan = plan_result.scalar_one()
        if old_status != "completed":
            plan.completed_tasks += 1
            plan.update_progress()

    await db.commit()

    return {
        "id": task.id,
        "study_plan_id": task.study_plan_id,
        "subject_id": None,
        "title": task.title,
        "type": task.type,
        "description": task.description,
        "status": task.status,
        "priority": task.priority,
        "day_index": task.day_index,
        "knowledge_point_ids": task.knowledge_point_ids,
        "resource_url": task.resource_url,
        "scheduled_date": task.scheduled_date,
        "completed_date": task.completed_date,
        "expected_duration": task.expected_duration,
        "actual_duration": task.actual_duration,
        "notes": task.notes,
        "hours": task.hours,
        "created_at": task.created_at,
    }


@router.post("/{plan_id}/tasks/{task_id}/complete")
async def complete_task(
    plan_id: str,
    task_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Mark a task as completed."""
    return await update_task_status(plan_id, task_id, "completed", current_user, db)
