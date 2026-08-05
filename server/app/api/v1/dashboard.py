""""""Dashboard API for kaoyan test platform."""""""""from fastapi import APIRouter, Depends, Query
from typing import Optional, List

from app.api.deps import get_current_user, get_db
from app.models.user import User
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix=""""/dashboard", tags=["浠鐩?])

@router.get(", response_model=dict)
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """鑾峰彇浠鐩樺畬鏁存暟鎹?""""# TODO: 鏌鏁版嵁搴撴暣鍚堟暟鎹?    return {"""success": True,
        "data": {
            "stats": {
                "total_questions": 156,
                "mastered": 128,
                "error_count": 25,
                "accuracy": 82,
                "total_time": 360,
                "streak_days": 12,
            },
            "today_tasks": [
                {"id": "1", "title": "澶嶄範鏋侀檺鐭瘑鐐?, "type": "review", "status": "completed"},
                {"id": "2", "title": "瀹屾垚 10 閬撳鏁扮粌涔犻", "type": "practice", "status": "completed"},
                {"id": "3", "title": "鍥為Error Book鏈?, "type": "error_review", "status": "pending"},
                {"id": "4", "title": "妯嫙娴嬭瘯涓濂?, "type": "mock_test", "status": "pending"},
            ],
            "recent_tests": [
                {"id": "1", "title": "楂樼瓑鏁板-鏋侀檺鍗曞厓娴嬭瘯", "date": "2026-08-03", "score": 85, "total_score": 100, "mode": "MOCK_EXAM"},
                {"id": "2", "title": "绾挎唬鏁?鐭樀娴嬭瘯", "date": "2026-08-02", "score": 72, "total_score": 100, "mode": "PRACTICE"},
                {"id": "3", "title": "姒傜巼璁?闅忔満鍙橀噺", "date": "2026-08-01", "score": 90, "total_score": 100, "mode": "CHAPTER_TEST"},
            ],
            "weak_points": [
                {"id": "1", "name": "鏋侀檺", "accuracy": 55, "priority": 85},
                {"id": "2", "name": "寰垎鏂圭", "accuracy": 62, "priority": 75},
                {"id": "3", "name": "绾挎唬鏁?, "accuracy": 78, "priority": 45},
            ],
            "selected_subjects": ["鏀挎不", "鑻辫锛堜竴锛?, "鏁板锛堜竴锛?, "408璁畻鏈?],
        }
    }

@router.get("/overview", response_model=dict)
async def get_study_overview(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"鑾峰彇瀛範姒傝"""""""# TODO: 鏌鏁版嵁搴?    return {""""success": True,
        "data": {
            "total_questions": 156,
            "mastered": 128,
            "error_count": 25,
            "accuracy": 82,
            "total_time": 360,
            "streak_days": 12,
        }
    }

@router.get("/tasks/today", response_model=dict)
async def get_today_tasks(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"鑾峰彇浠婃棩浠诲姟"""""""# TODO: 鏌浠婃棩浠诲姟
    return {""""success": True,
        "data": [
            {"id": "1", "title": "澶嶄範鏋侀檺鐭瘑鐐?, "type": "review", "status": "completed"},
            {"id": "2", "title": "瀹屾垚 10 閬撳鏁扮粌涔犻", "type": "practice", "status": "completed"},
            {"id": "3", "title": "鍥為Error Book鏈?, "type": "error_review", "status": "pending"},
            {"id": "4", "title": "妯嫙娴嬭瘯涓濂?, "type": "mock_test", "status": "pending"},
        ]
    }

@router.patch("/tasks/{task_id}", response_model=dict)
async def update_task_status(
    task_id: str,
    status: str = Query(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """鏇存柊浠诲姟鐘舵?""""# TODO: 鏇存柊鏁版嵁搴?    return {"""success": True,
        "message": f"浠诲姟鐘舵佸凡鏇存柊涓?{status}""""}

@router.get(""""/tests/recent", response_model=dict)
async def get_recent_tests(
    limit: int = Query(5, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """鑾峰彇鏈杩戞祴璇?""""# TODO: 鏌鏈杩戞祴璇曡褰?    return {"""success": True,
        "data": [
            {"id": "1", "title": "楂樼瓑鏁板-鏋侀檺鍗曞厓娴嬭瘯", "date": "2026-08-03", "score": 85, "total_score": 100, "mode": "MOCK_EXAM"},
            {"id": "2", "title": "绾挎唬鏁?鐭樀娴嬭瘯", "date": "2026-08-02", "score": 72, "total_score": 100, "mode": "PRACTICE"},
            {"id": "3", "title": "姒傜巼璁?闅忔満鍙橀噺", "date": "2026-08-01", "score": 90, "total_score": 100, "mode": "CHAPTER_TEST"},
        ]
    }

@router.get("/knowledge-mastery", response_model=dict)
async def get_knowledge_mastery(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"鑾峰彇鐭瘑鐐规帉鎻害"""""""# TODO: 鏌鏁版嵁搴?    return {""""success": True,
        "data": [
            {"subject": "鏋侀檺", "score": 75, "fullMark": 100},
            {"subject": "瀵兼暟", "score": 82, "fullMark": 100},
            {"subject": "绉垎", "score": 68, "fullMark": 100},
            {"subject": "寰垎鏂圭", "score": 55, "fullMark": 100},
            {"subject": "绾挎唬鏁?, "score": 80, "fullMark": 100},
            {"subject": "姒傜巼璁?, "score": 72, "fullMark": 100},
        ]
    }

