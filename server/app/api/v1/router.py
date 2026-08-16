from fastapi import APIRouter
from app.api.v1 import (auth, user, subjects, questions, tests, study_plans,
                           ocr, crawler, error_questions, dashboard, admin, upload,
                           knowledge_points, question_import)

router = APIRouter()

# 注册各模块路由
router.include_router(auth.router)
router.include_router(user.router)
router.include_router(dashboard.router)
router.include_router(subjects.router)
router.include_router(questions.router)
router.include_router(tests.router)
router.include_router(study_plans.router)
router.include_router(ocr.router)
router.include_router(crawler.router)
router.include_router(error_questions.router)
router.include_router(admin.router)
router.include_router(upload.router)
router.include_router(knowledge_points.router)
router.include_router(question_import.router)
