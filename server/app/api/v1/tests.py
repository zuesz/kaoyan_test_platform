"""Test session management API endpoints."""
import random
import uuid
import json
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, Body, status, Header
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, cast, Integer
from datetime import datetime
from typing import Optional

from app.core.database import get_db
from app.core.security import get_current_active_user, get_password_hash, decode_token
from app.models.user import User
from app.models.test import TestSession, TestAnswer
from app.models.question import Question
from app.models.subject import Subject, KnowledgePoint
from app.schemas.test import TestStartRequest

router = APIRouter(prefix="/tests", tags=["Tests"])


# ──────────────────────────────────────────────
# Guest account helpers
# ──────────────────────────────────────────────

async def get_or_create_guest_user(db: AsyncSession) -> User:
    """Get or create a guest user for unauthenticated sessions."""
    guest_email = "guest@kaoyan.local"
    result = await db.execute(select(User).where(User.email == guest_email))
    guest = result.scalar_one_or_none()
    if not guest:
        guest = User(
            email=guest_email,
            password=get_password_hash(str(uuid.uuid4())),
            nickname="游客",
        )
        db.add(guest)
        await db.flush()
    return guest


async def resolve_user(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Resolve current user: token auth → guest fallback (no 401)."""
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
        try:
            payload = decode_token(token)
            if payload:
                from app.models.user import User as U
                user_id: str = payload.get("sub")
                if user_id:
                    result = await db.execute(select(U).where(U.id == user_id))
                    user = result.scalar_one_or_none()
                    if user and user.is_active:
                        return user
        except Exception:
            pass
    return await get_or_create_guest_user(db)


# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

def _session_to_dict(session: TestSession) -> dict:
    """Convert a TestSession model instance to a flat dict."""
    return {
        "id": str(session.id),
        "user_id": session.user_id,
        "mode": session.mode,
        "subject_id": session.subject_id,
        "subject_ids": session.subject_ids or [],
        "subject_order": session.subject_order or [],
        "question_count": session.total_questions,
        "status": session.status,
        "title": session.title,
        "total_questions": session.total_questions,
        "correct_count": session.correct_count,
        "wrong_count": session.wrong_count,
        "blank_count": session.blank_count,
        "score": session.score,
        "duration": session.duration,
        "started_at": session.started_at.isoformat() if session.started_at else None,
        "submitted_at": session.submitted_at.isoformat() if session.submitted_at else None,
        "created_at": session.created_at.isoformat() if session.created_at else None,
        "updated_at": session.updated_at.isoformat() if session.updated_at else None,
        "time_limit": session.config.get("time_limit") if session.config else None,
    }


def _answer_to_dict(answer: TestAnswer) -> dict:
    """Convert a TestAnswer model instance to a dict."""
    return {
        "id": str(answer.id),
        "test_session_id": str(answer.test_session_id),
        "question_id": str(answer.question_id),
        "user_answer": answer.user_answer,
        "is_correct": answer.is_correct,
        "is_blank": answer.is_blank,
        "score": answer.score,
        "time_spent": answer.time_spent,
        "created_at": answer.created_at.isoformat() if answer.created_at else None,
        "updated_at": answer.updated_at.isoformat() if answer.updated_at else None,
    }


def _question_to_dict(q: Question) -> dict:
    """Convert a Question model instance to a dict."""
    return {
        "id": str(q.id),
        "subject_id": q.subject_id,
        "knowledge_point_id": q.knowledge_point_id,
        "type": q.type,
        "difficulty": q.difficulty,
        "content": q.content,
        "options": q.options,
        "answer": q.answer,
        "analysis": q.analysis,
        "source": q.source,
        "year": q.year,
        "correct_count": q.correct_count,
        "wrong_count": q.wrong_count,
        "is_master": q.is_master,
        "is_active": q.is_active,
        "created_at": q.created_at.isoformat() if q.created_at else None,
        "updated_at": q.updated_at.isoformat() if q.updated_at else None,
    }


def _normalize_answer(answer: str) -> str:
    """Normalize answer string for comparison: strip whitespace, sort multi-choice parts."""
    if not answer:
        return ""
    parts = [p.strip().upper() for p in str(answer).split(",") if p.strip()]
    return ",".join(sorted(parts))


def _is_answer_correct(user_answer: str, correct_answer: str) -> bool:
    """Check if user answer matches correct answer (handles single/multi choice)."""
    return _normalize_answer(user_answer) == _normalize_answer(correct_answer)


async def _select_questions_multi(
    db: AsyncSession,
    subject_ids: list[str],
    question_count: int,
    difficulty: Optional[str],
    shuffle: bool,
    seed: Optional[int],
) -> list[tuple[Question, str]]:
    """Select questions evenly distributed across subjects.
    Returns list of (Question, subject_id) tuples.
    """
    if not subject_ids:
        return []

    # Load all questions grouped by subject
    per_subject: dict[str, list[Question]] = {}
    for sid in subject_ids:
        query = select(Question).where(
            Question.is_active == True,
            Question.subject_id == sid,
        )
        if difficulty:
            query = query.where(Question.difficulty == difficulty)
        result = await db.execute(query)
        per_subject[sid] = list(result.scalars().all())

    # Remove subjects with no questions
    per_subject = {k: v for k, v in per_subject.items() if v}

    if not per_subject:
        return []

    # Calculate per-subject quota (round-robin with remainder for early subjects)
    total_available = sum(len(v) for v in per_subject.values())
    actual_count = min(question_count, total_available)

    if shuffle:
        rng = random.Random(seed)
    else:
        rng = random.Random(0)

    # Shuffle each subject pool
    for sid in per_subject:
        rng.shuffle(per_subject[sid])

    # Distribute: each subject gets floor(quota) or ceil depending on remainder
    subjects_with_q = list(per_subject.keys())
    base_quota = actual_count // len(subjects_with_q)
    remainder = actual_count % len(subjects_with_q)

    selected: list[tuple[Question, str]] = []
    for idx, sid in enumerate(subjects_with_q):
        quota = base_quota + (1 if idx < remainder else 0)
        selected.extend((q, sid) for q in per_subject[sid][:quota])

    # Shuffle the final merged list
    rng.shuffle(selected)

    return selected[:actual_count]


async def _select_questions(
    db: AsyncSession,
    mode: str,
    subject_id: Optional[str],
    question_count: int,
    difficulty: Optional[str],
    shuffle: bool,
    seed: Optional[int],
) -> list[Question]:
    """Select questions based on mode and filters (single subject, legacy)."""
    query = select(Question).where(Question.is_active == True)

    if subject_id:
        query = query.where(Question.subject_id == subject_id)

    if difficulty:
        query = query.where(Question.difficulty == difficulty)

    result = await db.execute(query)
    all_questions = list(result.scalars().all())

    if not all_questions:
        return []

    if shuffle:
        rng = random.Random(seed)
    else:
        rng = random.Random()
        rng.shuffle(all_questions)

    if mode == "CHAPTER_TEST":
        with_kp = [q for q in all_questions if q.knowledge_point_id]
        without_kp = [q for q in all_questions if not q.knowledge_point_id]
        interleaved = []
        wi, wo = 0, 0
        while wi < len(with_kp) or wo < len(without_kp):
            if wi < len(with_kp):
                interleaved.append(with_kp[wi]); wi += 1
            if wo < len(without_kp):
                interleaved.append(without_kp[wo]); wo += 1
        all_questions = interleaved

    return all_questions[:question_count]


async def _load_subject_info(db: AsyncSession, subject_ids: list[str]) -> dict[str, dict]:
    """Load subject name/code info for a list of subject IDs."""
    if not subject_ids:
        return {}
    result = await db.execute(
        select(Subject).where(Subject.id.in_(subject_ids))
    )
    subjects = result.scalars().all()
    return {
        str(s.id): {"id": str(s.id), "name": s.name, "code": s.code}
        for s in subjects
    }


# ──────────────────────────────────────────────
# 1. POST /tests/sessions/start — Begin a new test
# ──────────────────────────────────────────────

@router.post("/sessions/start")
async def start_test_session(
    payload: TestStartRequest,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Start a new test session.
    Supports single subject (subject_id) or multi-subject (subject_ids + subject_order).
    """
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    mode = payload.mode
    subject_id = payload.subject_id
    subject_ids = payload.subject_ids
    subject_order = payload.subject_order
    question_count = payload.question_count
    difficulty = payload.difficulty
    time_limit = payload.time_limit
    shuffle = payload.shuffle
    seed = payload.seed

    # Multi-subject mode
    if subject_ids:
        subject_ids = list(dict.fromkeys(subject_ids))  # deduplicate, preserve order
        if not subject_order:
            subject_order = list(subject_ids)

        selected = await _select_questions_multi(
            db=db,
            subject_ids=subject_ids,
            question_count=question_count,
            difficulty=difficulty,
            shuffle=shuffle,
            seed=seed,
        )

        if not selected:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No questions available for the selected subjects.",
            )

        # Use first subject as primary subject_id
        primary_subject = subject_ids[0]

        session = TestSession(
            user_id=user_id,
            subject_id=primary_subject,
            subject_ids=subject_ids,
            subject_order=subject_order,
            mode=mode,
            status="in_progress",
            total_questions=len(selected),
            title=f"{mode.replace('_', ' ').title()} Test",
            config={"time_limit": time_limit, "shuffle": shuffle, "seed": seed},
            started_at=datetime.utcnow(),
        )
        db.add(session)
        await db.flush()

        for q, _ in selected:
            db.add(TestAnswer(
                test_session_id=str(session.id),
                question_id=str(q.id),
                user_answer=None,
                is_correct=False,
                is_blank=True,
                score=0.0,
            ))

        await db.commit()
        await db.refresh(session)
        return _session_to_dict(session)

    # Single-subject mode (legacy)
    resolved_subject_id = subject_id
    if not resolved_subject_id:
        sub_result = await db.execute(
            select(Subject).where(Subject.is_active == True).limit(1)
        )
        first_subject = sub_result.scalar_one_or_none()
        if first_subject:
            resolved_subject_id = str(first_subject.id)
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active subject found. Please provide subject_id or ensure subjects exist.",
            )

    questions = await _select_questions(
        db=db,
        mode=mode,
        subject_id=resolved_subject_id,
        question_count=question_count,
        difficulty=difficulty,
        shuffle=shuffle,
        seed=seed,
    )

    if not questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No questions available matching the criteria.",
        )

    session = TestSession(
        user_id=user_id,
        subject_id=resolved_subject_id,
        subject_ids=[resolved_subject_id],
        subject_order=[resolved_subject_id],
        mode=mode,
        status="in_progress",
        total_questions=len(questions),
        title=f"{mode.replace('_', ' ').title()} Test",
        config={"time_limit": time_limit, "shuffle": shuffle, "seed": seed},
        started_at=datetime.utcnow(),
    )
    db.add(session)
    await db.flush()

    for q in questions:
        db.add(TestAnswer(
            test_session_id=str(session.id),
            question_id=str(q.id),
            user_answer=None,
            is_correct=False,
            is_blank=True,
            score=0.0,
        ))

    await db.commit()
    await db.refresh(session)

    return _session_to_dict(session)


# ──────────────────────────────────────────────
# 2. GET /tests/sessions/current — In-progress session
# ──────────────────────────────────────────────

@router.get("/sessions/current")
async def get_current_session(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Get the current in-progress test session (if any)."""
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)
    result = await db.execute(
        select(TestSession)
        .where(
            TestSession.user_id == user_id,
            TestSession.status == "in_progress",
        )
        .order_by(TestSession.started_at.desc())
        .limit(1)
    )
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No in-progress test session found.",
        )

    return _session_to_dict(session)


# ──────────────────────────────────────────────
# 3. GET /tests/sessions/history — Paginated history
# ──────────────────────────────────────────────

@router.get("/sessions/history")
async def get_test_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Get paginated test history (completed sessions only)."""
    user_id = str(current_user.id)

    count_result = await db.execute(
        select(func.count(TestSession.id)).where(
            TestSession.user_id == user_id,
            TestSession.status == "completed",
        )
    )
    total = count_result.scalar() or 0

    offset = (page - 1) * page_size
    result = await db.execute(
        select(TestSession)
        .where(
            TestSession.user_id == user_id,
            TestSession.status == "completed",
        )
        .order_by(TestSession.submitted_at.desc())
        .offset(offset)
        .limit(page_size)
    )
    sessions = result.scalars().all()

    return {
        "data": [_session_to_dict(s) for s in sessions],
        "total": total,
    }


# ──────────────────────────────────────────────
# 4. POST /tests/sessions/{session_id}/answer — Submit one answer
# ──────────────────────────────────────────────

@router.post("/sessions/{session_id}/answer")
async def submit_answer(
    session_id: str,
    body: dict,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Submit an answer for a single question in an in-progress session."""
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    question_id = body.get("question_id")
    user_answer = body.get("answer")
    if not question_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="question_id is required.",
        )

    session_result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == user_id,
            TestSession.status == "in_progress",
        )
    )
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found or already submitted.",
        )

    answer_result = await db.execute(
        select(TestAnswer).where(
            TestAnswer.test_session_id == session_id,
            TestAnswer.question_id == question_id,
        )
    )
    answer = answer_result.scalar_one_or_none()
    if not answer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Answer record not found for this question.",
        )

    q_result = await db.execute(
        select(Question).where(Question.id == question_id)
    )
    question = q_result.scalar_one_or_none()

    answer.user_answer = user_answer
    answer.is_blank = user_answer is None or str(user_answer).strip() == ""
    answer.updated_at = datetime.utcnow()

    if question and not answer.is_blank:
        correct = _is_answer_correct(str(user_answer), question.answer)
        answer.is_correct = correct
        answer.is_blank = False
        if correct:
            question.correct_count = (question.correct_count or 0) + 1
        else:
            question.wrong_count = (question.wrong_count or 0) + 1
    else:
        answer.is_correct = False

    await db.commit()
    await db.refresh(answer)

    return _answer_to_dict(answer)


# ──────────────────────────────────────────────
# 5. GET /tests/sessions/{session_id}/result — Get test result
# ──────────────────────────────────────────────

@router.get("/sessions/{session_id}/result")
async def get_test_result(
    session_id: str,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Get the result of a submitted test session."""
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    session_result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == user_id,
        )
    )
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found.",
        )

    answers_result = await db.execute(
        select(TestAnswer).where(TestAnswer.test_session_id == session_id)
    )
    answers = list(answers_result.scalars().all())

    weak_points_map: dict[str, dict] = {}
    for ans in answers:
        if not ans.is_correct and ans.question_id:
            q_result = await db.execute(
                select(Question).where(Question.id == ans.question_id)
            )
            q = q_result.scalar_one_or_none()
            if q and q.knowledge_point_id:
                kp_id = str(q.knowledge_point_id)
                if kp_id not in weak_points_map:
                    weak_points_map[kp_id] = {"knowledge_point_id": kp_id, "wrong_count": 0}
                weak_points_map[kp_id]["wrong_count"] += 1

    weak_points = sorted(weak_points_map.values(), key=lambda x: x["wrong_count"], reverse=True)

    type_map: dict[str, dict] = {}
    for ans in answers:
        if ans.question_id:
            q_result = await db.execute(
                select(Question).where(Question.id == ans.question_id)
            )
            q = q_result.scalar_one_or_none()
            if q:
                qt = q.type
                if qt not in type_map:
                    type_map[qt] = {"type": qt, "total": 0, "correct": 0}
                type_map[qt]["total"] += 1
                if ans.is_correct:
                    type_map[qt]["correct"] += 1

    type_breakdown = [
        {
            "type": qt,
            "total": v["total"],
            "correct": v["correct"],
            "accuracy": round(v["correct"] / v["total"] * 100, 1) if v["total"] > 0 else 0.0,
        }
        for qt, v in type_map.items()
    ]

    question_ids = list({a.question_id for a in answers if a.question_id})
    questions: list[Question] = []
    kp_names: dict[str, str] = {}
    if question_ids:
        q_result = await db.execute(
            select(Question).where(Question.id.in_(question_ids))
        )
        questions = list(q_result.scalars().all())
        kp_ids = list({str(q.knowledge_point_id) for q in questions if q.knowledge_point_id})
        if kp_ids:
            kp_result = await db.execute(
                select(KnowledgePoint).where(KnowledgePoint.id.in_(kp_ids))
            )
            kp_names = {str(kp.id): kp.name for kp in kp_result.scalars().all()}

    for wp in weak_points:
        wp["kp_name"] = kp_names.get(wp["knowledge_point_id"], "未命名知识点")

    # Load subject info for multi-subject sessions
    all_subject_ids = (session.subject_ids or []) + [session.subject_id]
    subject_info = await _load_subject_info(db, list(dict.fromkeys(all_subject_ids)))

    return {
        "session": _session_to_dict(session),
        "answers": [_answer_to_dict(a) for a in answers],
        "questions": [_question_to_dict(q) for q in questions],
        "weak_points": weak_points,
        "type_breakdown": type_breakdown,
        "knowledge_points": kp_names,
        "subjects": subject_info,
    }


# ──────────────────────────────────────────────
# 6. GET /tests/sessions/{session_id} — Session detail (with questions)
# ──────────────────────────────────────────────

@router.get("/sessions/{session_id:uuid}")
async def get_test_session_detail(
    session_id: UUID,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Get session detail including its questions and answers."""
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    session_result = await db.execute(
        select(TestSession).where(
            TestSession.id == str(session_id),
            TestSession.user_id == user_id,
        )
    )
    session = session_result.scalar_one_or_none()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found.",
        )

    answers_result = await db.execute(
        select(TestAnswer).where(TestAnswer.test_session_id == str(session_id))
    )
    answers = list(answers_result.scalars().all())

    question_ids = list({a.question_id for a in answers})
    if question_ids:
        questions_result = await db.execute(
            select(Question).where(Question.id.in_(question_ids))
        )
        questions = list(questions_result.scalars().all())
    else:
        questions = []

    # Load subject info for multi-subject sessions
    all_subject_ids = (session.subject_ids or []) + [session.subject_id]
    subject_info = await _load_subject_info(db, list(dict.fromkeys(all_subject_ids)))

    return {
        "session": _session_to_dict(session),
        "questions": [_question_to_dict(q) for q in questions],
        "answers": [_answer_to_dict(a) for a in answers],
        "subjects": subject_info,
    }


# ──────────────────────────────────────────────
# 7. POST /tests/sessions/{session_id}/submit — Submit the session
# ──────────────────────────────────────────────

@router.post("/sessions/{session_id}/submit")
async def submit_test_session(
    session_id: str,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Submit a test session and compute results."""
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == user_id,
        )
    )
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found.",
        )

    if session.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Test session already submitted.",
        )

    answers_result = await db.execute(
        select(TestAnswer).where(TestAnswer.test_session_id == session_id)
    )
    answers = list(answers_result.scalars().all())

    correct_count = sum(1 for a in answers if a.is_correct)
    wrong_count = sum(1 for a in answers if not a.is_correct and not a.is_blank)
    blank_count = sum(1 for a in answers if a.is_blank)

    total = len(answers)
    score = round(correct_count / total * 100, 1) if total > 0 else 0.0

    if session.started_at:
        duration = int((datetime.utcnow() - session.started_at).total_seconds())
    else:
        duration = None

    session.status = "completed"
    session.submitted_at = datetime.utcnow()
    session.correct_count = correct_count
    session.wrong_count = wrong_count
    session.blank_count = blank_count
    session.score = score
    session.duration = duration

    # Auto-add wrong answers to error book
    try:
        from app.models.error_question import ErrorQuestion
        for answer in answers:
            if answer.is_correct or answer.is_blank:
                continue
            existing = await db.execute(
                select(ErrorQuestion).where(
                    ErrorQuestion.user_id == user_id,
                    ErrorQuestion.question_id == answer.question_id,
                )
            )
            if existing.scalar_one_or_none():
                continue
            q_result = await db.execute(
                select(Question).where(Question.id == answer.question_id)
            )
            question = q_result.scalar_one_or_none()
            if not question:
                continue
            error_q = ErrorQuestion(
                id=str(uuid.uuid4()),
                user_id=user_id,
                question_id=answer.question_id,
                test_session_id=str(session.id),
                user_answer=answer.user_answer,
                wrong_answer=question.answer,
            )
            db.add(error_q)
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"[error-book] write failed: {e!r}", flush=True)

    await db.commit()
    await db.refresh(session)

    return _session_to_dict(session)


# ──────────────────────────────────────────────
# Legacy endpoints
# ──────────────────────────────────────────────

@router.get("/sessions", response_model=dict)
async def list_test_sessions(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """List current user's test sessions (legacy)."""
    result = await db.execute(
        select(TestSession)
        .where(TestSession.user_id == str(current_user.id))
        .order_by(TestSession.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    sessions = result.scalars().all()
    return {"data": [_session_to_dict(s) for s in sessions]}


@router.post("/sessions")
async def create_test_session_legacy(
    body: dict,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new test session (legacy, use /sessions/start instead)."""
    mode = body.get("mode", "PRACTICE")
    subject_ids = body.get("subject_ids", [])
    question_count = body.get("question_count", 20)
    time_limit = body.get("time_limit")

    subject_id = subject_ids[0] if subject_ids else None
    if not subject_id:
        sub_result = await db.execute(
            select(Subject).where(Subject.is_active == True).limit(1)
        )
        first = sub_result.scalar_one_or_none()
        subject_id = str(first.id) if first else None

    questions = await _select_questions(
        db=db,
        mode=mode,
        subject_id=subject_id,
        question_count=question_count,
        difficulty=None,
        shuffle=True,
        seed=None,
    )

    session = TestSession(
        user_id=str(current_user.id),
        subject_id=subject_id or "",
        subject_ids=[subject_id] if subject_id else [],
        subject_order=[subject_id] if subject_id else [],
        mode=mode,
        status="in_progress",
        total_questions=len(questions),
        title=f"{mode.replace('_', ' ').title()} Test",
        config={"time_limit": time_limit},
        started_at=datetime.utcnow(),
    )
    db.add(session)
    await db.flush()

    for q in questions:
        db.add(TestAnswer(
            test_session_id=str(session.id),
            question_id=str(q.id),
            user_answer=None,
            is_correct=False,
            is_blank=True,
            score=0.0,
        ))

    await db.commit()
    await db.refresh(session)
    return _session_to_dict(session)


# ──────────────────────────────────────────────
# History analytics
# ──────────────────────────────────────────────

@router.get("/sessions/stats")
async def get_test_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Aggregated test statistics for the current user."""
    user_id = str(current_user.id)

    total = (await db.execute(
        select(func.count(TestSession.id)).where(TestSession.user_id == user_id)
    )).scalar() or 0
    completed = (await db.execute(
        select(func.count(TestSession.id)).where(
            TestSession.user_id == user_id, TestSession.status == "completed"
        )
    )).scalar() or 0
    total_q = (await db.execute(
        select(func.coalesce(func.sum(TestSession.total_questions), 0)).where(
            TestSession.user_id == user_id, TestSession.status == "completed"
        )
    )).scalar() or 0
    correct = (await db.execute(
        select(func.coalesce(func.sum(TestSession.correct_count), 0)).where(
            TestSession.user_id == user_id, TestSession.status == "completed"
        )
    )).scalar() or 0
    avg_score = (await db.execute(
        select(func.coalesce(func.avg(TestSession.score), 0)).where(
            TestSession.user_id == user_id, TestSession.status == "completed"
        )
    )).scalar() or 0
    total_time = (await db.execute(
        select(func.coalesce(func.sum(TestSession.duration), 0)).where(
            TestSession.user_id == user_id, TestSession.status == "completed"
        )
    )).scalar() or 0

    correct_rate = round(correct / total_q * 100, 1) if total_q else 0.0

    mresult = await db.execute(
        select(TestSession.mode, func.count(TestSession.id))
        .where(TestSession.user_id == user_id)
        .group_by(TestSession.mode)
    )
    mode_distribution = [{"mode": m, "count": c} for m, c in mresult.all()]

    return {
        "data": {
            "total_tests": total,
            "completed_tests": completed,
            "total_questions": total_q,
            "correct_rate": correct_rate,
            "total_time": total_time,
            "average_score": round(float(avg_score), 1),
            "mode_distribution": mode_distribution,
        }
    }


@router.get("/sessions/monthly-stats")
async def get_monthly_stats(
    months: int = Query(default=6, ge=1, le=24),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Per-month test counts and average scores."""
    user_id = str(current_user.id)
    result = await db.execute(
        select(
            func.strftime("%Y-%m", TestSession.created_at),
            func.count(TestSession.id),
            func.coalesce(func.avg(TestSession.score), 0),
        )
        .where(TestSession.user_id == user_id, TestSession.status == "completed")
        .group_by(func.strftime("%Y-%m", TestSession.created_at))
        .order_by(func.strftime("%Y-%m", TestSession.created_at).desc())
        .limit(months)
    )
    rows = result.all()
    monthly = [
        {"month": m, "count": c, "average_score": round(float(s), 1)}
        for m, c, s in rows
    ]
    monthly.reverse()
    return {"data": monthly}


@router.get("/sessions/type-distribution")
async def get_type_distribution(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Correct-rate distribution by question type."""
    user_id = str(current_user.id)
    result = await db.execute(
        select(
            Question.type,
            func.count(TestAnswer.id),
            func.coalesce(func.sum(cast(TestAnswer.is_correct, Integer)), 0),
        )
        .join(TestSession, TestAnswer.test_session_id == TestSession.id)
        .join(Question, TestAnswer.question_id == Question.id)
        .where(TestSession.user_id == user_id)
        .group_by(Question.type)
    )
    dist = []
    for qtype, cnt, correct in result.all():
        rate = round(correct / cnt * 100, 1) if cnt else 0.0
        dist.append({"type": qtype, "count": cnt, "correct_rate": rate})
    return {"data": dist}


@router.delete("/sessions/{session_id}")
async def delete_test_session(
    session_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a single test session owned by the current user."""
    result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == str(current_user.id),
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    await db.delete(session)
    await db.commit()
    return {"success": True, "id": session_id}


@router.post("/sessions/batch-delete")
async def batch_delete_sessions(
    payload: dict = Body(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete multiple test sessions owned by the current user."""
    ids = payload.get("ids", [])
    if not ids:
        return {"success": True, "deleted": 0}
    await db.execute(
        TestSession.__table__.delete().where(
            TestSession.id.in_(ids), TestSession.user_id == str(current_user.id)
        )
    )
    await db.commit()
    return {"success": True, "deleted": len(ids)}


@router.get("/sessions/export")
async def export_test_sessions(
    format: str = Query(default="csv"),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Export the current user's test sessions as CSV."""
    import csv
    import io

    user_id = str(current_user.id)
    result = await db.execute(
        select(TestSession)
        .where(TestSession.user_id == user_id)
        .order_by(TestSession.created_at.desc())
    )
    sessions = result.scalars().all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "id", "mode", "subject_id", "status", "score",
        "correct_count", "total_questions", "created_at",
    ])
    for s in sessions:
        writer.writerow([
            str(s.id), s.mode, s.subject_id, s.status,
            s.score, s.correct_count, s.total_questions,
            s.created_at.isoformat() if s.created_at else "",
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=test_history.csv"},
    )
