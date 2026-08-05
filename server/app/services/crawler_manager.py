"""""""鑰冪爺娴嬭瘯骞冲彴 - 鐖櫕璋冨害鍣?绠悊澶氫釜鐖櫕鐨勬暟鎹噰闆嗕换鍔?""""""""""import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from dataclasses import dataclass, field
from enum import Enum
import hashlib

logger = logging.getLogger(__name__)

class CrawlerStatus(Enum):""""""鐖櫕鐘舵?""""IDLE =""""idle""""RUNNING =""""running""""PAUSED =""""paused""""ERROR =""""error""""@dataclass
class CrawlerConfig:"""""""鐖櫕閰嶇疆"""""""name: str
    base_url: str
    enabled: bool = True
    interval_hours: int = 24  # 鐖彇闂撮殧
    priority: int = 1  # 浼樺厛绾?1-5
    cookies: Dict[str, str] = field(default_factory=dict)
    headers: Dict[str, str] = field(default_factory=dict)

@dataclass
class CrawlResult:"""""""鐖彇缁撴灉"""""""source: str
    url: str
    title: str
    content: str
    metadata: Dict = field(default_factory=dict)
    error: Optional[str] = None

class CrawlerManager:""""""鐖櫕绠悊鍣?""""def __init__(self):
        self.crawlers: Dict[str, CrawlerConfig] = {}
        self.status: Dict[str, CrawlerStatus] = {}
        self.results: List[CrawlResult] = []
        self._init_crawlers()
    
    def _init_crawlers(self):""""""鍒濆鍖栫埇铏厤缃?""""self.crawlers = {"""kaoyanbang": CrawlerConfig(
                name="鑰冪爺甯?,
                base_url="https://www.kaoyan.cn",
                priority=5,
                interval_hours=12,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36""""}
            ),""""neweast": CrawlerConfig(
                name="鏂颁笢鏂瑰湪绾?,
                base_url="https://kaoyan.koolearn.com",
                priority=4,
                interval_hours=24,
            ),
            "zhonggong": CrawlerConfig(
                name="涓叕鑰冪爺",
                base_url="https://www.kaoyan365.cn",
                priority=3,
                interval_hours=24,
            ),
            "tongjichinese": CrawlerConfig(
                name="缁熻冧笓涓氳鐪熼",
                base_url="https://www.analyticschina.com",
                priority=5,
                interval_hours=6,
            ),
            "zhihu": CrawlerConfig(
                name="鐭箮鑰冪爺璇濋",
                base_url="https://www.zhihu.com/topic/19720046",
                priority=2,
                interval_hours=48,
                enabled=False,  # 闇瑕佺櫥褰?            ),
        }
        
        for name in self.crawlers:
            self.status[name] = CrawlerStatus.IDLE
    
    async def run_all(self):
        """"杩愯鎵鏈夊惎鐢殑鐖櫕"""""""tasks = []
        for name, config in self.crawlers.items():
            if config.enabled:
                tasks.append(self.run_crawler(name))
        
        await asyncio.gather(*tasks, return_exceptions=True)
    
    async def run_crawler(self, name: str) -> List[CrawlResult]:"""""""杩愯鎸囧畾鐖櫕"""""""if name not in self.crawlers:
            logger.error(f""""鐖櫕 {name} 涓嶅瓨鍦?)
            return []
        
        config = self.crawlers[name]
        if not config.enabled:
            logger.info(f"鐖櫕 {name} 宸茬鐢?)
            return []
        
        self.status[name] = CrawlerStatus.RUNNING
        logger.info(f"寮濮嬭繍琛岀埇铏? {config.name}")
        
        try:
            # 鏍规嵁鐖櫕鍚嶇閫夋嫨瀹炵幇
            crawler_method = getattr(self, f"_crawl_{name}", None)
            if crawler_method:
                results = await crawler_method(config)
                self.results.extend(results)
                logger.info(f"鐖櫕 {name} 瀹屾垚锛岃幏鍙?{len(results)} 鏉暟鎹?)
            else:
                logger.warning(f"鐖櫕 {name} 鏈疄鐜?)
            
            self.status[name] = CrawlerStatus.IDLE
            return results
        except Exception as e:
            logger.error(f"鐖櫕 {name} 杩愯鍑洪敊: {e}")
            self.status[name] = CrawlerStatus.ERROR
            return []
    
    async def _crawl_kaoyanbang(self, config: CrawlerConfig) -> List[CrawlResult]:
        """鑰冪爺甯埇铏?""""# 妯嫙鏁版嵁锛堝疄闄呴渶瑕佷娇鐢?httpx/Playwright锛?        results = []
        
        # 妯嫙鏁板鐪熼
        for i in range(1, 6):
            results.append(CrawlResult(
                source="""鑰冪爺甯?,
                url=f"{config.base_url}/math/2024/{i}",
                title=f"2024骞存暟瀛竴鐪熼 绗瑊i}棰?,
                content=f"杩欐槸涓閬撳叧浜庢瀬闄?瀵兼暟/绉垎鐨勯鐩?..",
                metadata={
                    "year": 2024,
                    "subject": "鏁板涓",
                    "type": "calculation",
                    "difficulty": "medium",
                    "score": 10,
                }
            ))
        
        return results
    
    async def _crawl_neweast(self, config: CrawlerConfig) -> List[CrawlResult]:
        """鏂颁笢鏂瑰湪绾跨埇铏?""""results = []
        
        # 妯嫙鑻辫鐪熼
        for i in range(1, 11):
            results.append(CrawlResult(
                source="""鏂颁笢鏂瑰湪绾?,
                url=f"{config.base_url}/english/2024/{i}",
                title=f"2024骞磋嫳璇竴闃呰鐞嗚 绗瑊i}绡?,
                content="闃呰鐞嗚鏂囩珷鍐呭...",
                metadata={
                    "year": 2024,
                    "subject": "鑻辫涓",
                    "type": "reading",
                    "difficulty": "medium",
                    "score": 2,
                }
            ))
        
        return results
    
    async def _crawl_zhonggong(self, config: CrawlerConfig) -> List[CrawlResult]:
        """"涓叕鑰冪爺鐖櫕"""""""results = []
        
        # 妯嫙鏀挎不鐪熼
        for i in range(1, 8):
            results.append(CrawlResult(
                source=""""涓叕鑰冪爺",
                url=f"{config.base_url}/politics/2024/{i}",
                title=f"2024骞存斂娌荤湡棰?绗瑊i}棰?,
                content="椹厠鎬濅富涔夊熀鏈師鐞嗙浉鍏抽鐩?..",
                metadata={
                    "year": 2024,
                    "subject": "鏀挎不",
                    "type": "choice",
                    "difficulty": "easy",
                    "score": 1,
                }
            ))
        
        return results
    
    async def _crawl_tongjichinese(self, config: CrawlerConfig) -> List[CrawlResult]:
        """"缁熻冧笓涓氳鐪熼鐖櫕"""""""results = []
        
        # 408 璁畻鏈虹湡棰?        for i in range(1, 11):
            results.append(CrawlResult(
                source=""""缁熻冧笓涓氳",
                url=f"{config.base_url}/408/2024/{i}",
                title=f"2024骞?08璁畻鏈虹湡棰?绗瑊i}棰?,
                content="鏁版嵁缁撴瀯/璁畻鏈虹粍鎴愬師鐞嗙浉鍏抽鐩?..",
                metadata={
                    "year": 2024,
                    "subject": "408",
                    "type": "choice",
                    "difficulty": "medium",
                    "score": 2,
                    "knowledge_point": ["ds_linear", "co_cpu", "os_process", "cn_layer"][i % 4],
                }
            ))
        
        return results
    
    def get_status(self) -> Dict[str, dict]:
        """鑾峰彇鎵鏈夌埇铏姸鎬?""""return {
            name: {"""status": self.status[name].value,
                "enabled": config.enabled,
                "last_run": datetime.now().isoformat(),
                "priority": config.priority,
            }
            for name, config in self.crawlers.items()
        }
    
    def enable_crawler(self, name: str):
        """"鍚敤鐖櫕"""""""if name in self.crawlers:
            self.crawlers[name].enabled = True
            logger.info(f""""鐖櫕 {name} 宸插惎鐢?)
    
    def disable_crawler(self, name: str):
        """"绂佺敤鐖櫕"""""""if name in self.crawlers:
            self.crawlers[name].enabled = False
            logger.info(f""""鐖櫕 {name} 宸茬鐢?)
    
    def get_results(self) -> List[CrawlResult]:
        """"鑾峰彇鐖彇缁撴灉"""""""return self.results
    
    def clear_results(self):"""""""娓呯缁撴灉""""
        self.results.clear()
