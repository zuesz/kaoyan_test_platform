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


# 题型展示顺序（用于按题型排序：单选→多选→判断→填空→简答→写作）
QUESTION_TYPE_ORDER = {
    "single_choice": 0,
    "multiple_choice": 1,
    "true_false": 2,
    "blank": 3,
    "short_answer": 4,
    "essay": 5,
}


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


import json, re
from typing import Any


# ── 统一判题引擎 ──────────────────────────────────────────────────────────────

def _normalize(s: str) -> str:
    """基础规范化：去空格、转小写（全题型通用）"""
    return re.sub(r'\s+', '', str(s).strip().lower())


def _is_answer_correct(user_answer: str, correct_answer: str) -> bool:
    """向后兼容：仅用于单选题/多选题/判断题（answer 为纯文本如 "A" 或 "A,C,D"）。"""
    if not correct_answer:
        return False
    user_parts = sorted([p.strip().upper() for p in str(user_answer).split(",") if p.strip()])
    corr_parts = sorted([p.strip().upper() for p in str(correct_answer).split(",") if p.strip()])
    return user_parts == corr_parts


def grade_blank(user_answer: str, answer_json: str) -> tuple[bool, float]:
    """填空题判分。

    answer_json 格式::
        {
            "answers": ["1", "一", "1.0"],   // 等价答案列表
            "tolerance": null | 0.01,           // 数值容差
            "unit": "元",                        // 单位（不参与比对）
            "case_sensitive": false,
            "points": 4                          // 满分
        }

    Returns: (is_correct, score_earned)
    """
    if not user_answer or not str(user_answer).strip():
        return False, 0.0

    try:
        rubric: dict[str, Any] = json.loads(answer_json) if answer_json else {}
    except Exception:
        rubric = {"answers": [answer_json] if answer_json else []}

    answers: list[str] = rubric.get("answers", [])
    tolerance: float | None = rubric.get("tolerance")
    unit: str | None = rubric.get("unit")
    case_sensitive: bool = rubric.get("case_sensitive", False)
    points: float = rubric.get("points", 4)

    if not answers:
        return False, 0.0

    user = str(user_answer).strip()
    if unit:
        user = user.replace(unit, "").strip()

    for ref in answers:
        ref = ref.strip()
        if not ref:
            continue
        if not case_sensitive:
            user_cmp = user.lower()
            ref_cmp = ref.lower()
        else:
            user_cmp, ref_cmp = user, ref

        # 数值容差
        if tolerance is not None:
            try:
                u = float(user_cmp)
                r = float(ref_cmp)
                if abs(u - r) <= tolerance:
                    return True, points
            except ValueError:
                pass
        else:
            # 精确匹配
            if user_cmp == ref_cmp:
                return True, points

    return False, 0.0


def grade_short_answer(user_answer: str, answer_json: str) -> tuple[bool, float, list[dict]]:
    """简答题/论述题踩点给分。

    answer_json 格式::
        {
            "rubric": [
                {"keyword": "按知识逻辑组织", "points": 3, "description": "学科课程的特点"},
                ...
            ],
            "total_points": 10,
            "case_sensitive": false,
            "partial_credit": true,
        }

    Returns: (is_correct, score_earned, matched_keywords)
    matched_keywords: [{"keyword": str, "points": float, "description": str}]
    """
    if not user_answer or not str(user_answer).strip():
        return False, 0.0, []

    try:
        rubric_data: dict[str, Any] = json.loads(answer_json) if answer_json else {}
    except Exception:
        rubric_data = {"rubric": [], "total_points": 10, "partial_credit": True}

    rubric: list[dict] = rubric_data.get("rubric", [])
    total_points: float = rubric_data.get("total_points", 10)
    case_sensitive: bool = rubric_data.get("case_sensitive", False)
    partial_credit: bool = rubric_data.get("partial_credit", True)

    if not rubric:
        return False, 0.0, []

    user = str(user_answer).strip()
    matched: list[dict] = []
    earned: float = 0.0

    for item in rubric:
        kw = item.get("keyword", "").strip()
        if not kw:
            continue
        if case_sensitive:
            if kw in user:
                matched.append({"keyword": kw, "points": float(item.get("points", 1)), "description": item.get("description", "")})
                earned += float(item.get("points", 1))
        else:
            if kw.lower() in user.lower():
                matched.append({"keyword": kw, "points": float(item.get("points", 1)), "description": item.get("description", "")})
                earned += float(item.get("points", 1))

    if not partial_credit:
        is_correct = len(matched) == len(rubric)
    else:
        is_correct = earned >= total_points * 0.6

    earned = min(earned, total_points)
    return bool(is_correct), round(earned, 1), matched


async def _select_questions_multi(
    db: AsyncSession,
    subject_ids: list[str],
    question_count: int,
    difficulty: Optional[str],
    shuffle: bool,
    seed: Optional[int],
    per_subject_counts: Optional[dict] = None,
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

    # 若前端按科目指定了题量（参考考研题型结构），则按各科指定题量抽取
    if per_subject_counts:
        selected = []
        for sid in subjects_with_q:
            want = int(per_subject_counts.get(sid, 0) or 0)
            if want <= 0:
                continue
            pool = per_subject[sid][:want]
            pool.sort(key=lambda q: QUESTION_TYPE_ORDER.get(q.type, 99))
            selected.extend((q, sid) for q in pool)
        return selected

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

    # 按题型排序（单选→多选→判断→填空→简答→写作）；题型内保持原序
    all_questions.sort(key=lambda q: QUESTION_TYPE_ORDER.get(q.type, 99))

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
    per_subject_question_counts = payload.per_subject_question_counts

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
            per_subject_counts=per_subject_question_counts,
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
        q_type = question.type or ""
        raw_ans = question.answer or ""

        if q_type == "blank":
            # 填空题：等价答案 + 数值容差
            correct, earned = grade_blank(str(user_answer), raw_ans)
            answer.is_correct = correct
            answer.score = earned
            answer.is_blank = False
        elif q_type in ("short_answer", "essay"):
            # 简答/论述：踩点给分
            correct, earned, _ = grade_short_answer(str(user_answer), raw_ans)
            answer.is_correct = correct
            answer.score = earned
            answer.is_blank = False
        else:
            # 单选/多选/判断：纯文本比对（向后兼容）
            correct = _is_answer_correct(str(user_answer), raw_ans)
            answer.is_correct = correct
            answer.score = 0.0
            answer.is_blank = False

        # 更新题目的 correct/wrong_count（仅客观题统计全局正确率）
        if q_type not in ("blank", "short_answer", "essay"):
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
# 6b. GET /tests/sessions/{session_id}/subject-result — 逐科提交的成绩分析
# ──────────────────────────────────────────────

@router.get("/sessions/{session_id}/subject-result")
async def get_subject_result(
    session_id: str,
    subject_id: str = Query(..., description="科目 ID"),
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """返回一次会话中某一科目的判分结果（供逐科提交后的分析报告使用）。

    直接读取已存储的 TestAnswer（is_correct / is_blank 在作答时已由 submit_answer 判分），
    按题型聚合正确率。
    """
    current_user = await resolve_user(authorization, db)
    user_id = str(current_user.id)

    session = (
        await db.execute(
            select(TestSession).where(
                TestSession.id == session_id,
                TestSession.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test session not found.")

    rows = (
        await db.execute(
            select(TestAnswer, Question)
            .join(Question, TestAnswer.question_id == Question.id)
            .where(
                TestAnswer.test_session_id == session_id,
                Question.subject_id == subject_id,
            )
        )
    ).all()

    total = len(rows)
    blank = sum(1 for a, _ in rows if a.is_blank)
    answered = total - blank

    # 混合判分：客观题 is_correct，主观题按 score/total_points >= 0.6 视为正确
    correct = 0
    subjective_score_sum = 0.0
    for a, q in rows:
        if a.is_blank:
            continue
        if q.type in ("blank", "short_answer", "essay"):
            subjective_score_sum += a.score or 0.0
            if (a.score or 0) >= 3.0:  # 主观题 60% 及格线（基于 points=5 默认）
                correct += 1
        else:
            if a.is_correct:
                correct += 1

    wrong = total - correct - blank
    # 综合分 = (客观正确 + 主观得分归一化) / total * 100
    # 主观题满分归一化：假设 total_points=10
    max_subj_points = 10.0
    score = round((correct + subjective_score_sum / max_subj_points) / total * 100, 1) if total > 0 else 0.0

    by_type: dict[str, dict] = {}
    for a, q in rows:
        t = q.type or "unknown"
        d = by_type.setdefault(t, {"type": t, "total": 0, "correct": 0, "wrong": 0, "blank": 0})
        d["total"] += 1
        if a.is_correct:
            d["correct"] += 1
        elif a.is_blank:
            d["blank"] += 1
        else:
            d["wrong"] += 1
    by_type_list = []
    for _t, d in by_type.items():
        acc = round(d["correct"] / d["total"] * 100, 1) if d["total"] > 0 else 0.0
        by_type_list.append({
            "type": d["type"],
            "total": d["total"],
            "correct": d["correct"],
            "wrong": d["wrong"],
            "blank": d["blank"],
            "accuracy": acc,
        })
    by_type_list.sort(key=lambda x: QUESTION_TYPE_ORDER.get(x["type"], 99))

    subj = (await db.execute(select(Subject).where(Subject.id == subject_id))).scalar_one_or_none()

    return {
        "subject_id": subject_id,
        "subject": subj.name if subj else None,
        "total": total,
        "answered": answered,
        "correct": correct,
        "wrong": wrong,
        "blank": blank,
        "score": score,
        "by_type": by_type_list,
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

    # 加载关联 question 以获取题型（用于混合判分）
    q_ids = [a.question_id for a in answers]
    q_map_result = await db.execute(
        select(Question.id, Question.type).where(Question.id.in_(q_ids))
    )
    q_type_map = {row[0]: (row[1] or "") for row in q_map_result.all()}

    correct_count = sum(1 for a in answers if a.is_correct)
    wrong_count = sum(1 for a in answers if not a.is_correct and not a.is_blank)
    blank_count = sum(1 for a in answers if a.is_blank)

    total = len(answers)
    # 混合判分：客观题按 is_correct，主观题（blank/short_answer/essay）按 score
    correct_earned = 0
    subjective_score_sum = 0.0
    for a in answers:
        if a.is_blank:
            continue
        q_type = q_type_map.get(a.question_id, "")
        if q_type in ("blank", "short_answer", "essay"):
            subjective_score_sum += a.score or 0.0
            # 主观题得分率达到 60% 视为该题正确
            if (a.score or 0) >= 3.0:
                correct_earned += 1
        else:
            if a.is_correct:
                correct_earned += 1

    # 综合分 = (客观正确 + 主观得分归一化) / 总题数
    # 主观满分归一化系数：10 分制
    score = round((correct_earned + subjective_score_sum / 10.0) / total * 100, 1) if total > 0 else 0.0
    correct_count = correct_earned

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
