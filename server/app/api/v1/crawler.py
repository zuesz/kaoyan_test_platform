""""""Crawler management API for kaoyan test platform."""""""""from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from typing import List, Optional
from datetime import datetime

from app.services.crawler_manager import CrawlerManager, CrawlerStatus
from app.api.deps import get_current_user
from app.models.user import User

router = APIRouter(prefix=""""/crawler", tags=["鐖櫕绠悊"])

@router.get("/status")
async def get_crawler_status(
    current_user: User = Depends(get_current_user),
):
    """""""鑾峰彇鎵鏈夌埇铏姸鎬?    
    杩斿洖姣忎釜鐖櫕鐨勮繍琛岀姸鎬併佸惎鐢姸鎬併佷紭鍏堢骇绛変俊鎭?""""""""""# Check if user is admin?    if current_user.role !=""""admin":
        raise HTTPException(
            status_code=403,
            detail="鍙湁绠悊鍛樺彲浠煡鐪嬬埇铏姸鎬?
        )
    
    manager = CrawlerManager()
    return {
        "success": True,
        "data": manager.get_status()
    }

@router.post("/run")
async def run_crawler(
    source: Optional[str] = None,
    background_tasks: BackgroundTasks = None,
    current_user: User = Depends(get_current_user),
):
    """""""鎵嬪姩杩愯鐖櫕
    
    - **source**: 鎸囧畾鐖櫕鍚嶇锛屼笉鎸囧畾鍒欒繍琛屾墍鏈?""""""""""if current_user.role !=""""admin":
        raise HTTPException(
            status_code=403,
            detail="鍙湁绠悊鍛樺彲浠繍琛岀埇铏?
        )
    
    manager = CrawlerManager()
    
    try:
        if source:
            results = await manager.run_crawler(source)
            return {
                "success": True,
                "message": f"鐖櫕 {source} 杩愯瀹屾垚",
                "data": {
                    "crawled": len(results),
                    "results": [
                        {
                            "url": r.url,
                            "title": r.title,
                            "source": r.source,
                        }
                        for r in results
                    ]
                }
            }
        else:
            await manager.run_all()
            return {
                "success": True,
                "message": "鎵鏈夌埇铏繍琛屽畬鎴?,
                "data": manager.get_status()
            }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"鐖櫕杩愯澶辫触: {str(e)}"""")

@router.post(""""/enable/{source}")
async def enable_crawler(
    source: str,
    current_user: User = Depends(get_current_user),
):
    """"鍚敤鎸囧畾鐖櫕"""""""if current_user.role !=""""admin":
        raise HTTPException(status_code=403, detail="鍙湁绠悊鍛樺彲浠搷浣?)
    
    manager = CrawlerManager()
    manager.enable_crawler(source)
    
    return {
        "success": True,
        "message": f"鐖櫕 {source} 宸插惎鐢?
    }

@router.post("/disable/{source}")
async def disable_crawler(
    source: str,
    current_user: User = Depends(get_current_user),
):
    """"绂佺敤鎸囧畾鐖櫕"""""""if current_user.role !=""""admin":
        raise HTTPException(status_code=403, detail="鍙湁绠悊鍛樺彲浠搷浣?)
    
    manager = CrawlerManager()
    manager.disable_crawler(source)
    
    return {
        "success": True,
        "message": f"鐖櫕 {source} 宸茬鐢?
    }

@router.get("/sources")
async def list_sources(
    current_user: User = Depends(get_current_user),
):
    """""""鑾峰彇鍙敤鏁版嵁婧愬垪琛?    
    杩斿洖鎵鏈夊彲鐢殑鐖櫕鏁版嵁婧愪俊鎭?""""""""""if current_user.role !=""""admin":
        raise HTTPException(status_code=403, detail="鍙湁绠悊鍛樺彲浠煡鐪?)
    
    manager = CrawlerManager()
    sources = []
    
    for name, config in manager.crawlers.items():
        sources.append({
            "name": name,
            "display_name": config.name,
            "base_url": config.base_url,
            "enabled": config.enabled,
            "priority": config.priority,
            "interval_hours": config.interval_hours,
            "status": manager.status.get(name, CrawlerStatus.IDLE).value,
        })
    
    return {
        "success": True,
        "data": sources
    }

@router.post("/trigger-crawl")
async def trigger_crawl(
    source: Optional[str] = None,
    force: bool = False,
    current_user: User = Depends(get_current_user),
):
    """""""瑙彂鐖櫕浠诲姟锛堥氳繃 Celery锛?    
    - **source**: 鎸囧畾鏁版嵁婧?    - **force**: 鏄惁寮哄埗鎵锛堝拷鐣皟搴棿闅旓級""""""""""if current_user.role !=""""admin":
        raise HTTPException(status_code=403, detail="鍙湁绠悊鍛樺彲浠鍙?)
    
    try:
        from app.tasks.crawler_tasks import run_incremental_crawl
        
        if source:
            task = run_incremental_crawl.delay(source)
        else:
            task = run_incremental_crawl.delay()
        
        return {
            "success": True,
            "message": "鐖櫕浠诲姟宸叉彁浜?,
            "data": {
                "task_id": task.id,
                "source": source or "all",
                "force": force,
            }
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"鎻愪氦鐖櫕浠诲姟澶辫触: {str(e)}"
        )

