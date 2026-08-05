"""OCR API endpoints."""
from fastapi import APIRouter, Depends, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User

router = APIRouter(prefix="/ocr", tags=["OCR"])


@router.post("/recognize")
async def recognize_text(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Recognize text from image (placeholder)."""
    return {
        "message": "OCR not implemented yet",
        "filename": file.filename,
        "text": ""
    }


@router.post("/capture-search")
async def capture_search(
    image_data: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Capture and search (placeholder)."""
    return {
        "message": "Capture search not implemented yet",
        "results": []
    }
