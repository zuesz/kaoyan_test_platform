# 考研测试平台 架构设计文档

> **版本**：v1.0.0  
> **更新日期**：2026-08-13  
> **环境**：Windows 11 / Python 3.11 / Node.js 18+

---

## 目录

1. [项目概述](#1-项目概述)
2. [系统总体架构](#2-系统总体架构)
3. [技术栈选型](#3-技术栈选型)
4. [后端架构详解](#4-后端架构详解)
5. [前端架构详解](#5-前端架构详解)
6. [数据库设计](#6-数据库设计)
7. [核心业务模块设计](#7-核心业务模块设计)
8. [规则引擎设计](#8-规则引擎设计)
9. [API 接口设计](#9-api-接口设计)
10. [部署架构](#10-部署架构)
11. [安全设计](#11-安全设计)
12. [运维与监控](#12-运维与监控)
13. [扩展性设计](#13-扩展性设计)

---

## 1. 项目概述

### 1.1 项目定位

考研测试平台是一款基于 **FastAPI + React** 的智能考研复习平台，面向全国硕士研究生招生考试的考生群体，提供题库练习、模拟考试、薄弱点诊断、个性化学习计划等一站式服务。

### 1.2 核心功能特性

| 功能模块 | 说明 |
|---------|------|
| 📝 **题库管理** | 支持 6 种题型（单选/多选/判断/填空/简答/论述），覆盖政治、英语、数学及多门专业课 |
| 📸 **拍照搜题** | 前端 tesseract.js OCR 识别 + 后端语义匹配，拍照上传即时搜索相似题目 |
| 🎯 **薄弱点分析** | 基于正确率和知识点权重智能诊断薄弱环节，给出分级诊断建议 |
| 📅 **学习计划** | 三阶段复习方案（基础 30 天 / 强化 40 天 / 冲刺 20 天），按薄弱点优先级分配时间 |
| 🔄 **实时更新** | 爬虫自动采集真题/模拟题，Celery 定时任务驱动题库持续扩充 |
| 📊 **数据可视化** | Recharts 图表展示学习进度、正确率趋势、知识点掌握热力图 |
| 📖 **错题本** | 自动收录错题，支持多级掌握度标记、间隔复习、手写解答上传（LaTeX + 图片） |
| 👨‍💼 **后台管理** | 管理员可分页查看全量题目、新增题目、批量导入、用户管理 |

### 1.3 设计目标

- **高性能**：单节点支持 500+ 并发刷题请求，P95 响应时间 < 200ms
- **可扩展**：模块化分层设计，新增题型/科目/爬虫仅需扩展对应层
- **高可用**：本地开发 SQLite 零依赖启动，生产环境 PostgreSQL + Redis 集群部署
- **安全合规**：JWT 无状态认证、密码 bcrypt 哈希、CORS 严格限制、SQL 注入防护

---

## 2. 系统总体架构

### 2.1 分层架构图

```
┌───────────────────────────────────────────────────────────────┐
│                        客户端层 (Client)                        │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │  React SPA  │  │ Zustand Store│  │  MUI + Tailwind UI   │   │
│  │  (Vite 5)   │  │ (持久化本地)  │  │  Recharts 可视化     │   │
│  └──────┬──────┘  └──────┬───────┘  └──────────┬───────────┘   │
│         │                │                      │               │
│         └────────────────┴──────────┬───────────┘               │
│                                     │                           │
│                        Axios HTTP / WebSocket                   │
└─────────────────────────────────────┬─────────────────────────┘
                                      │
┌─────────────────────────────────────┴─────────────────────────┐
│                        API 网关层 (FastAPI)                     │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  CORS 中间件 │ 鉴权中间件 │ 请求日志 │ 限流 (待实现)       │   │
│  └─────────────────────────────────────────────────────────┘   │
│                          /api/v1/*                              │
└─────────────────────────────────────┬─────────────────────────┘
                                      │
┌─────────────────────────────────────┴─────────────────────────┐
│                        业务逻辑层 (Services)                    │
│  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │ 认证服务  │ │ 题目服务  │ │  测试服务  │ │  学习计划生成器   │  │
│  └──────────┘ └──────────┘ └───────────┘ └──────────────────┘  │
│  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌──────────────────┐  │
│  │ OCR 服务  │ │ 爬虫管理  │ │ 薄弱点分析 │ │ 错题复习引擎     │  │
│  └──────────┘ └──────────┘ └───────────┘ └──────────────────┘  │
└─────────────────────────────────────┬─────────────────────────┘
                                      │
┌─────────────────────────────────────┴─────────────────────────┐
│                        数据访问层 (ORM)                         │
│  ┌────────────────────┐  ┌────────────────────────────────┐    │
│  │  SQLAlchemy 2.x    │  │  Pydantic Schema 数据校验       │    │
│  │  (异步 AsyncIO)    │  │  (请求/响应 DTO)                │    │
│  └─────────┬──────────┘  └────────────────────────────────┘    │
└────────────┬───────────────────────────────────────────────────┘
             │
┌────────────┴───────────────────────────────────────────────────┐
│                       数据存储层 (Storage)                       │
│  ┌────────────────┐  ┌──────────────┐  ┌───────────────────┐   │
│  │ PostgreSQL 16  │  │   Redis 7    │  │ 文件存储 (本地/OSS) │   │
│  │  主数据 + JSONB │  │ 缓存/队列    │  │ OCR 图片/用户头像  │   │
│  └────────────────┘  └──────────────┘  └───────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 核心流程 (刷题闭环)

```
用户选择科目 → 随机抽题 (按难度/知识点权重)
     ↓
开始作答 (TestSession in_progress)
     ↓
每题提交 → TestAnswer 记录 → 即时判分 (客观题自动 / 主观题自评)
     ↓
测试结束 → TestSession completed → 统计正确率/得分
     ↓
     ├─→ 错题自动收录 (ErrorQuestion)
     ├─→ 更新题目统计 (correct_count / wrong_count)
     └─→ 触发薄弱点重算 (WeakPointAnalyzer)
              ↓
        生成个性化学习计划 (StudyPlanGenerator)
              ↓
        每日任务推送 → 下一轮复习
```

---

## 3. 技术栈选型

### 3.1 后端技术栈

| 类别 | 技术选型 | 版本 | 选型理由 |
|-----|---------|------|---------|
| **语言** | Python | 3.11+ | 生态成熟，异步性能优异，数据科学/AI 库丰富 |
| **Web 框架** | FastAPI | 0.109.0 | 原生异步、自动生成 OpenAPI 文档、Pydantic 2.x 集成、性能接近 Go |
| **ASGI 服务器** | Uvicorn | 0.27.0 | 官方推荐，支持 HTTP/1.1 + WebSocket，标准模式含自动重载 |
| **ORM** | SQLAlchemy | 2.0.25 | 业界标准 ORM，支持异步 (asyncpg)，2.x 语法更现代、类型更安全 |
| **数据库驱动** | asyncpg | 0.29.0 | 最快的 PostgreSQL 异步驱动，原生支持 JSONB/UUID |
| **数据库迁移** | Alembic | 1.13.1 | SQLAlchemy 官方迁移工具，支持自动生成迁移脚本 |
| **缓存** | Redis | 7.x | 高性能内存数据库，同时作为 Celery Broker/Result |
| **任务队列** | Celery | 5.3.6 | Python 生态最成熟的分布式任务队列，支持 Beat 定时任务 |
| **认证** | python-jose + passlib | 3.3.0 / 1.7.4 | JWT 签发校验 + bcrypt/ pbkdf2 密码哈希 |
| **数据校验** | Pydantic | 2.5.3 | Rust 核心，速度提升 5-50x，严格类型校验 |
| **HTTP 客户端** | httpx / aiohttp | 0.26.0 / 3.9.1 | 异步 HTTP 请求，用于爬虫和 OCR 服务调用 |
| **日志** | Loguru | 0.7.2 | 开箱即用的结构化日志，自动轮转/格式化 |
| **重试** | Tenacity | 8.2.3 | 通用重试库，用于爬虫/外部服务调用 |
| **OCR (可选)** | PaddleOCR / tesseract.js | 2.9.1 | MVP 前端 tesseract.js 零配置；生产 PaddleOCR 精度更高 |

### 3.2 前端技术栈

| 类别 | 技术选型 | 版本 | 选型理由 |
|-----|---------|------|---------|
| **语言** | TypeScript | 5.2.2 | 类型安全，减少运行时错误，IDE 支持优秀 |
| **UI 框架** | React | 18.2.0 | 社区最大、生态最全，并发模式 (Concurrent Mode) 性能优异 |
| **构建工具** | Vite | 5.0.8 | 冷启动秒级、HMR 毫秒级，原生 ESM，Rollup 生产构建 |
| **UI 组件库** | MUI (Material-UI) | 5.14.18 | 企业级组件库，主题定制能力强，中后台表格/表单组件完善 |
| **原子 CSS** | Tailwind CSS | 3.3.6 | 与 MUI 共存互补，快速搭建布局，减少自定义 CSS |
| **状态管理** | Zustand | 4.4.7 | 极简轻量 (1KB)，支持 persist 持久化 middleware，替代 Redux 模板代码 |
| **路由** | React Router | 6.20.0 | React 官方路由，支持嵌套路由/懒加载/受保护路由 |
| **HTTP 客户端** | Axios | 1.6.2 | 请求/响应拦截器完善，自动 JSON 解析，取消请求支持 |
| **图表** | Recharts | 2.10.3 | React 生态最流行的图表库，SVG 渲染，定制性强 |
| **通知** | Notistack | 3.0.1 | Snackbar 通知组件，支持堆叠、自动关闭 |
| **Markdown** | react-markdown + KaTeX | 10.1.0 / 0.18.4 | 支持题干/解析的 Markdown 渲染 + 数学公式 (LaTeX) |
| **日期处理** | date-fns + MUI Date Pickers | 2.30.0 | 轻量不可变日期库 + 原生 MUI 日期组件 |
| **OCR** | tesseract.js | - | 纯前端 OCR，零后端依赖，MVP 阶段快速可用 |

### 3.3 基础设施

| 类别 | 技术选型 | 版本 | 说明 |
|-----|---------|------|------|
| **主数据库** | PostgreSQL | 16-alpine | JSONB 原生支持、丰富索引类型、并发性能优异 |
| **缓存/队列** | Redis | 7-alpine | 持久化 (AOF)、密码保护、健康检查 |
| **容器化** | Docker + Docker Compose | - | 一键编排 5 个服务 (Postgres/Redis/API/Worker/Beat) |
| **开发数据库** | SQLite (aiosqlite) | - | 本地零依赖启动，便于快速开发/演示 |
| **反向代理 (生产)** | Nginx / Traefik | - | 建议在 API 前增加，负责 SSL 终止/限流/静态资源 |

---

## 4. 后端架构详解

### 4.1 目录结构

```
server/
├── app/
│   ├── __init__.py
│   ├── main.py                  # FastAPI 应用入口，路由注册，CORS，静态文件挂载
│   ├── middleware.py            # 自定义中间件 (请求日志/请求ID等)
│   │
│   ├── api/                     # ========== API 路由层 ==========
│   │   ├── __init__.py
│   │   ├── deps.py              # 依赖注入：get_db / get_current_user / get_admin_user
│   │   └── v1/
│   │       ├── router.py        # 主路由聚合 (include_router 所有模块)
│   │       ├── auth.py          # 认证：/register /login
│   │       ├── user.py          # 用户信息：/me /profile /settings
│   │       ├── subjects.py      # 科目：/subjects /selection /{id}/knowledge-points
│   │       ├── questions.py     # 题目：/random /{id} /stats /count
│   │       ├── tests.py         # 测试：/sessions/start /sessions/{id}/submit
│   │       ├── study_plans.py   # 学习计划：/generate /active /{id}/tasks
│   │       ├── error_questions.py # 错题本：/list /{id}/review /export
│   │       ├── dashboard.py     # 仪表盘：/overview /weak-points /progress
│   │       ├── ocr.py           # OCR：/recognize (文件上传) /capture-search (base64)
│   │       ├── crawler.py       # 爬虫：/scrape /tasks /{task_id}
│   │       ├── upload.py        # 文件上传：/image (返回可访问 URL)
│   │       ├── knowledge_points.py # 知识点：/tree /{id}/questions
│   │       └── admin.py         # 后台管理：/admin/questions (CRUD) /users
│   │
│   ├── core/                    # ========== 核心基础设施 ==========
│   │   ├── __init__.py
│   │   ├── config.py            # Settings (pydantic-settings)，.env 加载
│   │   ├── database.py          # 异步引擎/会话/Base/get_db/init_db
│   │   ├── security.py          # JWT 签发/解码、密码哈希、角色权限装饰器
│   │   └── types.py             # 通用类型别名
│   │
│   ├── engine/                  # ========== 规则引擎层 ==========
│   │   ├── __init__.py
│   │   └── analyzer.py          # WeakPointAnalyzer + StudyPlanGenerator
│   │
│   ├── models/                  # ========== 数据模型层 (ORM) ==========
│   │   ├── __init__.py          # 统一导出所有 Model
│   │   ├── user.py              # User + UserRole 枚举
│   │   ├── subject.py           # Subject / KnowledgePoint / SubjectSelection
│   │   ├── question.py          # Question + QuestionType / Difficulty 枚举
│   │   ├── test.py              # TestSession / TestAnswer
│   │   ├── study_plan.py        # StudyPlan / PlanTask
│   │   ├── error_question.py    # ErrorQuestion / ReviewRecord / MasteryLevel
│   │   └── solution.py          # UserSolution (手写解答：LaTeX + 图片)
│   │
│   ├── schemas/                 # ========== Pydantic Schema 层 (DTO) ==========
│   │   ├── __init__.py
│   │   ├── user.py              # 用户请求/响应 Schema
│   │   ├── subject.py           # 科目/知识点 Schema
│   │   ├── question.py          # 题目 Schema (Create/Update/Response/List/Stats)
│   │   ├── test.py              # 测试会话/答案 Schema
│   │   ├── study_plan.py        # 学习计划/任务 Schema
│   │   └── solution.py          # 用户解答 Schema
│   │
│   ├── services/                # ========== 业务服务层 ==========
│   │   ├── __init__.py
│   │   ├── ocr_service.py       # OCR 服务封装 (PaddleOCR HTTP + 语义匹配 TODO)
│   │   ├── crawler_manager.py   # 爬虫调度器 (多个源可插拔)
│   │   └── question_parser.py   # 爬取内容解析器 (HTML/Markdown → 题目结构化)
│   │
│   ├── tasks/                   # ========== 异步任务层 (Celery) ==========
│   │   ├── __init__.py          # Celery app 初始化 (Broker/Beat 配置)
│   │   └── crawler_tasks.py     # 定时爬虫任务 + 题库更新 + 报告推送
│   │
│   └── uploads/                 # 上传文件存储目录 (挂载为 /uploads 静态路由)
│
├── alembic/                     # ========== 数据库迁移 ==========
│   ├── env.py                   # Alembic 环境配置 (异步引擎)
│   └── versions/
│       └── 001_initial.py       # 初始迁移 (users/subjects/knowledge_points/questions)
│
├── scripts/                     # ========== 运维脚本 ==========
│   ├── init_question_bank.py    # 题库初始化 (内置 seed 数据)
│   ├── expand_specialized_banks.py # 专业课题库扩充 (幂等 + Plan-Apply)
│   ├── qa_question_bank.py      # 题库质检扫描器 + 去重 + 枚举规范化
│   ├── cleanup_questions.py     # 数据清理脚本
│   ├── import_mock_papers.py    # 模拟试卷批量导入
│   ├── tag_knowledge_points.py  # 知识点打标脚本
│   ├── top_up_law_base.py       # 法学基础题库补全
│   ├── _bank_common.py          # 脚本公共基础设施 (ApiClient/BankRepo/Normalizer)
│   └── data/                    # 脚本纯数据包 (题目元组/白名单)
│
├── .env.example                 # 环境变量模板
├── alembic.ini                  # Alembic 配置
├── requirements.txt             # Python 依赖清单
├── Dockerfile                   # 后端 Docker 镜像构建文件
└── .gitignore
```

### 4.2 应用入口 (main.py)

**文件**：[main.py](file:///d:/rep/kaoyan_test_platform/server/app/main.py)

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    await init_db()                    # 启动时自动建表 (SQLite 模式下)
    yield                              # --- 请求处理期间 ---
    # shutdown: 清理资源 (关闭连接池等)

app = FastAPI(title=..., lifespan=lifespan)
app.add_middleware(CORSMiddleware, ...)       # CORS 跨域
app.include_router(api_v1_router, prefix="/api/v1")  # 注册 v1 API
app.mount("/uploads", StaticFiles(...))       # 静态文件挂载
```

**设计要点**：
- `lifespan` 替代 `startup/shutdown` 事件，符合 FastAPI 新标准
- CORS 白名单从 `.env` 读取，生产环境需收紧
- `/uploads` 目录自动挂载，与 `upload.py` 上传路径约定一致

### 4.3 核心配置 (config.py)

**文件**：[config.py](file:///d:/rep/kaoyan_test_platform/server/app/core/config.py)

```python
class Settings(BaseSettings):
    APP_NAME / APP_VERSION / DEBUG               # 应用基本信息
    DATABASE_URL + 连接池参数                     # 数据库 (默认 PostgreSQL，.env 可覆盖为 SQLite)
    REDIS_URL + 最大连接数                         # Redis
    JWT_SECRET_KEY + 算法 + 过期时间              # 默认 24 小时
    ALLOWED_ORIGINS (逗号分隔)                    # CORS 白名单
    CELERY_BROKER_URL / RESULT_BACKEND            # Celery (Redis DB 1/2)
    PADDLE_OCR_URL                                # OCR 服务地址
    SMTP_* / DINGTALK_WEBHOOK / WECHAT_WEBHOOK    # 通知通道 (预留)

    @property
    def allowed_origins_list(self) -> List[str]:  # 逗号分隔字符串 → List
        ...

@lru_cache()
def get_settings() -> Settings:                   # 单例模式，LRU 缓存
    return Settings()
```

**设计要点**：
- `pydantic-settings` 自动读取 `.env`，环境变量优先级 > 文件
- `DATABASE_URL` 覆盖为 `sqlite+aiosqlite:///./kaoyan_dev.db` 即可零依赖启动
- 敏感信息 (JWT_SECRET / 数据库密码) 严禁写入代码，必须通过环境变量注入

### 4.4 数据库层 (database.py)

**文件**：[database.py](file:///d:/rep/kaoyan_test_platform/server/app/core/database.py)

```python
# 根据 DATABASE_URL 自动选择引擎配置
if "sqlite" in settings.DATABASE_URL:
    engine = create_async_engine(..., poolclass=StaticPool, check_same_thread=False)
else:
    engine = create_async_engine(..., pool_size=20, max_overflow=10)

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, ...)
Base = declarative_base()

async def get_db() -> AsyncSession:             # FastAPI Depends 依赖
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()              # 正常结束自动提交
        except Exception:
            await session.rollback()            # 异常自动回滚
            raise
        finally:
            await session.close()
```

**设计要点**：
- **双引擎适配**：SQLite (静态连接池) 与 PostgreSQL (动态连接池) 根据 URL 自动切换
- **事务管理**：`get_db` 依赖统一管理提交/回滚，业务层无需手动处理
- `expire_on_commit=False` 避免 commit 后访问属性触发额外查询

### 4.5 安全层 (security.py)

**文件**：[security.py](file:///d:/rep/kaoyan_test_platform/server/app/core/security.py)

```python
# 密码哈希 (pbkdf2_sha256)
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")

def verify_password(plain, hashed) -> bool: ...
def get_password_hash(password) -> str: ...

# JWT 令牌
def create_access_token(data: dict, expires_delta=None) -> str:  # 签发
def decode_token(token: str) -> Optional[dict]:                   # 解码

# 依赖注入 (FastAPI Depends)
async def get_current_user(credentials, db) -> User:     # 从 Bearer Token → 查询 User
async def get_current_active_user(current_user) -> User:  # 检查 is_active
async def get_current_admin_user(current_user) -> User:   # 检查 role == admin (403)
```

**设计要点**：
- **密码哈希**：使用 `pbkdf2_sha256` (非 bcrypt)，更兼容 Windows 环境
- **权限三级**：`get_current_user` (登录) → `get_current_active_user` (激活) → `get_current_admin_user` (管理员)
- 所有 `401/403` 异常统一由 `HTTPException` 抛出，FastAPI 自动序列化为标准 JSON

### 4.6 路由聚合 (router.py)

**文件**：[router.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/router.py)

```
├── auth.router          # /auth/*          前缀：无
├── user.router          # /users/*         前缀：无
├── dashboard.router     # /dashboard/*     前缀：无
├── subjects.router      # /subjects/*      前缀：无
├── questions.router     # /questions/*     前缀：无
├── tests.router         # /tests/*         前缀：无
├── study_plans.router   # /study-plans/*   前缀：无
├── ocr.router           # /ocr/*           前缀：无
├── crawler.router       # /crawler/*       前缀：无
├── error_questions.router # /error-questions/* 前缀：无
├── admin.router         # /admin/*         前缀：无
├── upload.router        # /upload/*        前缀：无
└── knowledge_points.router # /knowledge-points/* 前缀：无
```

**设计要点**：
- 各模块路由独立定义 `tags`，Swagger UI 自动分组
- 统一在 `router.py` 聚合，避免 `main.py` 过于臃肿
- 建议：后续可改为每个 router 显式声明 `prefix`，更符合 FastAPI 惯例

---

## 5. 前端架构详解

### 5.1 目录结构

```
client/
├── index.html                       # Vite 入口 HTML (#root 挂载点)
├── package.json                     # 依赖 + 脚本 (dev/build/preview/lint)
├── tsconfig.json                    # TypeScript 配置
├── vite.config.ts                   # Vite 配置 (代理 / React 插件)
├── tailwind.config.js               # Tailwind 主题定制
├── postcss.config.js                # PostCSS 插件链
│
└── src/
    ├── main.tsx                     # React 18 入口：createRoot + StrictMode
    ├── App.tsx                      # 路由配置 + 主题 + Provider 包裹
    ├── index.css                    # Tailwind 指令 + 全局样式
    │
    ├── components/                  # ========== 通用组件 ==========
    │   ├── index.ts                 # 统一导出
    │   ├── Layout.tsx               # 侧边栏 + 顶栏 + 内容区布局
    │   ├── CaptureSearch.tsx        # 拍照搜题组件 (OCR 上传 + 结果)
    │   ├── RichText.tsx             # 富文本/Markdown 渲染 (含 KaTeX 公式)
    │   └── SolutionDialog.tsx       # 手写解答弹窗 (LaTeX + 图片上传)
    │
    ├── pages/                       # ========== 页面组件 ==========
    │   ├── index.ts                 # 统一导出
    │   ├── GuestHomePage.tsx        # 游客首页 (介绍 + 快速开始入口)
    │   ├── LoginPage.tsx            # 登录 (email + password)
    │   ├── RegisterPage.tsx         # 注册
    │   ├── DashboardPage.tsx        # 仪表盘 (统计卡片 + 图表)
    │   ├── SubjectsPage.tsx         # 科目选择 (公共课 + 专业课配置)
    │   ├── PracticePage.tsx         # 刷题页面 (核心：题目渲染 + 作答 + 判分)
    │   ├── TestResultPage.tsx       # 测试结果详情 (已登录，完整分析)
    │   ├── PublicResultsPage.tsx    # 公开结果页 (游客/分享链接，精简版)
    │   ├── StudyPlanPage.tsx        # 学习计划 (甘特图/日历 + 每日任务勾选)
    │   ├── ErrorBookPage.tsx        # 错题本 (筛选/复习/掌握度标记)
    │   ├── HistoryPage.tsx          # 历史测试记录 (时间线 + 重测入口)
    │   ├── ProfilePage.tsx          # 个人资料 (头像/昵称/修改密码)
    │   ├── SettingsPage.tsx         # 偏好设置 (主题/通知/每日目标)
    │   └── AdminPage.tsx            # 后台管理 (题目列表/新增/导入)
    │
    ├── services/                    # ========== API 服务层 ==========
    │   ├── api.ts                   # Axios 实例 (拦截器 + 全局错误处理)
    │   ├── authService.ts           # 登录/注册/登出
    │   ├── userService.ts           # 用户资料/设置
    │   ├── subjectService.ts        # 科目/知识点 CRUD
    │   ├── questionService.ts       # 题目查询/随机/统计
    │   ├── testService.ts           # 开始测试/提交答案/查询会话
    │   ├── examService.ts           # 考试相关 (多科目联考)
    │   ├── dashboardService.ts      # 仪表盘聚合数据
    │   ├── studyPlanService.ts      # 学习计划生成/任务更新
    │   ├── historyService.ts        # 历史记录查询
    │   ├── solutionService.ts       # 手写解答上传/查询
    │   └── adminService.ts          # 管理员接口
    │
    ├── stores/                      # ========== 状态管理 ==========
    │   └── authStore.ts             # Zustand Store (用户 + Token，持久化 localStorage)
    │
    └── utils/                       # ========== 工具函数 ==========
        ├── logger.ts                # 前端日志封装 (开发/生产分级)
        └── ocr.ts                   # 前端 tesseract.js OCR 封装
```

### 5.2 应用入口与路由

**文件**：[App.tsx](file:///d:/rep/kaoyan_test_platform/client/src/App.tsx)

```tsx
// Provider 嵌套顺序 (从外到内)：
<ThemeProvider theme={theme}>           // MUI 主题 (中文本地化 zhCN)
  <LocalizationProvider dateAdapter={AdapterDateFns}>  // 日期适配器
    <CssBaseline />                     // MUI CSS 重置
    <SnackbarProvider>                  // 全局通知 (最多 3 条堆叠)
      <BrowserRouter>
        <Routes>
          {/* 公开路由 (PublicRoute：已登录自动跳转 /) */}
          <Route path="/login"     element={<PublicRoute><LoginPage/></PublicRoute>} />
          <Route path="/register"  element={<PublicRoute><RegisterPage/></PublicRoute>} />

          {/* 首页智能分流 */}
          <Route path="/" element={<HomePage/>} />  {/* 登录→Dashboard 未登录→/practice */}

          {/* 游客也可访问 */}
          <Route path="/practice"                 element={<PracticePage/>} />
          <Route path="/test-result/:sessionId"   element={<PublicResultsPage/>} />

          {/* 受保护路由 (ProtectedRoute：未登录跳转 /login) */}
          <Route path="/subjects"     element={<ProtectedRoute><SubjectsPage/></ProtectedRoute>} />
          <Route path="/study-plan"   element={<ProtectedRoute><StudyPlanPage/></ProtectedRoute>} />
          <Route path="/error-book"   element={<ProtectedRoute><ErrorBookPage/></ProtectedRoute>} />
          <Route path="/admin"        element={<ProtectedRoute><AdminPage/></ProtectedRoute>} />
          {/* ... 其余受保护页面 */}
        </Routes>
      </BrowserRouter>
    </SnackbarProvider>
  </LocalizationProvider>
</ThemeProvider>
```

**设计要点**：
- **三级路由守卫**：`PublicRoute` (仅游客) / `HomePage` (智能分流) / `ProtectedRoute` (仅登录用户)
- **游客模式**：`/practice` 不强制登录，降低使用门槛；数据临时存储在内存/ localStorage
- **Layout 隔离**：受保护路由统一包裹 `Layout` (侧边栏+顶栏)，公开路由无布局干扰

### 5.3 状态管理 (Zustand)

**文件**：[authStore.ts](file:///d:/rep/kaoyan_test_platform/client/src/stores/authStore.ts)

```typescript
interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  setAuth: (user: User, token: string) => void    // 登录成功调用
  logout: () => void                               // 登出清理
  updateUser: (userData: Partial<User>) => void    // 局部更新用户资料
}

export const useAuthStore = create<AuthState>()(
  persist(                                          // persist middleware
    (set) => ({ ... }),
    {
      name: 'auth-storage',                         // localStorage key
      partialize: (state) => ({                     // 只持久化这 3 个字段
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

// 独立导出，供 api.ts (非 React 组件内) 获取 Token
export const getToken = () => window.localStorage.getItem('auth_token')
```

**设计要点**：
- **持久化**：刷新页面不丢失登录态，`partialize` 避免持久化冗余字段
- **双 Token 存储**：Zustand Store (响应式) + localStorage `auth_token` (供 api.ts 同步读取)
- 后续可扩展为多 Store：`questionStore` (草稿答案)、`uiStore` (侧边栏折叠/主题)

### 5.4 HTTP 客户端 (Axios)

**文件**：[api.ts](file:///d:/rep/kaoyan_test_platform/client/src/services/api.ts)

```typescript
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',  // Vite 代理 / 生产环境变量
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

// 请求拦截器：自动注入 Bearer Token
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 响应拦截器：401 自动登出 + 跳转登录
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth-storage')
      localStorage.removeItem('auth_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
```

**设计要点**：
- **Vite 代理**：开发环境 `VITE_API_BASE_URL` 留空，走 Vite dev server 代理到 `:8000`，避免 CORS
- **401 自动清理**：Token 过期/无效时统一处理，防止无限 401 循环
- **超时 30s**：OCR/爬虫接口可能较慢，不宜设置过短

### 5.5 组件与页面规范

| 类别 | 命名规范 | 状态 | 副作用 | 示例 |
|-----|---------|------|--------|------|
| **页面** | `*Page.tsx` | useState + 调用 services | useEffect 拉数据 | `PracticePage.tsx` |
| **通用组件** | PascalCase | 尽量无状态，props 驱动 | 仅 UI 交互 | `Layout.tsx` |
| **Service** | `*Service.ts` | 无 (纯函数/静态方法) | 所有 HTTP 调用 | `questionService.ts` |
| **Store** | `*Store.ts` | Zustand | 持久化/Token 管理 | `authStore.ts` |
| **工具** | camelCase.ts | 无 | 纯函数 | `ocr.ts` / `logger.ts` |

---

## 6. 数据库设计

### 6.1 ER 关系图

```
┌──────────────┐       1:N        ┌──────────────────┐
│    users     │─────────────────<│  test_sessions   │
│──────────────│                  │──────────────────│
│ id (PK,UUID) │                  │ id (PK,UUID)     │
│ email (UK)   │                  │ user_id (FK)     │
│ password     │                  │ subject_id (FK)  │
│ nickname     │                  │ subject_ids JSON │
│ role [enum]  │                  │ mode/practice    │
│ is_active    │                  │ status/completed │
│ settings JSON│                  │ score / duration │
└──────┬───────┘                  │ total/correct/   │
       │                          │   wrong/blank    │
       │ 1:N                      └────────┬─────────┘
       ▼                                   │ 1:N
┌──────────────────┐                       ▼
│  study_plans     │            ┌──────────────────┐
│──────────────────│            │  test_answers    │
│ id (PK,UUID)     │            │──────────────────│
│ user_id (FK)     │            │ id (PK,UUID)     │
│ subject_id (FK)  │            │ test_session_id  │
│ phase [basic/..] │            │ question_id (FK) │
│ progress 0-100   │            │ user_answer      │
│ total/completed  │            │ is_correct BOOL  │
└──────┬───────────┘            │ score / time_spent│
       │ 1:N                    └──────────────────┘
       ▼
┌──────────────────┐
│   plan_tasks     │
└──────────────────┘
       ▲
       │ 1:N
┌──────────────────┐       1:N        ┌──────────────────┐
│  subjects        │─────────────────<│  questions       │
│──────────────────│                  │──────────────────│
│ id (PK,UUID)     │                  │ id (PK,UUID)     │
│ code (UK)        │                  │ subject_id (FK)  │
│ name             │                  │ kp_id (FK)       │
│ category [enum]  │                  │ type [6 种枚举]  │
│ total_score      │                  │ difficulty       │
│ pass_score       │                  │ content TEXT     │
│ year             │                  │ options JSON     │
└──────┬───────────┘                  │ answer / analysis│
       │ 1:N                          │ correct/wrong cnt│
       ▼                              │ source / year    │
┌──────────────────┐                  └──────────────────┘
│ knowledge_points │
│──────────────────│         ┌──────────────────┐
│ id (PK,UUID)     │         │  error_questions │
│ subject_id (FK)  │         │──────────────────│
│ parent_id (自引) │         │ id (PK,UUID)     │
│ name / code      │<────────┤ question_id (FK) │
│ level 1-5        │  N:1    │ user_id (FK)     │
│ importance 1-5   │         │ wrong_answer     │
│ frequency        │         │ mastery_level 0-2│
│ weight           │         │ review_count     │
└──────────────────┘         │ last_reviewed_at │
       ▲ 1:N                 └────────┬─────────┘
       │                              │ 1:N
┌──────────────────┐                  ▼
│  user_solutions  │         ┌──────────────────┐
│──────────────────│         │  review_records  │
│ id (PK,UUID)     │         └──────────────────┘
│ user_id / q_id   │
│ content (LaTeX)  │
│ images JSON      │
│ is_correct BOOL  │
└──────────────────┘
```

### 6.2 核心表详细设计

#### 6.2.1 用户表 (users)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| `id` | CHAR(36) | PK, UUID | 用户唯一标识 |
| `email` | VARCHAR(255) | UK, NOT NULL, INDEX | 登录邮箱，全局唯一 |
| `password` | VARCHAR(255) | NOT NULL | pbkdf2_sha256 哈希值 |
| `nickname` | VARCHAR(100) | NULL | 用户昵称 |
| `avatar` | VARCHAR(500) | NULL | 头像 URL |
| `role` | ENUM | NOT NULL, DEFAULT 'student' | `student` / `teacher` / `admin` |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT true | 是否启用 (软禁用) |
| `is_verified` | BOOLEAN | NOT NULL, DEFAULT false | 邮箱是否验证 |
| `created_at` | DATETIME | NOT NULL | 创建时间 |
| `updated_at` | DATETIME | NOT NULL | 更新时间 (onupdate) |
| `last_login` | DATETIME | NULL | 最近登录时间 |
| `settings` | JSON | NOT NULL, DEFAULT `{}` | 个性化设置 (主题/通知/每日目标) |

#### 6.2.2 题目表 (questions)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| `id` | CHAR(36) | PK | 题目 ID |
| `subject_id` | CHAR(36) | FK → subjects, NOT NULL, INDEX | 所属科目 |
| `knowledge_point_id` | CHAR(36) | FK → knowledge_points, NULL, INDEX | 主知识点 |
| `type` | VARCHAR(50) | NOT NULL, INDEX | `single_choice` / `multiple_choice` / `true_false` / `blank` / `short_answer` / `essay` |
| `difficulty` | VARCHAR(20) | NOT NULL, DEFAULT 'medium', INDEX | `easy` / `medium` / `hard` |
| `content` | TEXT | NOT NULL | 题干 (支持 Markdown + LaTeX) |
| `options` | JSON | NULL | 选择题选项 `{"A":"...","B":"..."}`，判断题为 `{"A":"正确","B":"错误"}` |
| `answer` | TEXT | NOT NULL | 标准答案：单选 `"B"`，多选 `"A,B,C"`，判断 `"A"`，填空 `"答案"` |
| `analysis` | TEXT | NULL | 解析 (支持 Markdown) |
| `source` | VARCHAR(200) | NULL | 题目来源：`2024考研真题` / `XX题库扩充-2026` |
| `year` | INTEGER | NULL | 年份 |
| `correct_count` | INTEGER | NOT NULL, DEFAULT 0 | 历史答对次数 |
| `wrong_count` | INTEGER | NOT NULL, DEFAULT 0 | 历史答错次数 |
| `is_master` | BOOLEAN | NOT NULL, DEFAULT false | 是否为母题 (标记后优先抽取) |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT true | 是否启用 (软删除) |
| `created_at` / `updated_at` | DATETIME | NOT NULL | 时间戳 |

**计算属性**：
```python
@property
def accuracy_rate(self) -> float:
    """正确率 = 正确数 / (正确数 + 错误数)，用于排序/展示"""
    total = self.correct_count + self.wrong_count
    return 0.0 if total == 0 else self.correct_count / total
```

#### 6.2.3 测试会话表 (test_sessions)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| `id` | CHAR(36) | PK | 会话 ID |
| `user_id` | CHAR(36) | FK → users, NOT NULL, INDEX | 作答用户 |
| `subject_id` | CHAR(36) | FK → subjects, NOT NULL, INDEX | 主科目 |
| `subject_ids` | JSON | NOT NULL, DEFAULT `[]` | 多科目联考 ID 列表 `["id1","id2"]` |
| `subject_order` | JSON | NOT NULL, DEFAULT `[]` | 答题顺序 (科目间切换顺序) |
| `mode` | VARCHAR(20) | NOT NULL, DEFAULT 'practice' | `practice`(练习) / `exam`(模考) / `weak`(薄弱点专项) |
| `status` | VARCHAR(20) | NOT NULL, DEFAULT 'in_progress' | `in_progress` / `paused` / `completed` / `abandoned` |
| `title` | VARCHAR(200) | NULL | 测试标题 (如"2024 英语一真题") |
| `total_questions` | INTEGER | NOT NULL, DEFAULT 0 | 总题数 |
| `correct_count` / `wrong_count` / `blank_count` | INTEGER | NOT NULL, DEFAULT 0 | 分类统计 |
| `score` | FLOAT | NULL | 得分 (0-100) |
| `duration` | INTEGER | NULL | 耗时 (秒) |
| `started_at` / `submitted_at` | DATETIME | - | 开始/提交时间 |
| `config` | JSON | NOT NULL, DEFAULT `{}` | 测试配置：`{shuffle: true, timeLimit: 1800}` |

#### 6.2.4 知识点表 (knowledge_points)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| `id` | CHAR(36) | PK | 知识点 ID |
| `subject_id` | CHAR(36) | FK → subjects, NOT NULL, INDEX | 所属科目 |
| `name` | VARCHAR(200) | NOT NULL | 知识点名称 (如"一元函数微分学") |
| `code` | VARCHAR(50) | NULL | 知识点编码 (如"MATH-01-003") |
| `parent_id` | CHAR(36) | FK → self, NULL, INDEX | 父知识点 (树结构自引用) |
| `level` | INTEGER | NOT NULL, DEFAULT 1 | 层级：1=章 / 2=节 / 3=知识点 |
| `description` | TEXT | NULL | 描述 |
| `importance` | INTEGER | NOT NULL, DEFAULT 1 | 重要性 1-5 (用于薄弱点权重) |
| `frequency` | INTEGER | NOT NULL, DEFAULT 0 | 考频：历年出现次数 (薄弱点权重) |
| `weight` | INTEGER | NOT NULL, DEFAULT 100 | 权重百分比 (细调) |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT true | 是否启用 |

**树结构**：通过 `parent_id` 自引用构建 N 层知识点树，`WeakPointAnalyzer` 会聚合到最末级叶子节点。

#### 6.2.5 错题表 (error_questions)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| `id` | CHAR(36) | PK | 记录 ID |
| `user_id` | CHAR(36) | FK → users, NOT NULL, INDEX | 错题所属用户 |
| `question_id` | CHAR(36) | FK → questions, NOT NULL, INDEX | 错题题目 |
| `test_session_id` | CHAR(36) | FK → test_sessions, NULL | 来源测试会话 |
| `wrong_answer` | TEXT | NULL | 系统错误答案 (原始错误选项) |
| `user_answer` | TEXT | NULL | 用户实际作答 |
| `mastery_level` | INTEGER | NOT NULL, DEFAULT 0 | 掌握度：0=未掌握 / 1=学习中 / 2=已掌握 |
| `review_count` | INTEGER | NOT NULL, DEFAULT 0 | 复习次数 |
| `last_reviewed_at` | DATETIME | NULL | 最近复习时间 |
| `notes` | TEXT | NULL | 用户笔记 |
| `tags` | JSON | NOT NULL, DEFAULT `[]` | 用户自定义标签 `["高频","易错"]` |

**掌握度机制**：复习时若连续答对 N 次 (间隔复习算法)，mastery_level 自动升级；若答错则降级。

### 6.3 索引策略

```sql
-- 高频查询索引 (已在 Model 中通过 index=True 定义)
CREATE INDEX ix_questions_subject_type_diff ON questions(subject_id, type, difficulty);
CREATE INDEX ix_test_sessions_user_status ON test_sessions(user_id, status);
CREATE INDEX ix_error_questions_user_mastery ON error_questions(user_id, mastery_level);
CREATE INDEX ix_knowledge_points_subject_parent ON knowledge_points(subject_id, parent_id);

-- 唯一约束
ALTER TABLE users ADD CONSTRAINT uk_users_email UNIQUE(email);
ALTER TABLE subjects ADD CONSTRAINT uk_subjects_code UNIQUE(code);
```

---

## 7. 核心业务模块设计

### 7.1 刷题模块 (Practice / Test)

#### 7.1.1 随机抽题算法

```python
# GET /api/v1/questions/random?subject_id=&count=&difficulty=&kp_id=
async def get_random_questions(subject_id, count=10, difficulty=None, kp_id=None):
    """
    权重抽题策略：
    1. 过滤：subject_id 匹配 + is_active=True + (可选 difficulty/kp_id)
    2. 权重计算：
       - is_master 母题：×2.0
       - 正确率 < 40%：×1.5 (用户普遍易错，优先抽取)
       - 正确率 > 85%：×0.7 (太简单，降权)
       - frequency 考频：×(1 + frequency/10)
    3. 按权重带概率抽样 (不重复)
    4. 返回 count 道题
    """
```

#### 7.1.2 测试会话状态机

```
          start()                submit()               abandon()
[in_progress] ────→ [in_progress] ────────→ [completed]
      │                │                         │
      │                │ pause() / resume()      │ → 生成统计 → 加入错题
      │                ▼                         │
      │           [paused]                       │
      └─────────────────────────────────────────┘ → 不生成统计，丢弃
```

#### 7.1.3 判分规则

| 题型 | 判分方式 | 判分逻辑 |
|-----|---------|---------|
| 单选 / 判断 | 自动 | `norm_answer(user) == answer` → 满分，否则 0 |
| 多选 | 自动 | `set(user) == set(answer)` → 满分；漏选 → 50%；错选 → 0 (可配置) |
| 填空 | 自动 (精确/模糊) | 精确匹配 / 去空格 / 忽略大小写 / 模糊相似度 ≥ 0.9 |
| 简答 / 论述 | 学生自评 + 教师评 | 学生先自评分，教师可调整；或待接入 AI 评卷 |

### 7.2 错题本模块

```
测试判分 → 错题自动收录 (is_correct=False)
     ↓
用户复习流程：
┌─────────────────────────────────────────────────────┐
│  1. 进入错题本 (支持按科目/掌握度/标签筛选)            │
│  2. 选择"开始复习" → 基于 SM-2 间隔算法挑选复习队列    │
│  3. 每题作答 → 标记复习结果 (correct/wrong/partial)   │
│  4. 创建 ReviewRecord，更新 mastery_level             │
│     - correct: review_count++; mastery 升级           │
│     - wrong:   mastery 降级为 0                      │
│  5. 掌握度达到 2 (MASTERED) 后自动移出"待复习"池       │
│  6. (可选) 上传手写解答 UserSolution                   │
│     (LaTeX 公式 + 图片 + 自评 is_correct)             │
└─────────────────────────────────────────────────────┘
```

**间隔复习算法 (简化 SM-2)**：
```
下次复习间隔 = 上次间隔 × factor，其中：
  复习结果 correct  → factor = 2.0
  复习结果 partial  → factor = 1.2
  复习结果 wrong    → factor = 0.5 (重置为 1 天)
初始间隔：1 天
```

### 7.3 OCR 拍照搜题模块

```
用户拍照上传 (base64 / multipart)
       ↓
前端 tesseract.js 识别文字 (MVP，零后端)
  或 后端调用 PaddleOCR (生产，精度更高)
       ↓
【文本预处理】去噪 / 去换行 / 中文繁简转换
       ↓
【语义匹配】
  ├── MVP：分词 + TF-IDF / 编辑距离 + 正确率加权排序 (兜底)
  └── 进阶：Sentence-Transformers 向量 → pgvector 余弦相似度 (TODO)
       ↓
返回 Top-5 相似题目 (含相似度分数) → 用户点击跳转练习
```

### 7.4 爬虫模块

```
Celery Beat 定时触发 (或管理员手动 POST /crawler/scrape)
       ↓
CrawlerManager 根据 source 分发到对应 _crawl_xxx()
       ↓
Playwright / Scrapy / httpx 请求目标网站
       ↓
QuestionParser 解析 HTML → QuestionSpec
  (类型/难度/题干/选项/答案/解析 结构化抽取)
       ↓
Normalizer 规范化 (全角→半角 / 答案排序 / dict options)
       ↓
幂等检查 (content_hash 或归一化题干比对) → skip 重复
       ↓
POST /api/v1/admin/questions 批量入库
       ↓
CrawlerTask 记录状态 (pending/running/success/failed)
```

---

## 8. 规则引擎设计

**文件**：[analyzer.py](file:///d:/rep/kaoyan_test_platform/server/app/engine/analyzer.py)

### 8.1 WeakPointAnalyzer (薄弱点分析器)

#### 8.1.1 核心算法

```
输入：user_id, [subject_id], days=30
处理流程：
┌────────────────────────────────────────────────────────────┐
│ 1. 取数：TestAnswer (已完成会话) + UserSolution (自评解答)    │
│    JOIN TestSession WHERE user_id AND status=completed       │
└────────────────────────────────────────────────────────────┘
                          ↓
┌────────────────────────────────────────────────────────────┐
│ 2. 按知识点聚合：kp_id → {                                   │
│      total_attempts, correct_attempts, total_score          │
│    }                                                         │
│    (两类作答合并进同一统计，形成完整闭环)                      │
└────────────────────────────────────────────────────────────┘
                          ↓
┌────────────────────────────────────────────────────────────┐
│ 3. 过滤：total_attempts >= MIN_ATTEMPTS (2)  (样本过少跳过)  │
└────────────────────────────────────────────────────────────┘
                          ↓
┌────────────────────────────────────────────────────────────┐
│ 4. 计算正确率 accuracy = correct / total                    │
│    仅保留 accuracy < WEAK_THRESHOLD (0.6 = 60%) 的知识点     │
└────────────────────────────────────────────────────────────┘
                          ↓
┌────────────────────────────────────────────────────────────┐
│ 5. 计算 priority_score：                                     │
│    priority = (1 - accuracy)                                │  # 越薄弱权重越高
│             × exam_frequency_weight                         │  # 考频越高权重越高 (1.0~1.5)
│             × importance                                    │  # 知识点重要性 1-5
│             × 100                                           │
└────────────────────────────────────────────────────────────┘
                          ↓
┌────────────────────────────────────────────────────────────┐
│ 6. 输出诊断：按 priority_score 降序 → 分级建议               │
│    accuracy < 0.3 → "概念理解不清，需要系统学习基础知识"       │
│    accuracy < 0.5 → "基础薄弱，需要加强练习"                  │
│    accuracy < 0.6 → "部分掌握，需要针对薄弱点强化"            │
└────────────────────────────────────────────────────────────┘
```

#### 8.1.2 权重参数

```python
WEAK_THRESHOLD = 0.6           # 正确率低于 60% 判定为薄弱点
HIGH_FREQUENCY_WEIGHT = 1.5    # 高频考点权重基数
MIN_ATTEMPTS = 2               # 最小作答次数，防样本偏差
```

### 8.2 StudyPlanGenerator (学习计划生成器)

#### 8.2.1 三阶段复习配置

| 阶段 | key | 天数 | 每日任务 (小时) | 重点 |
|-----|-----|------|-----------------|------|
| 基础阶段 | `foundation` | 30 | review(1.5) + practice(1.0) + error_review(0.5) | 系统过知识点 + 基础题 |
| 强化阶段 | `reinforce` | 40 | review(1.0) + practice(1.5) + mock_test(0.5) | 重点强化 + 综合题 + 阶段测 |
| 冲刺阶段 | `sprint` | 20 | review(1.0) + practice(1.0) + mock_test(1.0) | 高频考点速记 + 真题 + 模考 |

#### 8.2.2 时间分配算法

```
总可用时间 = total_days × daily_study_hours

总优先级 = Σ(weak_points[i].priority_score)

每个薄弱点分配时间 =
    总可用时间 × (priority_score[i] / 总优先级)
```

薄弱点越严重 (priority_score 越高)，分配的总复习时间越多。

#### 8.2.3 每日任务生成

```
for day in 1..total_days:
    for task_config in 阶段每日任务模板:
        target_kp = weak_points[(day-1) % len(weak_points)].kp_id
        生成 PlanTask:
            day_index = day
            type = task_config.type (review/practice/...)
            hours = task_config.hours
            description = task_config.description
            knowledge_point_id = target_kp
            status = pending
```

**轮转策略**：每天按优先级轮转选择知识点，确保高优先级被覆盖次数更多。

#### 8.2.4 里程碑 (Milestones)

每个阶段自动生成 3 个里程碑节点 (可配置)，用于阶段验收：
- 基础：第 7 天 / 第 15 天 / 第 30 天
- 强化：第 10 天 / 第 25 天 / 第 40 天
- 冲刺：第 7 天 / 第 14 天 / 第 20 天

---

## 9. API 接口设计

所有接口前缀：`/api/v1`，统一返回 JSON。

### 9.1 认证模块 (auth)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/auth/register` | 否 | 用户注册 `{email, password, nickname?}` |
| POST | `/auth/login` | 否 | 用户登录 `{email, password}` → `{access_token, token_type, user}` |

### 9.2 用户模块 (user)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/users/me` | 登录 | 获取当前用户信息 |
| PUT | `/users/me` | 登录 | 更新当前用户资料 (昵称/头像) |
| PATCH | `/users/password` | 登录 | 修改密码 |
| PUT | `/users/settings` | 登录 | 更新个性化设置 JSON |

### 9.3 科目模块 (subjects)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/subjects` | 公开 | 获取所有启用科目列表 |
| GET | `/subjects/{id}` | 公开 | 获取科目详情 (含考试结构) |
| GET | `/subjects/{id}/knowledge-points` | 公开 | 获取该科目知识点树 |
| POST | `/subjects/selection` | 登录 | 保存用户科目选择 (政治/英语几/数学几/专业课) |
| GET | `/subjects/selection` | 登录 | 获取当前用户科目选择 |

### 9.4 题目模块 (questions)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/questions/random` | 公开 | 随机抽题 `?subject_id=&count=&difficulty=&kp_id=` |
| GET | `/questions/{id}` | 公开 | 获取单题详情 |
| GET | `/questions/stats` | 公开 | 题库统计 `{total, by_type, by_difficulty, by_subject}` |
| GET | `/questions/count` | 公开 | 各科目题目计数 (仅 `is_active=1`) |
| GET | `/knowledge-points/{id}/questions` | 公开 | 获取某知识点下题目列表 |

### 9.5 测试模块 (tests)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/tests/sessions/start` | 登录 | 开始测试 `{subject_ids, mode, count, time_limit}` |
| POST | `/tests/sessions/{id}/answer` | 登录 | 提交单题答案 |
| POST | `/tests/sessions/{id}/submit` | 登录 | 结束测试 → 自动判分 + 统计 |
| GET | `/tests/sessions/{id}` | 登录 | 获取测试会话详情 (含答案) |
| GET | `/tests/sessions` | 登录 | 分页查询历史会话列表 |

### 9.6 学习计划模块 (study-plans)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/study-plans/generate` | 登录 | 生成学习计划 `{phase, total_days, daily_hours, target_score}` |
| GET | `/study-plans/active` | 登录 | 获取当前活跃的学习计划 (含任务列表) |
| PUT | `/study-plans/{id}/tasks/{taskId}` | 登录 | 更新任务状态 (标记完成/实际用时/备注) |
| GET | `/study-plans/weak-points` | 登录 | 获取薄弱点分析结果 (调用 WeakPointAnalyzer) |
| POST | `/study-plans/{id}/progress` | 登录 | 手动刷新计划进度 |

### 9.7 错题本模块 (error-questions)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/error-questions` | 登录 | 错题列表 `?subject_id=&mastery=&tag=&page=&size=` |
| POST | `/error-questions/{id}/review` | 登录 | 标记复习结果，更新掌握度 |
| PATCH | `/error-questions/{id}` | 登录 | 更新笔记/标签 |
| POST | `/error-questions/{id}/solution` | 登录 | 上传手写解答 (LaTeX + 图片 + 自评) |
| GET | `/error-questions/export` | 登录 | 导出错题本 (PDF/Markdown) |

### 9.8 仪表盘模块 (dashboard)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/dashboard/overview` | 登录 | 总览：总题数/正确率/学习时长/连续打卡天数 |
| GET | `/dashboard/progress` | 登录 | 进度趋势：近 30 天每日正确率/做题数 |
| GET | `/dashboard/weak-points` | 登录 | 薄弱知识点 Top-N + 分级诊断 |
| GET | `/dashboard/subject-scores` | 登录 | 各科目雷达图 (掌握度/正确率/进度) |

### 9.9 OCR 模块 (ocr)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/ocr/recognize` | 登录 | 图片 OCR 识别 (multipart 上传) |
| POST | `/ocr/capture-search` | 登录 | 拍照搜题：base64 图片 → Top-5 相似题目 |

### 9.10 爬虫模块 (crawler)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/crawler/scrape` | 管理员 | 触发爬虫 `{source?}` |
| GET | `/crawler/tasks` | 管理员 | 查询爬虫任务状态列表 |
| GET | `/crawler/tasks/{id}` | 管理员 | 查询单个爬虫任务详情 |

### 9.11 管理模块 (admin)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| GET | `/admin/questions` | 管理员 | 分页题目列表 `{skip, limit, subject_id, type}` |
| POST | `/admin/questions` | 管理员 | 新增单题 |
| POST | `/admin/seed-questions` | 管理员 | 批量 seed 内置题 (dev-only，**无幂等** 慎用) |
| POST | `/admin/import-questions` | 管理员 | 批量导入 (Excel/JSON) |
| GET | `/admin/users` | 管理员 | 用户列表 |
| PATCH | `/admin/users/{id}/role` | 管理员 | 修改用户角色 |
| GET | `/admin/stats` | 管理员 | 运营统计 (DAU/新增用户/题库增长) |

### 9.12 上传模块 (upload)

| 方法 | 路径 | 鉴权 | 说明 |
|-----|------|------|------|
| POST | `/upload/image` | 登录 | 上传图片 → 返回可访问 URL `/uploads/<uuid>.<ext>` |

### 9.13 统一响应格式

```json
// 成功
{
  "code": 0,
  "message": "success",
  "data": { ... },
  "timestamp": 1723456789
}

// 失败
{
  "code": 40001,
  "message": "邮箱已注册",
  "detail": "邮箱 alice@example.com 已存在",
  "timestamp": 1723456789
}

// 分页列表
{
  "code": 0,
  "data": {
    "list": [ ... ],
    "total": 433,
    "page": 1,
    "size": 20
  }
}
```

> 注：当前 FastAPI 自动序列化，部分接口尚未统一包装格式，后续建议引入统一 `ResponseSchema` 中间件。

---

## 10. 部署架构

### 10.1 Docker Compose 编排 (单节点生产)

**文件**：[docker-compose.yml](file:///d:/rep/kaoyan_test_platform/docker-compose.yml)

```
┌────────────────────────────────────────────────────────────┐
│                        Docker Host                           │
│                                                              │
│  ┌───────────────┐ 5432    ┌───────────────┐ 6379           │
│  │  PostgreSQL   │◄────────│  FastAPI API  │────────► Redis │
│  │  (持久化卷)    │  pg     │  :8000 (uvicorn)│   redis:6379 │
│  └───────────────┘  驱动    └───────┬───────┘               │
│                                     │                       │
│                       ┌─────────────┼─────────────┐         │
│                       ▼             ▼             ▼         │
│              ┌─────────────┐ ┌─────────────┐ ┌───────────┐ │
│              │ Celery Worker│ │ Celery Beat │ │  Uploads  │ │
│              │ concurrency=4│ │  定时调度   │ │   Volume  │ │
│              └─────────────┘ └─────────────┘ └───────────┘ │
│                                                              │
│  ★ 建议前置 Nginx / Traefik (SSL终止/限流/静态资源缓存)      │
└────────────────────────────────────────────────────────────┘
```

### 10.2 容器清单

| 服务 | 镜像 | 端口 | 健康检查 | 依赖 |
|-----|------|------|---------|------|
| **postgres** | `postgres:16-alpine` | 5432:5432 | `pg_isready -U kaoyan` | — |
| **redis** | `redis:7-alpine` | 6379:6379 | `redis-cli -a <pwd> ping` | — |
| **api** | `./server/Dockerfile` 自建 | 8000:8000 | — | postgres ✓, redis ✓ |
| **celery_worker** | 同 api 镜像 | — | — | postgres, redis |
| **celery_beat** | 同 api 镜像 | — | — | postgres, redis |

### 10.3 本地开发模式 (零 Docker)

```
后端：
  server/.env:
    DATABASE_URL=sqlite+aiosqlite:///./kaoyan_dev.db   # 覆盖为 SQLite
  启动：uvicorn app.main:app --reload --port 8000

前端：
  VITE_API_BASE_URL=http://localhost:8000/api/v1
  启动：npm run dev  (Vite :5173)
```

**优点**：无需安装 PostgreSQL / Redis / Docker，Python 3.11 + Node 18 即可启动。

### 10.4 推荐生产增强

| 组件 | 推荐方案 | 说明 |
|-----|---------|------|
| **反向代理** | Nginx / Traefik | SSL 终止、限流、gzip 压缩、静态资源缓存 |
| **CDN** | Cloudflare / 阿里云 CDN | 前端资源 + /uploads 图片缓存 |
| **数据库** | 托管 PostgreSQL (RDS/Azure) | 自动备份、只读副本、高可用 |
| **Redis** | 托管 Redis (ElastiCache) | 主从复制、持久化、监控 |
| **监控** | Prometheus + Grafana | /metrics 端点、慢查询、错误率 |
| **日志** | ELK / Loki | 结构化日志聚合、Trace ID 追踪 |
| **CI/CD** | GitHub Actions / GitLab CI | 自动构建 Docker 镜像 → 部署 |

---

## 11. 安全设计

### 11.1 认证与授权

| 环节 | 方案 | 说明 |
|-----|------|------|
| **密码存储** | `pbkdf2_sha256` (passlib) | 加盐 + 10000 轮迭代，不可逆 |
| **登录认证** | JWT (HS256) | `sub=user_id`，有效期 24h；前端 localStorage 存储 |
| **Token 传输** | HTTP Header `Authorization: Bearer <token>` | 严禁放入 URL/Cookie（避免 CSRF） |
| **权限分级** | 3 级依赖注入 | `get_current_user` → `get_current_active_user` → `get_current_admin_user` |
| **401 处理** | 前端响应拦截器 | 自动清理本地登录态 + 跳转 /login |

### 11.2 输入校验

| 环节 | 方案 | 说明 |
|-----|------|------|
| **请求参数** | Pydantic Schema | 严格类型校验、字符串长度、email 格式、枚举值范围 |
| **SQL 注入** | SQLAlchemy ORM 参数化查询 | 所有查询使用 ORM 方法，严禁字符串拼接 SQL |
| **XSS 防护** | React 自动转义 + DOMPurify | Markdown 渲染前过滤危险 HTML 标签 |
| **文件上传** | 白名单扩展名 + MIME 校验 + 文件大小限制 | 仅允许 `jpg/png/pdf`，单文件 ≤ 10MB |
| **CORS** | 白名单 Origins (逗号分隔) | 生产环境收紧为具体域名，禁止 `*` |

### 11.3 速率限制 (待实现)

```
建议引入 slowapi：
- /auth/login: 5 次/分钟/IP    (防暴力破解)
- /auth/register: 3 次/分钟/IP (防垃圾注册)
- /questions/random: 60 次/分钟 (防刷接口)
- 全局: 1000 次/分钟/IP
```

### 11.4 敏感数据保护

```
# .env 中以下变量必须外部注入，严禁 commit：
JWT_SECRET_KEY        # 用 openssl rand -hex 32 生成
DATABASE_URL          # 含数据库密码
REDIS_URL             # 含 Redis 密码
SMTP_PASSWORD         # 邮箱密码
```

### 11.5 审计日志 (待实现)

- 登录/登出日志 (IP / UA / 时间 / 成功失败)
- 管理员操作日志 (新增/修改/删除题目，用户角色变更)
- 敏感操作二次确认 (批量删除、导出错题本)

---

## 12. 运维与监控

### 12.1 健康检查

```
GET /            → {name, version, status, docs}   # 根端点
GET /health      → {"status": "healthy"}            # Docker/K8s 探针
```

Docker Compose 中 Postgres/Redis 已配置 healthcheck，API 依赖其 `service_healthy` 启动。

### 12.2 日志规范

**后端 (Loguru)**：
```python
# 结构化日志格式：时间 | 级别 | 模块 | 消息
logger = logger.configure(
    format="{time:YYYY-MM-DD HH:mm:ss} | {level: <8} | {name}:{function}:{line} | {message}"
)
# 生产环境输出到 app.log，按 100MB 轮转，保留 30 天
```

**前端 (logger.ts)**：
- Development：Console 全量 (debug/info/warn/error)
- Production：仅 warn/error 上报到 Sentry (待接入)

### 12.3 运维脚本清单

| 脚本 | 用途 | 命令示例 |
|-----|------|---------|
| `init_question_bank.py` | 首次初始化题库 seed | `python scripts/init_question_bank.py` |
| `expand_specialized_banks.py` | 专业课题库扩充 (幂等) | `python scripts/expand_specialized_banks.py --dry-run` |
| `qa_question_bank.py` | 题库质检 + 去重 + 规范化 | `python scripts/qa_question_bank.py scan --subject computer_408` |
| `import_mock_papers.py` | 模拟试卷批量导入 | `python scripts/import_mock_papers.py --file mock.xlsx` |
| `cleanup_questions.py` | 清理无效题目数据 | `python scripts/cleanup_questions.py` |
| Alembic 迁移 | 数据库 Schema 变更 | `alembic revision --autogenerate -m "xxx"` → `alembic upgrade head` |

### 12.4 数据备份策略

```
├── PostgreSQL (生产)
│   ├── 每日全量备份 (pg_dump) → 保留 30 天
│   └── WAL 归档 → PITR 时间点恢复
│
├── SQLite (开发)
│   └── BankRepo.backup() 写库前自动复制 .bak-<ts>
│
└── Uploads 目录
    └── 每日同步到对象存储 (OSS/S3) → 保留 90 天
```

---

## 13. 扩展性设计

### 13.1 新增题型

```
Step 1: server/app/models/question.py
  - QuestionType 枚举新增值 (如 "CALCULATION")
  - Question 模型如有特殊字段可 JSON 存储 (或新增列)

Step 2: server/app/schemas/question.py
  - QuestionCreate / QuestionResponse 对应更新

Step 3: server/app/api/v1/questions.py
  - 抽题/判分逻辑对应 case

Step 4: client/src/pages/PracticePage.tsx
  - 题型渲染组件 + 作答交互组件 (支持数学公式输入 / 代码块)

Step 5: 前端判分逻辑 (客观题自动 / 主观题自评)
```

### 13.2 新增爬虫源

```
Step 1: server/app/services/crawler_manager.py
  - SOURCES 配置新增 (name, url, parser, schedule)
  - 实现 _crawl_{name}() 方法 (httpx/Playwright)

Step 2: server/app/services/question_parser.py
  - 新增解析规则 (HTML → QuestionSpec)

Step 3: server/app/tasks/crawler_tasks.py
  - 注册 Celery 任务 + Beat cron 表达式

Step 4: QA 验证：qa_question_bank.py scan → 人工复核
```

### 13.3 水平扩展路径

```
单体应用 (当前)
    ↓
├─ 前端部署到 CDN (静态资源分离)
├─ API 多实例 + 负载均衡 (Nginx upstream)
├─ PostgreSQL 主从 + 只读副本 (读查询走副本)
├─ Redis 集群 (缓存 + Broker 分离)
└─ Celery Worker 水平扩容 (concurrency × 实例数)
    ↓
微服务拆分 (按需)：
  ├─ Question Service   (题库 CRUD / 抽题 / 搜索)
  ├─ Exam Service       (测试会话 / 判分 / 统计)
  ├─ User Service       (认证 / 用户 / 权限)
  ├─ Plan Engine        (薄弱点 / 学习计划 / 推荐)
  ├─ OCR Service        (独立部署 PaddleOCR)
  └─ Crawler Service    (独立部署 Playwright 集群)
```

### 13.4 推荐的演进里程碑

| 阶段 | 并发用户 | 架构形态 | 关键改造 |
|-----|---------|---------|---------|
| **MVP / 内测** | < 500 | Docker Compose 单节点 | 当前架构直接使用 |
| **公测 / 万级 DAU** | 500-5k | 多 API 实例 + 托管 PG/Redis | Nginx 负载均衡 + 只读副本 |
| **正式运营 / 十万级 DAU** | 5k-50k | 微服务化 + K8s | 服务拆分 + Service Mesh + 全链路监控 |
| **大规模 / 百万级 DAU** | > 50k | 异地多活 + 多级缓存 | 分库分表 + CDN 边缘计算 + LLM 推荐 |

---

## 附录 A：代码索引

| 模块 | 关键文件 |
|-----|---------|
| 应用入口 | [main.py](file:///d:/rep/kaoyan_test_platform/server/app/main.py) |
| 配置 | [config.py](file:///d:/rep/kaoyan_test_platform/server/app/core/config.py) |
| 数据库 | [database.py](file:///d:/rep/kaoyan_test_platform/server/app/core/database.py) |
| 安全 | [security.py](file:///d:/rep/kaoyan_test_platform/server/app/core/security.py) |
| 路由聚合 | [router.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/router.py) |
| 规则引擎 | [analyzer.py](file:///d:/rep/kaoyan_test_platform/server/app/engine/analyzer.py) |
| 用户模型 | [user.py](file:///d:/rep/kaoyan_test_platform/server/app/models/user.py) |
| 题目模型 | [question.py](file:///d:/rep/kaoyan_test_platform/server/app/models/question.py) |
| 测试模型 | [test.py](file:///d:/rep/kaoyan_test_platform/server/app/models/test.py) |
| 科目模型 | [subject.py](file:///d:/rep/kaoyan_test_platform/server/app/models/subject.py) |
| 学习计划模型 | [study_plan.py](file:///d:/rep/kaoyan_test_platform/server/app/models/study_plan.py) |
| 错题模型 | [error_question.py](file:///d:/rep/kaoyan_test_platform/server/app/models/error_question.py) |
| 前端路由 | [App.tsx](file:///d:/rep/kaoyan_test_platform/client/src/App.tsx) |
| 前端状态 | [authStore.ts](file:///d:/rep/kaoyan_test_platform/client/src/stores/authStore.ts) |
| 前端 HTTP | [api.ts](file:///d:/rep/kaoyan_test_platform/client/src/services/api.ts) |
| Docker 编排 | [docker-compose.yml](file:///d:/rep/kaoyan_test_platform/docker-compose.yml) |
| 类图 | [class-diagram.mermaid](file:///d:/rep/kaoyan_test_platform/docs/class-diagram.mermaid) |
| 时序图 | [sequence-diagram.mermaid](file:///d:/rep/kaoyan_test_platform/docs/sequence-diagram.mermaid) |
| 系统设计 | [system_design.md](file:///d:/rep/kaoyan_test_platform/docs/system_design.md) |

## 附录 B：数据格式约定

| 字段 | 格式 | 示例 |
|-----|------|------|
| `options` | `Dict[str, str]` | `{"A":"选项1","B":"选项2"}` |
| 单选 `answer` | 单个大写字母 | `"B"` |
| 多选 `answer` | 大写字母 + 半角逗号 + 升序 | `"A,B,C"` |
| 判断 `answer` | `"A"`=正确 / `"B"`=错误 | `"A"` |
| `type` | 小写枚举 | `single_choice` / `multiple_choice` / `true_false` / `blank` / `short_answer` / `essay` |
| `difficulty` | 小写枚举 | `easy` / `medium` / `hard` |
| `source` | 规范描述 | `法学基础题库扩充-2026` |
| JWT 响应 | `{access_token, token_type, user}` | 字段名 `access_token`，非嵌套 data.token |

---

> 本文档为考研测试平台架构 v1.0，与代码库 `commit HEAD` 同步。任何架构调整请同步更新本文档。
