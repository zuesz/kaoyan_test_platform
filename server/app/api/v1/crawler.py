"""Crawler management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User

router = APIRouter(prefix="/crawler", tags=["Crawler"])


@router.post("/scrape")
async def scrape_questions(
    url: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Scrape questions from URL (placeholder)."""
    return {"message": "Crawler not implemented yet", "url": url}


@router.get("/tasks")
async def list_crawler_tasks(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List crawler tasks (placeholder)."""
    return {"tasks": []}


@router.post("/tasks/{task_id}/cancel")
async def cancel_crawler_task(
    task_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Cancel a crawler task (placeholder)."""
    return {"message": "Task cancelled", "task_id": task_id}
