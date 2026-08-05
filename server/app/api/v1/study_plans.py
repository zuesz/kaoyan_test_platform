from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from uuid import UUID
from datetime import datetime, timedelta

from app.core.database import get_db
from app.models.user import User
from app.models.study_plan import StudyPlan, PlanTask, PlanPhase, TaskType, TaskStatus
from app.schemas.study_plan import (
    StudyPlanGenerate,
    PlanTaskResponse,
    StudyPlanResponse,
    StudyPlanDetailResponse,
    PlanTaskComplete,
)
from app.api.deps import get_current_user
from app.engine.analyzer import WeakPointAnalyzer, StudyPlanGenerator

router = APIRouter(prefix="/study-plans", tags=["瀛範璁垝"])

@router.post("/generate", response_model=StudyPlanDetailResponse, status_code=status.HTTP_201_CREATED)
async def generate_study_plan(
    plan_generate: StudyPlanGenerate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""鐢熸垚瀛範璁垝"""""""""# 鍒嗘瀽鐢埛鐨勮杽寮辩煡璇嗙偣
    analyzer = WeakPointAnalyzer(db)
    subject_id = UUID(str(plan_generate.subject_id)) if plan_generate.subject_id else None
    weak_points = await analyzer.analyze_user_weak_points(
        user_id=current_user.id,
        subject_id=subject_id,
    )
    
    # 濡傛灉娌湁绛旈璁板綍锛屼娇鐢粯璁杽寮辩偣
    if not weak_points:
        weak_points = [
            {""""kp_id": "default_1", "accuracy": 0.5, "priority_score": 75.0, "diagnosis": "鍩虹钖勫急锛岄渶瑕佸姞寮虹粌涔?},
            {"kp_id": "default_2", "accuracy": 0.45, "priority_score": 82.5, "diagnosis": "姒傚康鐞嗚涓嶆竻"},
            {"kp_id": "default_3", "accuracy": 0.55, "priority_score": 67.5, "diagnosis": "闇瑕佸珐鍥烘彁鍗?},
        ]
    
    # 鐢熸垚瀛範璁垝
    plan_generator = StudyPlanGenerator(db)
    plan_data = await plan_generator.generate_plan(
        user_id=current_user.id,
        weak_points=weak_points,
        phase=plan_generate.phase,
        total_days=plan_generate.total_days,
        daily_study_hours=plan_generate.daily_study_hours,
        target_score=plan_generate.target_score,
    )
    
    # 鍋滅敤涔嬪墠鐨勮鍒?    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.user_id == current_user.id,
            StudyPlan.is_active == True
        )
    )
    active_plans = result.scalars().all()
    for p in active_plans:
        p.is_active = False
    
    # 鍒涘缓鏂拌鍒?    plan = StudyPlan(
        user_id=current_user.id,
        phase=PlanPhase(plan_generate.phase),
        total_days=plan_generate.total_days,
        daily_study_hours=plan_generate.daily_study_hours,
        target_score=plan_generate.target_score,
        weak_points=weak_points,
        start_date=datetime.utcnow(),
        end_date=datetime.utcnow() + timedelta(days=plan_generate.total_days),
    )
    
    db.add(plan)
    await db.commit()
    await db.refresh(plan)
    
    # 鍒涘缓姣忔棩浠诲姟
    tasks = []
    for task_data in plan_data.get("daily_tasks", []):
        kp_id = task_data.get("knowledge_point_id")
        if kp_id and kp_id.startswith("default_"):
            kp_id = None
        
        task = PlanTask(
            plan_id=plan.id,
            type=TaskType(task_data["type"]),
            day_index=task_data["day_index"],
            order=len([t for t in tasks if t.day_index == task_data["day_index"]]) + 1,
            knowledge_point_id=UUID(kp_id) if kp_id else None,
            knowledge_point_name=task_data.get("description", "),
            scheduled_date=plan.start_date + timedelta(days=task_data["day_index"]-1),
        )
        db.add(task)
        tasks.append(task)
    
    await db.commit()
    
    # 鏇存柊浠诲姟缁熻
    plan.total_tasks = len(tasks)
    await db.commit()
    await db.refresh(plan)
    
    # 鑾峰彇瀹屾暣鐨勪换鍔垪琛?    tasks_result = await db.execute(
        select(PlanTask).where(PlanTask.plan_id == plan.id).order_by(PlanTask.day_index, PlanTask.order)
    )
    all_tasks = tasks_result.scalars().all()
    
    return StudyPlanDetailResponse(
        **StudyPlanResponse.model_validate(plan).model_dump(),
        tasks=[PlanTaskResponse.model_validate(t) for t in all_tasks],
    )

@router.get("/active", response_model=StudyPlanDetailResponse)
async def get_active_plan(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""鑾峰彇褰撳墠娲昏穬鐨勫涔犺鍒?"""""""result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.user_id == current_user.id,
            StudyPlan.is_active == True
        ).order_by(StudyPlan.created_at.desc())
    )
    plan = result.scalar_one_or_none()
    
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="""鏆傛棤娲昏穬鐨勫涔犺鍒?
        )
    
    # 鑾峰彇浠诲姟鍒楄
    tasks_result = await db.execute(
        select(PlanTask).where(PlanTask.plan_id == plan.id).order_by(PlanTask.day_index, PlanTask.order)
    )
    tasks = tasks_result.scalars().all()
    
    return StudyPlanDetailResponse(
        **StudyPlanResponse.model_validate(plan).model_dump(),
        tasks=[PlanTaskResponse.model_validate(t) for t in tasks],
    )

@router.put("/tasks/{task_id}/complete", response_model=PlanTaskResponse)
async def complete_task(
    task_id: str,
    complete_data: PlanTaskComplete,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""鏍囪浠诲姟瀹屾垚"""""""""result = await db.execute(
        select(PlanTask).where(PlanTask.id == UUID(task_id))
    )
    task = result.scalar_one_or_none()
    
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""浠诲姟涓嶅瓨鍦?
        )
    
    # 楠岃瘉鏉冮檺
    plan_result = await db.execute(
        select(StudyPlan).where(StudyPlan.id == task.plan_id)
    )
    plan = plan_result.scalar_one_or_none()
    
    if plan.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="鏃犳潈鎿嶄綔姝换鍔?
        )
    
    # 鏇存柊浠诲姟鐘舵?    task.status = TaskStatus.COMPLETED
    task.completed_at = datetime.utcnow()
    task.time_spent = complete_data.time_spent
    task.score = complete_data.score
    task.accuracy = complete_data.accuracy
    
    await db.commit()
    await db.refresh(task)
    
    # 鏇存柊璁垝杩涘害
    plan.completed_tasks += 1
    await db.commit()
    
    return PlanTaskResponse.model_validate(task)

@router.get("/weak-points", response_model=list)
async def get_weak_points(
    subject_id: str = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""鑾峰彇鐢埛鐨勮杽寮辩煡璇嗙偣鍒嗘瀽锛堜笉鐢熸垚璁垝锛?"""
    analyzer = WeakPointAnalyzer(db)
    subject_uuid = UUID(subject_id) if subject_id else None
    
    weak_points = await analyzer.analyze_user_weak_points(
        user_id=current_user.id,
        subject_id=subject_uuid,
    )
    
    return weak_points
