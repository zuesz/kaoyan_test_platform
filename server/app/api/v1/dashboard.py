"""Dashboard API endpoints."""
from fastapi import APIRouter, Depends, Query, Body
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from datetime import datetime, date, timedelta

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.test import TestSession
from app.models.question import Question
from app.models.error_question import ErrorQuestion
from app.models.study_plan import PlanTask, StudyPlan
from app.models.subject import SubjectSelection, Subject

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
async def get_dashboard(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get full dashboard data for current user."""
    user_id = str(current_user.id)
    
    # Get stats
    stats = await _get_stats(user_id, db)
    
    # Get today's tasks
    today_tasks = await _get_today_tasks(user_id, db)
    
    # Get recent tests
    recent_tests = await _get_recent_tests(user_id, db, limit=5)
    
    # Get weak points (mock data for now)
    weak_points = await _get_weak_points(user_id, db)
    
    # Get selected subjects
    selected_subjects = await _get_selected_subjects(user_id, db)
    
    return {
        "data": {
            "data": {
                "stats": stats,
                "today_tasks": today_tasks,
                "recent_tests": recent_tests,
                "weak_points": weak_points,
                "selected_subjects": selected_subjects
            }
        }
    }


@router.get("/overview")
async def get_dashboard_overview(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get dashboard stats overview for current user."""
    user_id = str(current_user.id)
    stats = await _get_stats(user_id, db)
    
    return {
        "data": {
            "data": stats
        }
    }


@router.get("/tasks/today")
async def get_today_tasks(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get today's tasks for current user."""
    user_id = str(current_user.id)
    today_tasks = await _get_today_tasks(user_id, db)
    
    return {
        "data": {
            "data": today_tasks
        }
    }


@router.get("/tests/recent")
async def get_recent_tests(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=5, ge=1, le=20)
):
    """Get recent tests for current user."""
    user_id = str(current_user.id)
    recent_tests = await _get_recent_tests(user_id, db, limit)
    
    return {
        "data": {
            "data": recent_tests
        }
    }


@router.patch("/tasks/{taskId}")
async def update_task_status(
    taskId: str,
    status: str = Body(..., embed=True),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update task status."""
    user_id = str(current_user.id)
    
    # Find the task
    result = await db.execute(
        select(PlanTask).join(StudyPlan).where(
            PlanTask.id == taskId,
            StudyPlan.user_id == user_id
        )
    )
    task = result.scalar_one_or_none()
    
    if not task:
        return {
            "data": {
                "success": False,
                "message": "Task not found"
            }
        }
    
    # Update status
    task.status = status
    if status == "completed":
        task.completed_date = datetime.utcnow()
    
    await db.commit()
    await db.refresh(task)
    
    return {
        "data": {
            "success": True,
            "data": {
                "id": str(task.id),
                "title": task.title,
                "type": task.type,
                "status": task.status,
                "knowledge_point": task.knowledge_point_ids[0] if task.knowledge_point_ids else None
            }
        }
    }


# Helper functions

async def _get_stats(user_id: str, db: AsyncSession) -> dict:
    """Get dashboard statistics."""
    # Count total questions answered
    result = await db.execute(
        select(func.count(TestSession.id)).where(TestSession.user_id == user_id)
    )
    total_tests = result.scalar() or 0
    
    # Get total questions from completed tests
    result = await db.execute(
        select(func.sum(TestSession.total_questions)).where(
            TestSession.user_id == user_id,
            TestSession.status == "completed"
        )
    )
    total_questions = result.scalar() or 0
    
    # Get correct count from completed tests
    result = await db.execute(
        select(func.sum(TestSession.correct_count)).where(
            TestSession.user_id == user_id,
            TestSession.status == "completed"
        )
    )
    mastered = result.scalar() or 0
    
    # Count error questions
    result = await db.execute(
        select(func.count(ErrorQuestion.id)).where(ErrorQuestion.user_id == user_id)
    )
    error_count = result.scalar() or 0
    
    # Calculate accuracy
    accuracy = round((mastered / total_questions * 100), 1) if total_questions > 0 else 0.0
    
    # Get total study time (duration from completed tests)
    result = await db.execute(
        select(func.sum(TestSession.duration)).where(
            TestSession.user_id == user_id,
            TestSession.status == "completed"
        )
    )
    total_time = result.scalar() or 0
    
    # Calculate streak days (simplified - count consecutive days with activity)
    result = await db.execute(
        select(func.date(TestSession.created_at)).where(
            TestSession.user_id == user_id
        ).distinct().order_by(func.date(TestSession.created_at).desc()).limit(30)
    )
    dates = result.scalars().all()
    streak_days = _calculate_streak(dates)
    
    return {
        "total_questions": total_questions,
        "mastered": mastered,
        "error_count": error_count,
        "accuracy": accuracy,
        "total_time": total_time,
        "streak_days": streak_days
    }


def _calculate_streak(dates: list) -> int:
    """Calculate consecutive study days."""
    if not dates:
        return 0
    
    streak = 0
    today = date.today()
    
    for i, d in enumerate(dates):
        if isinstance(d, str):
            d = datetime.strptime(d, "%Y-%m-%d").date()
        
        expected_date = today - timedelta(days=i)
        if d == expected_date:
            streak += 1
        else:
            break
    
    return streak


async def _get_today_tasks(user_id: str, db: AsyncSession) -> list:
    """Get today's tasks."""
    today = date.today()
    today_start = datetime.combine(today, datetime.min.time())
    today_end = datetime.combine(today, datetime.max.time())
    
    result = await db.execute(
        select(PlanTask).join(StudyPlan).where(
            StudyPlan.user_id == user_id,
            PlanTask.scheduled_date >= today_start,
            PlanTask.scheduled_date <= today_end,
            PlanTask.status != "completed"
        ).order_by(PlanTask.priority.desc())
    )
    tasks = result.scalars().all()
    
    return [
        {
            "id": str(task.id),
            "title": task.title,
            "type": task.type,
            "status": task.status,
            "knowledge_point": task.knowledge_point_ids[0] if task.knowledge_point_ids else None
        }
        for task in tasks
    ]


async def _get_recent_tests(user_id: str, db: AsyncSession, limit: int = 5) -> list:
    """Get recent test sessions."""
    result = await db.execute(
        select(TestSession).where(
            TestSession.user_id == user_id
        ).order_by(TestSession.created_at.desc()).limit(limit)
    )
    tests = result.scalars().all()
    
    return [
        {
            "id": str(test.id),
            "title": test.title or f"{test.mode} Test",
            "date": test.created_at.isoformat() if test.created_at else None,
            "score": int(test.score) if test.score else 0,
            "total_score": 100,
            "mode": test.mode if test.mode else "random"
        }
        for test in tests
    ]


async def _get_weak_points(user_id: str, db: AsyncSession) -> list:
    """Get weak knowledge points (mock data for now)."""
    # TODO: Implement proper aggregation from error_questions
    # For now, return empty list
    return []


async def _get_selected_subjects(user_id: str, db: AsyncSession) -> list:
    """Get user's selected subjects."""
    result = await db.execute(
        select(Subject.name).join(
            SubjectSelection, Subject.id == SubjectSelection.subject_id
        ).where(
            SubjectSelection.user_id == user_id,
            SubjectSelection.is_selected == True
        )
    )
    subjects = result.scalars().all()
    
    return list(subjects)


# Keep old endpoints for backward compatibility
@router.get("/stats")
async def get_dashboard_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get dashboard statistics for current user (legacy endpoint)."""
    user_id = str(current_user.id)
    stats = await _get_stats(user_id, db)
    
    return {
        "data": {
            "data": stats
        }
    }


@router.get("/recent-activity")
async def get_recent_activity(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get recent activity for current user (legacy endpoint)."""
    user_id = str(current_user.id)
    recent_tests = await _get_recent_tests(user_id, db, limit=5)
    
    return {
        "data": {
            "data": {
                "recent_tests": recent_tests
            }
        }
    }


@router.get("/knowledge-mastery")
async def get_knowledge_mastery(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Per-subject mastery based on completed test accuracy (aligned with historyService.knowledgeMastery)."""
    user_id = str(current_user.id)
    result = await db.execute(
        select(Subject).where(Subject.is_active == True).order_by(Subject.name)
    )
    subjects = result.scalars().all()

    mastery_list = []
    for subj in subjects:
        sid = str(subj.id)
        res = await db.execute(
            select(
                func.coalesce(func.sum(TestSession.total_questions), 0),
                func.coalesce(func.sum(TestSession.correct_count), 0),
            ).where(
                TestSession.user_id == user_id,
                TestSession.subject_id == sid,
                TestSession.status == "completed",
            )
        )
        tq, tc = res.first()
        rate = round(tc / tq * 100, 1) if tq else 0.0
        mastery_list.append({
            "subject_id": sid,
            "subject_name": subj.name,
            "mastery": rate,
            "total_questions": int(tq),
            "correct_rate": rate,
        })
    return {"data": mastery_list}
