from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from app.core.database import get_db
from app.models.user import User
from app.models.subject import Subject, SubjectSelection
from app.schemas.subject import (
    SubjectResponse,
    SubjectSelectionCreate,
    SubjectSelectionResponse,
    KnowledgePointResponse,
)
from app.api.deps import get_current_user

router = APIRouter(prefix="/subjects", tags=["科目"])

@router.get("/", response_model=List[SubjectResponse])
async def list_subjects(
    db: AsyncSession = Depends(get_db)
):
    """"""获取科目列表"""""""""result = await db.execute(select(Subject).order_by(Subject.code))
    subjects = result.scalars().all()
    return [SubjectResponse.model_validate(s) for s in subjects]

@router.get(""""/{subject_id}", response_model=SubjectResponse)
async def get_subject(
    subject_id: str,
    db: AsyncSession = Depends(get_db)
):
    """"""获取科目详情"""""""""from uuid import UUID
    result = await db.execute(select(Subject).where(Subject.id == UUID(subject_id)))
    subject = result.scalar_one_or_none()
    
    if not subject:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""科目不存在"""")
    
    return SubjectResponse.model_validate(subject)

@router.post(""""/selection", response_model=SubjectSelectionResponse, status_code=status.HTTP_201_CREATED)
async def save_subject_selection(
    selection_create: SubjectSelectionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""保存科目组合选择"""""""""# 检查是否已有选择
    result = await db.execute(
        select(SubjectSelection).where(SubjectSelection.user_id == current_user.id)
    )
    existing = result.scalar_one_or_none()
    
    if existing:
        # 更新现有选择
        existing.politics = selection_create.politics
        existing.english_type = selection_create.english_type
        existing.math_type = selection_create.math_type
        existing.major_category = selection_create.major_category
        existing.major_code = selection_create.major_code
        existing.unified_exam_code = selection_create.unified_exam_code
        existing.self_defined_exam = selection_create.self_defined_exam
        
        await db.commit()
        await db.refresh(existing)
        return SubjectSelectionResponse.model_validate(existing)
    
    # 创建新选择
    selection = SubjectSelection(
        user_id=current_user.id,
        politics=selection_create.politics,
        english_type=selection_create.english_type,
        math_type=selection_create.math_type,
        major_category=selection_create.major_category,
        major_code=selection_create.major_code,
        unified_exam_code=selection_create.unified_exam_code,
        self_defined_exam=selection_create.self_defined_exam,
    )
    
    db.add(selection)
    await db.commit()
    await db.refresh(selection)
    
    return SubjectSelectionResponse.model_validate(selection)

@router.get(""""/selection/current", response_model=SubjectSelectionResponse)
async def get_current_selection(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""获取当前用户的科目组合选择"""""""""result = await db.execute(
        select(SubjectSelection).where(SubjectSelection.user_id == current_user.id)
    )
    selection = result.scalar_one_or_none()
    
    if not selection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""尚未选择科目组合"
        )
    
    return SubjectSelectionResponse.model_validate(selection)
