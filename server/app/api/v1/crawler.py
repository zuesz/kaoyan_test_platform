"""Crawler management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
import asyncio

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.services.crawler_manager import CrawlerManager, CrawlResult
from app.services.question_parser import QuestionParser

router = APIRouter(prefix="/crawler", tags=["Crawler"])

# Shared manager instance
_manager = None
_parser = QuestionParser()


def get_manager() -> CrawlerManager:
    global _manager
    if _manager is None:
        _manager = CrawlerManager()
    return _manager


@router.post("/scrape")
async def scrape_questions(
    source: str | None = None,
    background_tasks: BackgroundTasks = None,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Run crawler (all or specific source) and parse results into questions.

    Returns parsed questions without saving to DB (DB save is a separate step).
    """
    manager = get_manager()

    try:
        if source:
            # Run single source
            results = await manager.run_crawler(source)
            results = results or []
        else:
            # Run all enabled crawlers
            await manager.run_all()
            results = manager.get_results()

        parsed = []
        for r in results:
            if isinstance(r, CrawlResult):
                qs = _parser.parse(r.content, r.metadata)
                for q in qs:
                    parsed.append({
                        "source": r.source,
                        "url": r.url,
                        "title": r.title,
                        "parsed_stem": q.stem,
                        "parsed_options": q.options,
                        "parsed_answer": q.correct_answer,
                        "parsed_analysis": q.analysis,
                        "difficulty": q.difficulty.value if q.difficulty else "medium",
                        "year": q.year,
                        "valid": _parser.validate(q)[0],
                    })

        return {
            "source": source or "all",
            "raw_results": len(results),
            "parsed_questions": parsed,
            "status": manager.get_status(),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scrape failed: {str(e)}")


@router.get("/tasks")
async def list_crawler_tasks(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List all crawler tasks status."""
    manager = get_manager()
    return {"tasks": manager.get_status()}


@router.post("/tasks/{task_id}/cancel")
async def cancel_crawler_task(
    task_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Cancel a crawler task (mark as idle; actual cancellation is best-effort)."""
    manager = get_manager()
    if task_id in manager.status:
        from app.services.crawler_manager import CrawlerStatus
        manager.status[task_id] = CrawlerStatus.IDLE
        return {"message": "Task cancelled", "task_id": task_id}
    raise HTTPException(status_code=404, detail="Task not found")
