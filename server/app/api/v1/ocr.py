""""""OCR API for kaoyan test platform - photo upload and recognition."""""""""from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Form
from fastapi.responses import JSONResponse
from typing import Optional, List
import base64
import io

from app.services.ocr_service import OcrService, QuestionMatchService, OcrResult
from app.api.deps import get_current_user, get_db
from app.models.user import User
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix=""""/ocr", tags=["OCR"])

# 鍒濆鍖栨湇鍔?ocr_service = OcrService()
match_service = QuestionMatchService()

@router.post("/recognize", response_model=dict)
async def recognize_image(
    file: UploadFile = File(...),
    language: str = Form(default="chi_sim+eng"),
    current_user: User = Depends(get_current_user),
):
    """""""璇嗗埆鍥剧墖涓殑鏂囧瓧
    
    - **file**: 鍥剧墖鏂囦欢锛堟敮鎸?jpg, png, bmp锛?    - **language**: 璇嗗埆璇锛堥粯璁畝浣撲腑鏂?鑻辨枃锛?    
    杩斿洖璇嗗埆缁撴灉鍜岃鏋愬嚭鐨勯鐩?""""""""""# 楠岃瘉鏂囦欢绫诲瀷
    allowed_types = [""""image/jpeg", "image/png", "image/bmp", "image/webp"]
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail=f"涓嶆敮鎸佺殑鏂囦欢绫诲瀷: {file.content_type}锛屼粎鏀寔 jpg, png, bmp"""")
    
    # 璇诲彇鍥剧墖鏁版嵁
    image_data = await file.read()
    
    # 妫鏌枃浠跺灏忥紙闄愬埗 10MB锛?    if len(image_data) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail=""""鍥剧墖鏂囦欢杩囧锛岃鍘嬬缉鍚庡啀涓婁紶锛堟渶澶?10MB锛?
        )
    
    # 杞负 base64
    base64_data = base64.b64encode(image_data).decode("utf-8")
    
    try:
        # 璋冪敤 OCR 鏈嶅姟
        result = await ocr_service.recognize(base64_data, language)
        
        return {
            "success": True,
            "data": {
                "text": result.text,
                "confidence": result.confidence,
                "questions": result.parsed_questions,
                "word_count": len(result.text),
            }
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"OCR 璇嗗埆澶辫触: {str(e)}"""")

@router.post(""""/recognize-base64", response_model=dict)
async def recognize_base64(
    image_data: str = Form(..., description="Base64 缂栫爜鐨勫浘鐗囨暟鎹?),
    language: str = Form(default="chi_sim+eng"),
    current_user: User = Depends(get_current_user),
):
    """""""璇嗗埆 base64 缂栫爜鐨勫浘鐗?    
    - **image_data**: base64 缂栫爜鐨勫浘鐗囨暟鎹紙涓嶅惈 data:image/xxx;base64, 鍓嶇紑锛?""""""""""try:
        result = await ocr_service.recognize(image_data, language)
        
        return {""""success": True,
            "data": {
                "text": result.text,
                "confidence": result.confidence,
                "questions": result.parsed_questions,
            }
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"OCR 璇嗗埆澶辫触: {str(e)}"""")

@router.post(""""/match", response_model=dict)
async def match_questions(
    stem: str = Form(..., description="棰樼洰棰樺共"),
    options: Optional[str] = Form(default=None, description="閫夐 JSON 鏁扮粍"),
    top_k: int = Form(default=5, ge=1, le=20, description="杩斿洖鍓?k 涓尮閰嶇粨鏋?),
    current_user: User = Depends(get_current_user),
):
    """""""鍦搴撲腑鏌壘鐩镐技棰樼洰
    
    鏍规嵁 OCR 璇嗗埆鐨勯鐩唴瀹癸紝鍦搴撲腑鏌壘鐩镐技鐨勫凡鏈夐鐩?""""""""""# 瑙瀽閫夐
    import json
    options_list = None
    if options:
        try:
            options_list = json.loads(options)
        except json.JSONDecodeError:
            raise HTTPException(
                status_code=400,
                detail=""""options 鍙傛暟蹇呴鏄湁鏁堢殑 JSON 鏁扮粍"""")
    
    try:
        # 鏌壘鐩镐技棰樼洰
        similar_questions = await match_service.find_similar(stem, options_list, top_k)
        
        return {""""success": True,
            "data": {
                "query": stem,
                "matches": similar_questions,
                "count": len(similar_questions),
            }
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"棰樼洰鍖归厤澶辫触: {str(e)}"""")

@router.post(""""/capture-and-match", response_model=dict)
async def capture_and_match(
    file: UploadFile = File(...),
    language: str = Form(default="chi_sim+eng"),
    current_user: User = Depends(get_current_user),
):
    """""""鎷嶇収璇嗗埆骞跺尮閰嶉鐩紙涓鍚堜竴锛?    
    1. OCR 璇嗗埆鍥剧墖涓殑棰樼洰
    2. 鍦搴撲腑鏌壘鐩镐技棰樼洰
    3. 杩斿洖璇嗗埆缁撴灉鍜屽尮閰嶅埌鐨勯鐩?    
    杩欐槸鎷嶇収鎼滈鐨勬牳蹇冩帴鍙?""""""""""# 楠岃瘉鏂囦欢
    allowed_types = [""""image/jpeg", "image/png", "image/bmp", "image/webp"]
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail=f"涓嶆敮鎸佺殑鏂囦欢绫诲瀷: {file.content_type}"""")
    
    # 璇诲彇骞惰浆鎹?    image_data = await file.read()
    if len(image_data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail=""""鍥剧墖鏂囦欢杩囧锛堟渶澶?10MB锛?)
    
    base64_data = base64.b64encode(image_data).decode("utf-8")
    
    try:
        # 1. OCR 璇嗗埆
        ocr_result = await ocr_service.recognize(base64_data, language)
        
        # 2. 鎻愬彇棰樼洰骞跺尮閰?        matched_questions = []
        for parsed in ocr_result.parsed_questions:
            if parsed.get("raw_text"):
                matches = await match_service.find_similar(
                    parsed["raw_text"],
                    top_k=3
                )
                matched_questions.append({
                    "ocr_question": parsed,
                    "matches": matches,
                })
        
        return {
            "success": True,
            "data": {
                "ocr_result": {
                    "text": ocr_result.text,
                    "confidence": ocr_result.confidence,
                    "questions": ocr_result.parsed_questions,
                },
                "matched_questions": matched_questions,
            }
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"鎷嶇収鎼滈澶辫触: {str(e)}"""")

@router.get(""""/health")
async def ocr_health():
    """OCR 鏈嶅姟鍋悍妫鏌?""""return {"""status": "healthy",
        "mode": ocr_service.mode,
        "paddle_url": ocr_service.paddle_url,
    }
