"""Study plan management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.api.v1.tests import resolve_user
from app.models.user import User
from app.models.study_plan import StudyPlan, PlanTask
from app.schemas.study_plan import (
    StudyPlanCreate, PlanTaskCreate
)
from app.models.question import Question
from app.models.subject import KnowledgePoint
from app.models.error_question import ErrorQuestion, MasteryLevel
from app.models.test import TestSession, TestAnswer
from app.engine.analyzer import WeakPointAnalyzer, StudyPlanGenerator
from typing import List, Optional, Dict, Any
from datetime import datetime, date as date_type, timedelta
from uuid import UUID
import uuid

from pydantic import BaseModel

router = APIRouter(prefix="/study-plans", tags=["Study Plans"])


# 各阶段里程碑模板（day 为该阶段内的第几天）
PHASE_MILESTONES = {
    "preparation": [
        {"day": 7, "name": "第一周完成", "description": "完成备考准备与资料梳理"},
        {"day": 14, "name": "准备阶段结束", "description": "进入基础复习"},
    ],
    "basic": [
        {"day": 7, "name": "第一周完成", "description": "完成基础知识梳理"},
        {"day": 15, "name": "第二周完成", "description": "完成第一轮全面复习"},
        {"day": 30, "name": "基础阶段结束", "description": "进行阶段性测试"},
    ],
    "intensive": [
        {"day": 10, "name": "第一阶段完成", "description": "完成专项强化"},
        {"day": 25, "name": "第二阶段完成", "description": "完成综合提升"},
        {"day": 40, "name": "强化阶段结束", "description": "进入冲刺模考"},
    ],
    "advanced": [
        {"day": 7, "name": "冲刺开始", "description": "高频考点速记"},
        {"day": 14, "name": "真题演练", "description": "完成近年真题"},
        {"day": 20, "name": "最后冲刺", "description": "模拟考试+查漏补缺"},
    ],
    "mock_exam": [
        {"day": 7, "name": "模拟中期", "description": "完成中期模考"},
        {"day": 14, "name": "模拟结束", "description": "全真模拟复盘"},
    ],
    "review": [
        {"day": 7, "name": "回顾一周", "description": "薄弱点复盘"},
        {"day": 14, "name": "回顾结束", "description": "巩固收尾"},
    ],
}


def _compute_milestones(phase: str, total_days: int) -> List[Dict[str, Any]]:
    """根据阶段与总天数计算里程碑节点。"""
    ms = PHASE_MILESTONES.get(phase, PHASE_MILESTONES["basic"])
    return [m for m in ms if m["day"] <= total_days]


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
        "milestones": _compute_milestones(plan.phase, total_days),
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
    current_user: User = Depends(resolve_user),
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
    subject_id: Optional[str] = None
    subject_ids: Optional[List[str]] = None
    target_score: float = 70.0
    start_date: date_type
    end_date: date_type
    daily_hours: float = 4.0
    phase: str = "basic"


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_study_plan(
    params: StudyPlanGenerateParams,
    current_user: User = Depends(resolve_user),
    db: AsyncSession = Depends(get_db)
):
    """基于测试结果自动生成薄弱点驱动的个性化学习计划。

    若 subject_id 为空，自动推导：
    1. 优先取当前活跃学习计划的科目
    2. 否则取已完成测试中作答最多的科目
    3. 若仍无记录，返 400
    """

    # 0) 确定目标科目（支持单科 subject_id 与多科 subject_ids）
    target_subject_ids: List[str] = list(params.subject_ids or [])
    primary_subject_id: Optional[str] = None
    if params.subject_id:
        if params.subject_id not in target_subject_ids:
            target_subject_ids.insert(0, params.subject_id)

    if not target_subject_ids:
        # 优先取当前活跃计划科目
        active_plan_result = await db.execute(
            select(StudyPlan)
            .where(
                StudyPlan.user_id == str(current_user.id),
                StudyPlan.status == "active"
            )
            .order_by(StudyPlan.created_at.desc())
            .limit(1)
        )
        active_plan = active_plan_result.scalar_one_or_none()
        if active_plan and active_plan.subject_id:
            primary_subject_id = active_plan.subject_id
            target_subject_ids = [primary_subject_id]
        else:
            # 回退：取已完成测试中作答最多的科目
            count_result = await db.execute(
                select(
                    Question.subject_id,
                    func.count().label("cnt"),
                )
                .select_from(TestSession)
                .join(
                    TestAnswer,
                    TestAnswer.test_session_id == TestSession.id,
                )
                .join(
                    Question,
                    Question.id == TestAnswer.question_id,
                )
                .where(
                    TestSession.user_id == str(current_user.id),
                    TestSession.status == "completed",
                )
                .group_by(Question.subject_id)
                .order_by(func.count().desc())
                .limit(1)
            )
            row = count_result.first()
            if row:
                primary_subject_id = row[0]
                target_subject_ids = [primary_subject_id]
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="暂无测试记录，请先完成一次测试后再生成学习计划",
                )

    primary_subject_id = target_subject_ids[0]
    total_days = (params.end_date - params.start_date).days + 1

    # 1) 基于测试结果识别薄弱知识点（按所考科目精确限定范围）
    analyzer = WeakPointAnalyzer(db)
    weak_points = await analyzer.analyze_weak_points_by_subjects(
        str(current_user.id), [UUID(s) for s in target_subject_ids]
    )

    # 2) 若无测试数据，回退到这些科目大纲知识点（按 importance*frequency 排序）
    if not weak_points:
        for sid in target_subject_ids:
            kp_result = await db.execute(
                select(KnowledgePoint).where(
                    KnowledgePoint.subject_id == sid,
                    KnowledgePoint.is_active == True,
                )
            )
        for kp in kp_result.scalars().all():
            imp = kp.importance or 1
            freq = kp.frequency or 0
            priority = (1 - 0.5) * (1 + freq / 5.0) * imp * 100
            action = WeakPointAnalyzer.build_action_guidance(0.5, is_tested=False)
            weak_points.append(
                {
                    "kp_id": str(kp.id),
                    "name": kp.name,
                    "accuracy": 0.5,
                    "priority_score": round(priority, 2),
                    "diagnosis": "尚未测试，按大纲重点安排复习",
                    "action_level": action["action_level"],
                    "action_label": action["action_label"],
                    "recommendation": action["recommendation"],
                }
            )

    # 3) 用规则引擎生成计划
    engine_phase = {
        "basic": "foundation",
        "intensive": "reinforce",
        "advanced": "sprint",
        "preparation": "foundation",
        "mock_exam": "sprint",
        "review": "foundation",
    }.get(params.phase, "foundation")

    generator = StudyPlanGenerator(db)
    plan_dict = await generator.generate_plan(
        user_id=str(current_user.id),
        weak_points=weak_points,
        phase=engine_phase,
        total_days=total_days,
        daily_study_hours=params.daily_hours,
        target_score=params.target_score,
    )

    # 4) 持久化计划
    plan = StudyPlan(
        user_id=str(current_user.id),
        subject_id=primary_subject_id,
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

    wp_priority = {wp["kp_id"]: wp.get("priority_score", 60) for wp in weak_points}
    tasks_to_add = []
    for t in plan_dict["daily_tasks"]:
        kp_id = t.get("knowledge_point_id")
        if kp_id:
            prio = int(min(5, max(1, round(wp_priority.get(kp_id, 60) / 20))))
        else:
            prio = 3
        task = PlanTask(
            study_plan_id=plan.id,
            type=t["type"],
            title=t.get("description") or f"第{t['day_index']}天任务",
            description=t.get("description"),
            scheduled_date=datetime.combine(
                params.start_date + timedelta(days=t["day_index"] - 1),
                datetime.min.time(),
            ),
            expected_duration=int((t.get("hours") or params.daily_hours) * 60),
            priority=prio,
            day_index=t["day_index"],
            knowledge_point_ids=[kp_id] if kp_id else None,
            status=t.get("status", "pending"),
        )
        tasks_to_add.append(task)

    db.add_all(tasks_to_add)
    plan.total_tasks = len(tasks_to_add)
    await db.commit()

    await db.refresh(plan)

    resp = _build_plan_response(plan, tasks_to_add)
    resp["weak_points"] = [
        {
            "kp_id": wp["kp_id"],
            "kp_name": wp.get("name") or wp.get("kp_id"),
            "accuracy": wp.get("accuracy", 0),
            "priority_score": wp.get("priority_score", 0),
            "diagnosis": wp.get("diagnosis", ""),
            "action_label": wp.get("action_label", ""),
            "recommendation": wp.get("recommendation", ""),
        }
        for wp in plan_dict.get("weak_points", [])[:10]
    ]
    return resp


@router.get("/weak-points")
async def get_weak_points(
    current_user: User = Depends(resolve_user),
    db: AsyncSession = Depends(get_db)
):
    """Get weak knowledge points for the current user."""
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
        action = WeakPointAnalyzer.build_action_guidance(accuracy)
        weak_points.append({
            "kp_id": kp_id,
            "kp_name": kp_map.get(kp_id, f"知识点{kp_id[:8]}"),
            "accuracy": round(accuracy, 3),
            "priority_score": priority,
            "action_label": action["action_label"],
            "recommendation": action["recommendation"],
        })

    weak_points.sort(key=lambda x: x["priority_score"], reverse=True)
    return weak_points


@router.get("")
async def list_study_plans(
    skip: int = 0,
    limit: int = 20,
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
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
    current_user: User = Depends(resolve_user),
    db: AsyncSession = Depends(get_db)
):
    """Mark a task as completed."""
    return await update_task_status(plan_id, task_id, "completed", current_user, db)
