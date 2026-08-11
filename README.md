# 考研测试平台

基于 FastAPI + React 的智能考研复习平台

## 功能特性

- 📝 **题库管理**：支持 7 种题型（单选/多选/判断/填空/简答/计算/案例分析）
- 📸 **拍照搜题**：OCR 识别 + 语义匹配，拍照上传即时搜索相似题目
- 🎯 **薄弱点分析**：基于正确率和知识点权重智能诊断薄弱环节
- 📅 **学习计划**：三阶段复习方案（基础 30 天 / 强化 40 天 / 冲刺 20 天）
- 🔄 **实时更新**：爬虫自动采集真题/模拟题，题库持续扩充
- 📊 **数据可视化**：Recharts 图表展示学习进度和掌握情况

## 开发与部署说明

- **本地开发（默认）**：项目根目录的 `server/.env` 已将 `DATABASE_URL` 覆盖为 SQLite（`sqlite+aiosqlite:///...`），因此**无需 PostgreSQL / Redis / Celery 即可直接启动后端**。启动命令见下方「快速开始」。
- **集成 / 生产环境**：`docker-compose.yml` 提供完整的 PostgreSQL 16 + Redis 7 + Celery Worker/Beat 编排（含 pgvector 向量搜索、OCR、爬虫定时任务所需中间件）。将 `DATABASE_URL` / `REDIS_URL` / `CELERY_BROKER_URL` 指向容器服务即可切换。
- **部分高级特性为脚手架 / TODO**：拍照搜题的「语义匹配」当前为文本相似度兜底（`app/services/ocr_service.py` 中 `TODO`），爬虫入库与定时报告推送在 `tasks/crawler_tasks.py` 中留有 TODO。核心刷题 / 练习 / 模考 / 错题本 / 学习计划 / 后台管理均已可用。
- **认证响应**：`POST /api/v1/auth/login` 与 `/register` 返回 `{ access_token, token_type, user }`（即 `access_token` 字段，非 `{data:{token}}`）。

### 后台管理 API

| 模块 | 接口 | 说明 |
|------|------|------|
| **管理** | `GET /api/v1/admin/questions` | 分页列出全部题目（参数 `skip/limit/subject_id/type`，返回 `{data, total}`），需 ADMIN 角色 |

## 技术栈

### 后端
- **框架**：FastAPI 0.109 + Python 3.11
- **数据库**：PostgreSQL 15 + pgvector（向量搜索）
- **缓存**：Redis 7
- **ORM**：SQLAlchemy 2.x（异步）
- **任务队列**：Celery + Celery Beat
- **OCR**：PaddleOCR / tesseract.js

### 前端
- **框架**：React 18 + TypeScript
- **构建**：Vite 5
- **UI**：MUI 5 + Tailwind CSS
- **状态**：Zustand
- **图表**：Recharts

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/your-repo/kaoyan-test-platform.git
cd kaoyan-test-platform
```

### 2. 启动基础设施（Docker）

```bash
docker-compose up -d
```

### 3. 安装后端依赖

```bash
cd server
pip install -r requirements.txt
```

### 4. 初始化数据库

```bash
# 运行数据库迁移
alembic upgrade head

# 初始化题库数据
python scripts/init_question_bank.py
```

### 5. 启动后端服务

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 6. 安装前端依赖并启动

```bash
cd client
npm install
npm run dev
```

### 7. 访问应用

打开浏览器访问 http://localhost:5173

## API 文档

启动服务后访问：
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## 项目结构

```
kaoyan_test_platform/
├── client/                    # 前端
│   ├── src/
│   │   ├── components/       # 通用组件
│   │   ├── pages/            # 页面组件
│   │   ├── services/         # API 服务
│   │   ├── stores/           # Zustand 状态
│   │   └── utils/             # 工具函数
│   └── package.json
│
├── server/                    # 后端
│   ├── app/
│   │   ├── api/v1/           # API 路由
│   │   ├── core/             # 核心配置
│   │   ├── engine/           # 规则引擎
│   │   ├── models/           # 数据模型
│   │   ├── schemas/          # Pydantic Schema
│   │   ├── services/         # 业务服务
│   │   └── tasks/            # Celery 任务
│   ├── alembic/              # 数据库迁移
│   ├── scripts/              # 脚本工具
│   └── requirements.txt
│
├── docker-compose.yml
└── README.md
```

## 核心 API

| 模块 | 接口 | 说明 |
|------|------|------|
| **认证** | `POST /api/v1/auth/register` | 用户注册 |
| | `POST /api/v1/auth/login` | 用户登录 |
| **科目** | `GET /api/v1/subjects` | 获取科目列表 |
| | `POST /api/v1/subjects/selection` | 保存科目选择 |
| **题目** | `GET /api/v1/questions` | 获取题目列表 |
| | `POST /api/v1/questions/random` | 随机抽题 |
| **测试** | `POST /api/v1/tests/sessions/start` | 开始测试 |
| | `POST /api/v1/tests/sessions/{id}/submit` | 提交测试 |
| **计划** | `POST /api/v1/study-plans/generate` | 生成学习计划 |
| | `GET /api/v1/study-plans/active` | 获取当前计划 |
| **爬虫** | `POST /api/v1/crawler/scrape` | 运行爬虫（全部或指定 source） |
| | `GET /api/v1/crawler/tasks` | 获取爬虫任务状态 |
| **OCR** | `POST /api/v1/ocr/recognize` | 图片识别（上传文件） |
| | `POST /api/v1/ocr/capture-search` | 拍照搜题（base64） |

## 开发指南

### 添加新题目类型

1. 在 `app/models/question.py` 中添加新的 QuestionType 枚举值
2. 更新 `Question` 模型添加对应字段
3. 在前端 `PracticePage.tsx` 中添加题型渲染逻辑

### 自定义爬虫

1. 在 `app/services/crawler_manager.py` 中添加爬虫配置
2. 实现 `_crawl_{name}` 方法
3. 在 `app/services/question_parser.py` 中添加解析逻辑

### 配置 OCR

MVP 阶段使用前端 tesseract.js（零配置）：
```typescript
// client/src/utils/ocr.ts
import Tesseract from 'tesseract.js'
```

生产环境使用 PaddleOCR：
```bash
docker run -p 8001:8000 paddlepaddle/paddleocr
```

## 环境变量

```env
# 数据库
DATABASE_URL=postgresql+asyncpg://kaoyan:kaoyan2026@localhost:5432/kaoyan_db

# Redis
REDIS_URL=redis://:kaoyan2026@localhost:6379/0

# JWT
SECRET_KEY=your-secret-key-here
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# PaddleOCR
PADDLEOCR_URL=http://localhost:8001/predict
```

## 测试账号

| 账号 | 密码 | 角色 | 说明 |
|------|------|------|------|
| alice@example.com | Alice123456 | student | 普通学生，初始账号 |
| admin@test.com | Admin123456 | ADMIN | 管理员，可访问 /admin/* 端点 |

> admin 账号需通过注册后手动改库方式创建（auth/register 不接受 role 参数）：
> ```python
> # 注册后直接改 role
> asyncio.run(set_role_to_admin("admin@test.com"))
> ```
> 或使用 `python3 _make_admin.py`（位于 server/ 目录，仅开发环境使用）。

## 许可证

MIT License
