"""Subject management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.subject import Subject, SubjectSelection, SubjectCategory, KnowledgePoint
from app.schemas.subject import SubjectResponse, SubjectSelectionResponse, SubjectCreate, SubjectSelectionCreate
from typing import List

router = APIRouter(prefix="/subjects", tags=["Subjects"])


@router.get("/public")
async def list_public_subjects(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    """List subjects available for public browsing (no auth required)."""
    result = await db.execute(
        select(Subject).where(Subject.category != "specialized").offset(skip).limit(limit)
    )
    return result.scalars().all()


@router.get("", response_model=List[SubjectResponse])
async def list_subjects(
    category: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db)
):
    """List all subjects."""
    query = select(Subject).where(Subject.is_active == True)
    if category:
        query = query.where(Subject.category == category)
    query = query.offset(skip).limit(limit)

    result = await db.execute(query)
    subjects = result.scalars().all()

    return subjects


@router.get("/major")
async def list_major_subjects(
    category: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List subjects, optionally filtered by category (aligned with examService.getSubjectsByCategory)."""
    query = select(Subject).where(Subject.is_active == True)
    if category:
        query = query.where(Subject.category == category)
    query = query.order_by(Subject.name)

    result = await db.execute(query)
    subjects = result.scalars().all()
    return [
        {
            "id": str(s.id),
            "name": s.name,
            "code": s.code,
            "category": s.category,
            "score": getattr(s, "total_score", None),
            "year": getattr(s, "year", None),
        }
        for s in subjects
    ]


@router.get("/{subject_id}", response_model=SubjectResponse)
async def get_subject(
    subject_id: str,
    db: AsyncSession = Depends(get_db)
):
    """Get subject by ID."""
    result = await db.execute(select(Subject).where(Subject.id == subject_id))
    subject = result.scalar_one_or_none()

    if not subject:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found"
        )

    return subject


@router.post("", response_model=SubjectResponse, status_code=status.HTTP_201_CREATED)
async def create_subject(
    subject_data: SubjectCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new subject (admin only in production)."""
    # Check if code already exists
    result = await db.execute(select(Subject).where(Subject.code == subject_data.code))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Subject code already exists")

    new_subject = Subject(
        code=subject_data.code,
        name=subject_data.name,
        category=subject_data.category,
        total_score=subject_data.total_score or 100,
        description=subject_data.description,
        year=subject_data.year or 2024,
        exam_type=subject_data.exam_type,
        pass_score=subject_data.pass_score or 60,
        weight=subject_data.weight or 100,
    )

    db.add(new_subject)
    await db.commit()
    await db.refresh(new_subject)

    return new_subject


@router.get("/selection/me", response_model=SubjectSelectionResponse)
async def get_my_subject_selection(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get current user's subject selection."""
    result = await db.execute(
        select(SubjectSelection).where(SubjectSelection.user_id == str(current_user.id))
    )
    selection = result.scalar_one_or_none()

    if not selection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject selection not found. Please create one first."
        )

    return selection


@router.post("/selection", response_model=SubjectSelectionResponse, status_code=status.HTTP_201_CREATED)
async def create_subject_selection(
    selection_data: SubjectSelectionCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create subject selection for current user."""
    # Check if selection already exists
    result = await db.execute(
        select(SubjectSelection).where(SubjectSelection.user_id == str(current_user.id))
    )
    existing = result.scalar_one_or_none()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Subject selection already exists. Use PUT to update."
        )

    new_selection = SubjectSelection(
        user_id=str(current_user.id),
        politics=selection_data.politics,
        english_type=selection_data.english_type,
        math_type=selection_data.math_type,
        major_category=selection_data.major_category,
        major_code=selection_data.major_code,
        unified_exam_code=selection_data.unified_exam_code,
        self_defined_exam=selection_data.self_defined_exam,
        degree_type=selection_data.degree_type
    )

    db.add(new_selection)
    await db.commit()
    await db.refresh(new_selection)

    return new_selection


@router.put("/selection", response_model=SubjectSelectionResponse)
async def update_subject_selection(
    selection_data: SubjectSelectionCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Update subject selection for current user."""
    result = await db.execute(
        select(SubjectSelection).where(SubjectSelection.user_id == str(current_user.id))
    )
    selection = result.scalar_one_or_none()

    if not selection:
        # Create if not exists
        selection = SubjectSelection(user_id=str(current_user.id))
        db.add(selection)

    selection.politics = selection_data.politics
    selection.english_type = selection_data.english_type
    selection.math_type = selection_data.math_type
    selection.major_category = selection_data.major_category
    selection.major_code = selection_data.major_code
    selection.unified_exam_code = selection_data.unified_exam_code
    selection.self_defined_exam = selection_data.self_defined_exam
    selection.degree_type = selection_data.degree_type

    await db.commit()
    await db.refresh(selection)

    return selection
