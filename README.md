# 考研刷题平台 (kaoyan_test_platform)

智能考研复习 / 刷题平台：题库练习、薄弱点诊断、个性化学习计划、错题本、拍照搜题（OCR）与完整的后台管理。

## ✨ 功能特性

- 📝 **题库练习**：6 种题型（单选 / 多选 / 判断 / 填空 / 简答 / 论述），按科目、题型、知识点组卷练习与模考。
- ✍️ **富文本答题**：答题栏基于 Quill.js，支持 **KaTeX 公式** 与图片上传，简答 / 论述题可富文本作答。
- 📸 **拍照搜题（OCR）**：图片识别 + 语义匹配，拍照上传即时搜索相似题目（语义匹配当前为文本相似度兜底）。
- 🎯 **薄弱点分析**：基于正确率与知识点权重智能诊断薄弱环节。
- 📅 **学习计划**：按本次测试科目生成三阶段复习方案（基础 / 强化 / 冲刺），含每日任务与里程碑。
- 🔄 **题库扩充**：爬虫自动采集真题 / 模拟题（脚手架 + TODO），题库持续扩充。
- 🛠️ **后台管理**：左侧菜单式管理后台（`/admin`），包含：
  - 仪表盘统计（用户 / 题目 / 科目 / 测试 / 计划）
  - 用户、科目、题目、知识点的增删改查（CRUD）
  - **Excel / CSV 批量导入题库**（模板下载 → 预览 → 导入）
  - **AI 从内容生成题目**（基于输入文本自动生成题目并入库）
  - 知识点复核与题目管理分页
- 📊 **数据可视化**：Recharts 图表展示学习进度与掌握情况。
- 📚 **错题本**：自动归集答错题目，支持复习与导出。

## 🧱 技术栈

### 后端
- FastAPI 0.109 + Python 3.11+
- SQLAlchemy 2.x（异步 ORM）
- 默认 **SQLite**（`server/.env` 已配置 `DATABASE_URL=sqlite+aiosqlite:///...`），**本地开发无需 PostgreSQL / Redis / Celery 即可启动**
- 生产 / 集成：PostgreSQL + pgvector（向量搜索）、Redis 7、Celery + Celery Beat（由 `docker-compose.yml` 编排）
- 认证：python-jose（JWT）
- 题库导入：OpenPyXL（Excel / CSV）
- OCR：PaddleOCR / tesseract.js

### 前端
- React 18 + TypeScript
- Vite 5
- MUI 5 + Tailwind CSS
- 状态管理：Zustand
- 图表：Recharts
- 富文本编辑器：Quill（react-quill-new）+ KaTeX
- HTTP：Axios（统一 `Authorization: Bearer` 注入）

## 🚀 快速开始

### 方式一：一键启动（Windows）

```bat
kaoyan_manage.bat          # 启动后端(8000) + 前端(5173)
kaoyan_manage.bat stop     # 停止
kaoyan_manage.bat restart  # 重启
```

### 方式二：手动启动

```bash
# 1. 后端（默认 SQLite，无需数据库服务）
cd server
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# 2. 前端
cd client
npm install
npm run dev
```

打开 http://localhost:5173

> 本地开发默认使用 SQLite（`server/.env` 已覆盖 `DATABASE_URL`），无需启动 Docker。
> 完整生产环境（PostgreSQL + Redis + Celery + OCR + 爬虫）见 `docker-compose.yml`，将 `DATABASE_URL` / `REDIS_URL` / `CELERY_BROKER_URL` 指向容器服务即可切换。

### 初始化题库（可选）

```bash
cd server
python scripts/init_question_bank.py   # 初始化真题题库
```

## 🔑 后台管理

访问 http://localhost:5173/admin ，使用管理员账号登录。

| 功能 | 说明 |
|------|------|
| 仪表盘 | 用户 / 题目 / 科目 / 测试 / 计划 统计 |
| 用户管理 | 用户增删改查 |
| 题目管理 | 题目分页、增删改查、详情查看 |
| 科目管理 | 科目增删改查 |
| 知识点管理 | 知识点复核、分页、添加题目 |
| 题库导入 | Excel / CSV 批量导入（模板下载 / 预览 / 导入）+ AI 从内容生成题目 |

## 📡 API 概览

基础路径：`/api/v1`

| 模块 | 接口 | 说明 |
|------|------|------|
| 认证 | `POST /auth/register`、`POST /auth/login` | 登录返回 `{ access_token, token_type, user }` |
| 科目 | `GET /subjects` | 科目列表 |
| 题目 | `GET /questions`、`POST /questions/random` | 题目列表 / 随机抽题 |
| 测试 | `POST /tests/sessions/start`、`POST /tests/sessions/{id}/submit` | 开始 / 提交测试 |
| 计划 | `POST /study-plans/generate`、`GET /study-plans/active` | 生成 / 获取计划 |
| 爬虫 | `POST /crawler/scrape`、`GET /crawler/tasks` | 运行 / 查询爬虫 |
| OCR | `POST /ocr/recognize`、`POST /ocr/capture-search` | 图片识别 / 拍照搜题 |
| 上传 | `POST /solutions/upload` | 富文本答案图片上传（返回 `/uploads/...`） |
| 后台统计 | `GET /admin/stats`、`GET /admin/users`、`GET /admin/questions` | 统计 / 用户 / 题目（均需 ADMIN） |
| 后台 CRUD | `POST/PATCH/DELETE /admin/users\|subjects\|questions` | 用户 / 科目 / 题目 增删改查 |
| 题库导入 | `POST /admin/questions/preview`、`POST /admin/questions/import`、`GET /admin/questions/template` | 预览 / 导入 / 模板 |
| AI 生成 | `POST /admin/questions/generate` | 从内容生成题目 |

> 启动后访问 http://localhost:8000/docs （Swagger）与 http://localhost:8000/redoc （ReDoc）。

## 📁 项目结构

```
kaoyan_test_platform/
├── client/                 # 前端 (React + Vite + TS + MUI)
│   └── src/
│       ├── components/     # 通用组件（含 QuillEditor / RichText / HtmlContent）
│       ├── pages/          # 页面（首页/答题/结果/错题本/后台/登录）
│       ├── services/       # API 服务层
│       ├── stores/         # Zustand 状态
│       └── utils/          # 工具
├── server/                 # 后端 (FastAPI)
│   ├── app/
│   │   ├── api/v1/         # 路由（auth/users/subjects/questions/tests/study_plans/ocr/crawler/error_questions/admin/upload/knowledge_points）
│   │   ├── core/           # 配置 / 安全
│   │   ├── engine/         # 规则引擎（薄弱点分析 / 学习计划生成）
│   │   ├── models/         # 数据模型
│   │   ├── schemas/        # Pydantic
│   │   ├── services/       # 业务服务（OCR / 题目生成 / 爬虫）
│   │   └── tasks/          # Celery 任务
│   ├── scripts/            # 脚本（init_question_bank 等）
│   ├── alembic/            # 迁移
│   └── requirements.txt
├── docker-compose.yml      # PostgreSQL + Redis + Celery 编排
├── kaoyan_manage.bat       # 一键启停（Windows）
└── README.md
```

## 🛠️ 开发指南

- **添加题型**：在 `server/app/models/question.py` 的 `QuestionType` 增加枚举，并同步前端 `PracticePage.tsx` 渲染与 `client/src/components/QuillEditor.tsx` 的题型白名单。
- **自定义爬虫**：`server/app/services/crawler_manager.py` + `question_parser.py`。
- **OCR**：MVP 用前端 tesseract.js；生产用 PaddleOCR 容器。

## 🔐 环境变量（server/.env）

```env
DATABASE_URL=sqlite+aiosqlite:///./kaoyan_dev.db   # 本地默认
# 生产：postgresql+asyncpg://kaoyan:kaoyan2026@localhost:5432/kaoyan_db
REDIS_URL=redis://:kaoyan2026@localhost:6379/0
SECRET_KEY=your-secret-key-here
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
PADDLEOCR_URL=http://localhost:8001/predict
```

## 👤 测试账号

| 账号 | 密码 | 角色 |
|------|------|------|
| admin@test.com | Admin123456 | 管理员（可访问 /admin） |
| alice@example.com | Alice123456 | 学生 |
| guest@kaoyan.local | 无密码（游客自动识别） | 游客 |

## 📄 许可证

[MIT License](LICENSE)
