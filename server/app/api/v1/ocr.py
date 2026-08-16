"""OCR API endpoints."""
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
import base64
import io

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.services.ocr_service import OcrService


class CaptureSearchRequest(BaseModel):
    """Request body for capture-search endpoint."""
    image_data: str
    language: str = "chi_sim+eng"

router = APIRouter(prefix="/ocr", tags=["OCR"])

_service = None


def get_ocr_service() -> OcrService:
    global _service
    if _service is None:
        _service = OcrService()
    return _service


@router.post("/recognize")
async def recognize_text(
    file: UploadFile = File(...),
    language: str = "chi_sim+eng",
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Recognize text from uploaded image file."""
    service = get_ocr_service()

    contents = await file.read()
    b64 = base64.b64encode(contents).decode()

    try:
        result = await service.recognize(b64, language)
        return {
            "filename": file.filename,
            "text": result.text,
            "confidence": result.confidence,
            "bounding_box": result.bounding_box,
            "parsed_questions": result.parsed_questions,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR failed: {str(e)}")


@router.post("/capture-search")
async def capture_search(
    body: CaptureSearchRequest,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Receive base64 image data and search for matching questions."""
    service = get_ocr_service()

    try:
        ocr_result = await service.recognize(body.image_data, body.language)

        # Use QuestionMatchService to find similar questions
        # 传入 db 参数，使 find_similar 能真正查询数据库
        from app.services.ocr_service import QuestionMatchService
        matcher = QuestionMatchService()
        similar = await matcher.find_similar(
            stem=ocr_result.text[:500],  # 截断前 500 字符用于匹配
            options=None,
            top_k=5,
            db=db,  # 传入异步数据库会话
        )

        return {
            "ocr_text": ocr_result.text,
            "confidence": ocr_result.confidence,
            "parsed_questions": ocr_result.parsed_questions,
            "similar_questions": similar,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Capture search failed: {str(e)}")
