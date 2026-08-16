"""考研测试平台 - 爬虫调度器。

管理多个数据源的爬虫调度任务（当前为桩实现，返回模拟数据）。
"""
import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from dataclasses import dataclass, field
from enum import Enum
import hashlib
import httpx

logger = logging.getLogger(__name__)


class CrawlerStatus(Enum):
    """爬虫状态。"""
    IDLE = "idle"
    RUNNING = "running"
    PAUSED = "paused"
    ERROR = "error"


@dataclass
class CrawlerConfig:
    """爬虫配置。"""
    name: str
    base_url: str
    enabled: bool = True
    interval_hours: int = 24  # 爬取间隔
    priority: int = 1  # 优先级 1-5
    cookies: Dict[str, str] = field(default_factory=dict)
    headers: Dict[str, str] = field(default_factory=dict)


@dataclass
class CrawlResult:
    """爬取结果。"""
    source: str
    url: str
    title: str
    content: str
    metadata: Dict = field(default_factory=dict)
    error: Optional[str] = None


class CrawlerManager:
    """爬虫管理器。"""
    def __init__(self):
        self.crawlers: Dict[str, CrawlerConfig] = {}
        self.status: Dict[str, CrawlerStatus] = {}
        self.results: List[CrawlResult] = []
        self._init_crawlers()

    async def _fetch_with_retry(self, url: str, headers: dict = None, timeout: float = 30.0) -> str:
        """用 httpx 发起 HTTP GET 请求，自动重试 3 次。"""
        from tenacity import retry, stop_after_attempt, wait_exponential

        @retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
        async def _do_fetch():
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
                resp = await client.get(url, headers=headers or {})
                resp.raise_for_status()
                return resp.text

        try:
            return await _do_fetch()
        except Exception as e:
            logger.warning(f"HTTP 请求失败 {url}: {e}，降级到桩数据")
            raise

    def _init_crawlers(self):
        """初始化爬虫配置。"""
        self.crawlers = {
            "kaoyanbang": CrawlerConfig(
                name="考研帮",
                base_url="https://www.kaoyan.cn",
                priority=5,
                interval_hours=12,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
                }
            ),
            "neweast": CrawlerConfig(
                name="新东方在线",
                base_url="https://kaoyan.koolearn.com",
                priority=4,
                interval_hours=24,
            ),
            "zhonggong": CrawlerConfig(
                name="中公考研",
                base_url="https://www.kaoyan365.cn",
                priority=3,
                interval_hours=24,
            ),
            "tongjichinese": CrawlerConfig(
                name="统考专业课",
                base_url="https://www.analyticschina.com",
                priority=5,
                interval_hours=6,
            ),
            "zhihu": CrawlerConfig(
                name="知乎考研话题",
                base_url="https://www.zhihu.com/topic/19720046",
                priority=2,
                interval_hours=48,
                enabled=False,  # 需要登录
            ),
        }

        for name in self.crawlers:
            self.status[name] = CrawlerStatus.IDLE

    async def run_all(self):
        """运行所有已启用的爬虫。"""
        tasks = []
        for name, config in self.crawlers.items():
            if config.enabled:
                tasks.append(self.run_crawler(name))

        await asyncio.gather(*tasks, return_exceptions=True)

    async def run_crawler(self, name: str) -> List[CrawlResult]:
        """运行指定爬虫。"""
        if name not in self.crawlers:
            logger.error(f"爬虫 {name} 不存在")
            return []

        config = self.crawlers[name]
        if not config.enabled:
            logger.info(f"爬虫 {name} 已禁用")
            return []

        self.status[name] = CrawlerStatus.RUNNING
        logger.info(f"开始运行爬虫: {config.name}")

        try:
            # 根据爬虫名选择实现
            crawler_method = getattr(self, f"_crawl_{name}", None)
            if crawler_method:
                results = await crawler_method(config)
                self.results.extend(results)
                logger.info(f"爬虫 {name} 完成，获取 {len(results)} 条数据")
            else:
                logger.warning(f"爬虫 {name} 未实现")
                results = []

            self.status[name] = CrawlerStatus.IDLE
            return results
        except Exception as e:
            logger.error(f"爬虫 {name} 运行出错: {e}")
            self.status[name] = CrawlerStatus.ERROR
            return []

    async def _crawl_kaoyanbang(self, config: CrawlerConfig) -> List[CrawlResult]:
        """考研帮爬虫（尝试真实 HTTP，失败则降级到桩数据）。"""
        # 尝试真实爬取
        try:
            html = await self._fetch_with_retry(config.base_url, headers=config.headers)
            logger.info(f"考研帮真实爬取成功，长度: {len(html)}")
            # TODO: 解析真实 HTML 提取题目，当前降级到桩数据
        except Exception as e:
            logger.info(f"考研帮真实爬取失败，使用桩数据: {e}")

        # 桩数据（可被 QuestionParser 解析）
        results = []
        math_qs = [
            {
                "url": f"{config.base_url}/math/2024/1",
                "title": "2024考研数学一真题 第1题",
                "content": """1. 设函数 f(x) 在 x=0 处连续，且 lim(x->0) f(x)/x = 2，则 f'(0) =（  ）
A. 0
B. 1
C. 2
D. 不存在
答案：C
【解析】由导数定义，f'(0) = lim(x->0) [f(x)-f(0)]/x，而 f(0)=0（连续），所以 f'(0)=lim f(x)/x=2。""",
                "meta": {"year": 2024, "subject": "数学一", "difficulty": "medium", "score": 5},
            },
            {
                "url": f"{config.base_url}/math/2024/2",
                "title": "2024考研数学一真题 第2题",
                "content": """2. 若级数 Σa_n 收敛，则下列结论正确的是（  ）
A. Σ|a_n| 必定收敛
B. Σa_n^2 必定收敛
C. lim(n->∞) a_n = 0
D. {a_n} 单调递减
答案：C
【解析】收敛级数的必要条件是通项趋于零，但充分条件还需要更多约束，故选C。""",
                "meta": {"year": 2024, "subject": "数学一", "difficulty": "hard", "score": 5},
            },
            {
                "url": f"{config.base_url}/math/2024/3",
                "title": "2024考研数学一真题 第3题",
                "content": """3. 行列式 |1 2 3; 4 5 6; 7 8 9| =（  ）
A. 0
B. 1
C. -1
D. 5
答案：A
【解析】第二行减去第一行两倍，第三行减去第一行七倍，可得两行成比例，行列式为零。""",
                "meta": {"year": 2024, "subject": "数学一", "difficulty": "easy", "score": 5},
            },
        ]
        for q in math_qs:
            results.append(CrawlResult(
                source="考研帮", url=q["url"], title=q["title"],
                content=q["content"], metadata=q["meta"],
            ))
        return results

    async def _crawl_neweast(self, config: CrawlerConfig) -> List[CrawlResult]:
        """新东方在线爬虫（尝试真实 HTTP，失败则降级到桩数据）。"""
        # 尝试真实爬取
        try:
            html = await self._fetch_with_retry(config.base_url, headers=config.headers)
            logger.info(f"新东方真实爬取成功，长度: {len(html)}")
            # TODO: 解析真实 HTML 提取题目，当前降级到桩数据
        except Exception as e:
            logger.info(f"新东方真实爬取失败，使用桩数据: {e}")

        # 桩数据（可被 QuestionParser 解析）
        results = []
        english_qs = [
            {
                "url": f"{config.base_url}/english/2024/1",
                "title": "2024考研英语一阅读理解 第1篇",
                "content": """The primary purpose of the passage is to（  ）
A. argue that climate change is the most pressing issue
B. describe the impact of technology on education
C. explain the benefits of renewable energy
D. discuss the history of artificial intelligence
答案：B
【解析】文章首段即提出technology与education的关系，后文详述其影响，选B最全面。""",
                "meta": {"year": 2024, "subject": "英语一", "difficulty": "medium", "score": 2},
            },
            {
                "url": f"{config.base_url}/english/2024/2",
                "title": "2024考研英语一阅读理解 第2篇",
                "content": """The word "paradigm" in paragraph 2 is closest in meaning to（  ）
A. problem
B. model
C. obstacle
D. solution
答案：B
【解析】paradigm指"范式、模式"，在文中指学术研究的基本模型，故选B。""",
                "meta": {"year": 2024, "subject": "英语一", "difficulty": "easy", "score": 2},
            },
            {
                "url": f"{config.base_url}/english/2024/3",
                "title": "2024考研英语一阅读理解 第3篇",
                "content": """According to the passage, which of the following is TRUE?（  ）
A. AI will replace all human jobs within a decade
B. Global cooperation is essential for AI governance
C. Privacy concerns have been fully resolved
D. Economic growth has slowed due to technology
答案：B
【解析】A过于绝对，C与原文矛盾，D未提及，B在末段明确提出国际合作的必要性。""",
                "meta": {"year": 2024, "subject": "英语一", "difficulty": "medium", "score": 2},
            },
        ]
        for q in english_qs:
            results.append(CrawlResult(
                source="新东方在线", url=q["url"], title=q["title"],
                content=q["content"], metadata=q["meta"],
            ))
        return results

    async def _crawl_zhonggong(self, config: CrawlerConfig) -> List[CrawlResult]:
        """中公考研爬虫（尝试真实 HTTP，失败则降级到桩数据）。"""
        # 尝试真实爬取
        try:
            html = await self._fetch_with_retry(config.base_url, headers=config.headers)
            logger.info(f"中公考研真实爬取成功，长度: {len(html)}")
            # TODO: 解析真实 HTML 提取题目，当前降级到桩数据
        except Exception as e:
            logger.info(f"中公考研真实爬取失败，使用桩数据: {e}")

        # 桩数据（可被 QuestionParser 解析）
        results = []
        politics_qs = [
            {
                "url": f"{config.base_url}/politics/2024/1",
                "title": "2024考研政治真题 第1题",
                "content": """1. 哲学的基本问题是（  ）
A. 物质与意识的关系问题
B. 实践与认识的关系问题
C. 社会存在与社会意识的关系问题
D. 真理与价值的关系问题
答案：A
【解析】哲学基本问题是思维与存在的关系问题，即物质与意识的关系问题。""",
                "meta": {"year": 2024, "subject": "政治", "difficulty": "easy", "score": 1},
            },
            {
                "url": f"{config.base_url}/politics/2024/2",
                "title": "2024考研政治真题 第2题",
                "content": """2. 马克思主义的根本理论特征是（  ）
A. 实事求是
B. 实践的观点
C. 群众路线
D. 矛盾分析法
答案：B
【解析】马克思主义从实践出发认识世界和改造世界，实践观点是其首要的基本的观点。""",
                "meta": {"year": 2024, "subject": "政治", "difficulty": "easy", "score": 1},
            },
            {
                "url": f"{config.base_url}/politics/2024/3",
                "title": "2024考研政治真题 第3题",
                "content": """3. 社会主义初级阶段的主要矛盾是（  ）
A. 人民日益增长的物质文化需要同落后的社会生产之间的矛盾
B. 经济基础与上层建筑的矛盾
C. 生产社会化与生产资料私有制之间的矛盾
D. 帝国主义与中华民族之间的矛盾
答案：A
【解析】党的十三大提出社会主义初级阶段主要矛盾是人民日益增长的物质文化需要同落后的社会生产之间的矛盾。""",
                "meta": {"year": 2024, "subject": "政治", "difficulty": "medium", "score": 1},
            },
        ]
        for q in politics_qs:
            results.append(CrawlResult(
                source="中公考研", url=q["url"], title=q["title"],
                content=q["content"], metadata=q["meta"],
            ))
        return results

    async def _crawl_tongjichinese(self, config: CrawlerConfig) -> List[CrawlResult]:
        """统考专业课爬虫（桩，内容可被解析）。"""
        results = []
        cs408_qs = [
            {
                "url": f"{config.base_url}/408/2024/1",
                "title": "2024考研408计算机真题 第1题",
                "content": """1. 若一个栈的输入序列是1,2,3,4，则不可能的输出序列是（  ）
A. 1,2,3,4
B. 4,3,2,1
C. 3,1,2,4
D. 3,4,2,1
答案：C
【解析】栈的输入为1,2,3,4，输出4,3,1,2要求先push 1,2,3,4再pop 4,3，但此时栈顶为3，不能直接得到1，故C不可能。""",
                "meta": {"year": 2024, "subject": "408", "difficulty": "medium", "score": 2, "knowledge_points": ["ds_stack"]},
            },
            {
                "url": f"{config.base_url}/408/2024/2",
                "title": "2024考研408计算机真题 第2题",
                "content": """2. 下列排序算法中，时间复杂度最差的是（  ）
A. 冒泡排序
B. 堆排序
C. 快速排序
D. 希尔排序
答案：C
【解析】快速排序最坏情况（已排序输入）为O(n^2)，其他三者最坏均为O(n log n)。""",
                "meta": {"year": 2024, "subject": "408", "difficulty": "medium", "score": 2, "knowledge_points": ["ds_sort"]},
            },
            {
                "url": f"{config.base_url}/408/2024/3",
                "title": "2024考研408计算机真题 第3题",
                "content": """3. CPU访问存储器时，数据先送到高速缓存（Cache）的命中率与（  ）无关
A. 替换算法
B. 块大小
C. 存储器容量
D. CPU主频
答案：D
【解析】Cache命中率与替换算法、块大小、Cache容量直接相关，与CPU主频无关。""",
                "meta": {"year": 2024, "subject": "408", "difficulty": "easy", "score": 2, "knowledge_points": ["co_cache"]},
            },
        ]
        for q in cs408_qs:
            results.append(CrawlResult(
                source="统考专业课", url=q["url"], title=q["title"],
                content=q["content"], metadata=q["meta"],
            ))
        return results

    def get_status(self) -> Dict[str, dict]:
        """获取所有爬虫状态。"""
        return {
            name: {
                "status": self.status[name].value,
                "enabled": config.enabled,
                "last_run": datetime.now().isoformat(),
                "priority": config.priority,
            }
            for name, config in self.crawlers.items()
        }

    def enable_crawler(self, name: str):
        """启用爬虫。"""
        if name in self.crawlers:
            self.crawlers[name].enabled = True
            logger.info(f"爬虫 {name} 已启用")

    def disable_crawler(self, name: str):
        """禁用爬虫。"""
        if name in self.crawlers:
            self.crawlers[name].enabled = False
            logger.info(f"爬虫 {name} 已禁用")

    def get_results(self) -> List[CrawlResult]:
        """获取爬取结果。"""
        return self.results

    def clear_results(self):
        """清空爬取结果。"""
        self.results.clear()
