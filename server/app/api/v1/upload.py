"""Upload & user solutions API endpoints."""
import io
import os
import time
import uuid
import shutil
from pathlib import Path
from PIL import Image
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Body
from fastapi.staticfiles import StaticFiles
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
from typing import Optional, List

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.solution import UserSolution
from app.schemas.solution import (
    UserSolutionCreate, UserSolutionUpdate, UserSolutionResponse
)

router = APIRouter(prefix="/solutions", tags=["Solutions"])

# ── Upload directory ─────────────────────────────────────────────────────────
# upload.py lives at server/app/api/v1/upload.py -> need 4 parents to reach server/
UPLOAD_DIR = Path(__file__).parent.parent.parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# Expose /uploads via StaticFiles (mounted in main.py)
# Here we just register the upload endpoint


# ── Upload security ──────────────────────────────────────────────────────────
# Magic-byte → canonical extension. We trust the *bytes*, not the client-declared
# Content-Type or filename extension (both are trivially spoofable).
_MAGIC_SIGNATURES = {
    b"\xff\xd8\xff": "jpg",                       # JPEG
    b"\x89PNG\r\n\x1a\n": "png",                  # PNG
    b"GIF87a": "gif",                             # GIF (6-byte prefixes)
    b"GIF89a": "gif",
    b"RIFF": "webp",                              # WEBP (verified below)
}
_WEBP_FORM = b"WEBP"


def _detect_image_ext(contents: bytes) -> Optional[str]:
    """Return the canonical extension for a real image, or None if not an image."""
    for sig, ext in _MAGIC_SIGNATURES.items():
        if contents[: len(sig)] == sig:
            if ext == "webp":
                # WEBP: RIFF<4 bytes>WEBP
                if len(contents) >= 12 and contents[8:12] == _WEBP_FORM:
                    return "webp"
                return None
            return ext
    return None


# ── Image compression config ───────────────────────────────────────────────────
_MAX_IMAGE_WIDTH = 1920       # 最大宽度（px）
_MAX_IMAGE_HEIGHT = 1080      # 最大高度（px）
_JPEG_QUALITY = 85            # JPEG 压缩质量（1-100）
_PNG_OPTIMIZE = True          # PNG 优化压缩


def _compress_image(contents: bytes, ext: str) -> tuple[bytes, str]:
    """压缩图片，返回 (压缩后字节, 最终扩展名).

    策略：
      1. GIF 不压缩（避免动图损坏）
      2. 超过 _MAX_IMAGE_WIDTH x _MAX_IMAGE_HEIGHT 的图片按比例缩小
      3. 有透明通道(RGBA/LA/P)的保留 PNG
      4. 无透明通道的统一转 JPEG 节省空间
      5. 如果压缩后反而更大，返回原始数据

    Returns:
        (compressed_bytes, final_ext)
    """
    # GIF 不压缩
    if ext == "gif":
        return contents, ext

    try:
        img = Image.open(io.BytesIO(contents))
    except Exception:
        # 无法识别的图片格式，直接返回原始数据
        return contents, ext

    # 按比例缩放到最大尺寸
    ratio_w = _MAX_IMAGE_WIDTH / img.width if img.width > _MAX_IMAGE_WIDTH else 1
    ratio_h = _MAX_IMAGE_HEIGHT / img.height if img.height > _MAX_IMAGE_HEIGHT else 1
    ratio = min(ratio_w, ratio_h, 1.0)  # 不放大，只缩小
    if ratio < 1.0:
        new_size = (int(img.width * ratio), int(img.height * ratio))
        img = img.resize(new_size, Image.Resampling.LANCZOS)

    output = io.BytesIO()
    if img.mode in ("RGBA", "LA", "P"):
        # 有透明通道，保留 PNG
        img.save(output, format="PNG", optimize=_PNG_OPTIMIZE)
        final_ext = "png"
    else:
        # 无透明通道，转 JPEG
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.save(output, format="JPEG", quality=_JPEG_QUALITY, optimize=True)
        final_ext = "jpg"

    compressed = output.getvalue()

    # 压缩后反而更大用原始数据
    if len(compressed) >= len(contents):
        return contents, ext

    return compressed, final_ext


# Per-user sliding-window rate limit (in-memory; sufficient for single-instance dev).
_UPLOAD_LIMIT = 20          # max uploads
_UPLOAD_WINDOW = 600        # within 10 minutes
_user_upload_times: dict[str, list[float]] = {}


def _check_upload_rate_limit(user_id: str) -> None:
    now = time.time()
    times = _user_upload_times.setdefault(user_id, [])
    # prune entries outside the window
    times[:] = [t for t in times if now - t < _UPLOAD_WINDOW]
    if len(times) >= _UPLOAD_LIMIT:
        raise HTTPException(
            status_code=429,
            detail="上传过于频繁，请 10 分钟后再试（每用户上限 20 次/10 分钟）",
        )
    times.append(now)


@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
):
    """Upload a single image. Returns the public URL.

    Security: validates the real file signature (magic bytes), derives the
    extension from the detected type (never the client name), and enforces a
    per-user rate limit. Max size: 5MB.
    """
    _check_upload_rate_limit(str(current_user.id))

    contents = await file.read()
    original_size = len(contents)
    if original_size > 5 * 1024 * 1024:
        raise HTTPException(400, "文件过大（上限 5MB）")

    ext = _detect_image_ext(contents)
    if ext is None:
        raise HTTPException(
            400,
            "不支持的文件类型，仅允许 JPEG / PNG / GIF / WEBP 真实图片",
        )

    # 压缩图片
    compressed, final_ext = _compress_image(contents, ext)
    contents = compressed
    ext = final_ext

    fname = f"{uuid.uuid4().hex}.{ext}"
    fpath = UPLOAD_DIR / fname
    with open(fpath, "wb") as f:
        f.write(contents)

    return {
        "url": f"/uploads/{fname}",
        "filename": fname,
        "size": len(contents),
        "original_size": original_size,
        "compressed": original_size > len(contents),
    }


# ── User Solutions CRUD ───────────────────────────────────────────────────────


@router.post("", response_model=UserSolutionResponse)
async def create_solution(
    body: UserSolutionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Submit or update the user's solution for a question."""
    sid = str(uuid.uuid4())
    sol = UserSolution(
        id=sid,
        user_id=current_user.id,
        question_id=body.question_id,
        content=body.content,
        images=body.images,
        is_correct=body.is_correct,
    )
    db.add(sol)
    await db.commit()
    await db.refresh(sol)
    return sol


@router.get("/question/{question_id}", response_model=List[UserSolutionResponse])
async def list_solutions_by_question(
    question_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """List the current user's solutions for a specific question."""
    result = await db.execute(
        select(UserSolution)
        .where(UserSolution.user_id == current_user.id)
        .where(UserSolution.question_id == question_id)
        .order_by(UserSolution.created_at.desc())
    )
    sols = result.scalars().all()
    return sols


@router.get("/me", response_model=List[UserSolutionResponse])
async def list_my_solutions(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """List all solutions submitted by the current user."""
    result = await db.execute(
        select(UserSolution)
        .where(UserSolution.user_id == current_user.id)
        .order_by(UserSolution.created_at.desc())
        .offset(skip).limit(limit)
    )
    sols = result.scalars().all()
    
    # Total count
    total = await db.scalar(
        select(func.count(UserSolution.id))
        .where(UserSolution.user_id == current_user.id)
    )
    return sols


@router.put("/{solution_id}", response_model=UserSolutionResponse)
async def update_solution(
    solution_id: str,
    body: UserSolutionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing solution (only own solutions)."""
    result = await db.execute(
        select(UserSolution)
        .where(UserSolution.id == solution_id, UserSolution.user_id == current_user.id)
    )
    sol = result.scalar_one_or_none()
    if not sol:
        raise HTTPException(404, "Solution not found")
    
    if body.content is not None:
        sol.content = body.content
    if body.images is not None:
        sol.images = body.images
    if body.is_correct is not None:
        sol.is_correct = body.is_correct
    
    await db.commit()
    await db.refresh(sol)
    return sol


@router.delete("/{solution_id}")
async def delete_solution(
    solution_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a solution (only own)."""
    result = await db.execute(
        delete(UserSolution)
        .where(UserSolution.id == solution_id, UserSolution.user_id == current_user.id)
    )
    if result.rowcount == 0:
        raise HTTPException(404, "Solution not found")
    await db.commit()
    return {"ok": True}
