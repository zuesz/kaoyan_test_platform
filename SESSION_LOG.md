# kaoyan_test_平台开发日志

> 记录人：Claude Code | Agent: tfxjjhfnjialcuju  
> 项目根目录：`D:\rep\kaoyan_test_platform`  
> 最后更新：2026-08-09 14:45 GMT+8

---

## 一、项目结构

```
kaoyan_test_platform/
├── server/                  # FastAPI 后端
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── auth.py          # POST /auth/login, /auth/register
│   │   │   ├── subjects.py      # GET /subjects
│   │   │   ├── tests.py         # 练习/考试核心端点（session 管理）
│   │   │   ├── error_questions.py  # 错题本 CRUD + PATCH/DELETE
│   │   │   ├── admin.py         # 后台管理（需 ADMIN 角色）
│   │   │   ├── dashboard.py      # 仪表盘数据
│   │   │   ├── study_plans.py    # 学习计划 CRUD
│   │   │   └── ...
│   │   ├── models/              # SQLAlchemy 模型
│   │   ├── schemas/             # Pydantic schemas
│   │   └── database.py
│   ├── kaoyan_dev.db           # SQLite 数据库（真实数据）
│   └── main.py
├── client/                   # React + Vite + TypeScript 前端
│   ├── src/
│   │   ├── pages/              # 11 个页面
│   │   │   ├── LoginPage.tsx, RegisterPage.tsx
│   │   │   ├── DashboardPage.tsx, HistoryPage.tsx
│   │   │   ├── PracticePage.tsx, TestResultPage.tsx
│   │   │   ├── ErrorBookPage.tsx, StudyPlanPage.tsx
│   │   │   ├── SubjectsPage.tsx, ProfilePage.tsx, SettingsPage.tsx
│   │   ├── services/           # API service 层
│   │   │   ├── api.ts          # axios 实例 + 拦截器
│   │   │   ├── authService.ts
│   │   │   ├── subjectService.ts
│   │   │   ├── testService.ts
│   │   │   ├── historyService.ts
│   │   │   ├── dashboardService.ts
│   │   │   └── studyPlanService.ts
│   │   └── App.tsx             # 路由定义
│   └── vite.config.ts          # proxy: /api/v1 → localhost:8000
└── INIT_ACCOUNTS.md            # 账号/数据说明文档
```

---

## 二、Git 提交历史（全部已提交）

| 提交 | 内容 |
|------|------|
| `ff8f9b5` | docs: SESSION_LOG.md（完整开发日志） |
| `d06c306` | feat: AdminPage（用户/题目/科目管理 + 统计） |
| `74fd55a` | feat(PracticePage): navigate state.mode 自动开练 |
| `6fb5b22` | fix: ErrorQuestion 自动写入（补 import uuid） |
| `73985ba` | feat: PracticePage/TestResultPage/ErrorBookPage 接线 |
| `6d805ee` | feat: HistoryPage/DashboardPage 接线 |
| `9eaf3d6` | fix: DashboardPage 统计卡片接 getStudyOverview |
| `2c270df` | feat: SubjectsPage/ProfilePage/SettingsPage 接线 |
| `31350c8` | chore: 清理 dashboardService/historyService dead mock |
| `6e62e06` | docs: 新建 INIT_ACCOUNTS.md |
| `609991b` | feat: PracticePage 加练习前选科目/模式配置界面 |

---

## 三、运行环境约束（必读）

- **后端启动**：`cd server && uvicorn main:app --host 0.0.0.0 --port 8000 -WindowStyle Hidden`
  - 无 `--reload`，代码改动需完全重启
  - exec 会话中 `python` 被禁用，一律用全路径 `D:\QClaw\v0.2.35.624\resources\python\python.exe`
  - 启动后 stdout/stderr 输出到 `uvicorn_*.out/.err`，被进程锁定无法 `git clean`
- **前端启动**：`cd client && npm run dev`（已用 Start-Process 脱离）
  - proxy 将 `/api/v1` 转发到 `localhost:8000`
  - 端口：5173

---

## 四、数据库现状

**文件**：`server/kaoyan_dev.db`（`kaoyan.db` 为空，未使用）

### 表记录数（2026-08-08）
| 表 | 数量 |
|----|------|
| users | 3 |
| questions | 23 |
| subjects | 7 |
| error_questions | 2 |
| test_sessions | 12 |
| study_plans | 5 |
| knowledge_points | 0 |

### 科目列表
| ID | code | name | category |
|----|------|------|----------|
| political2 | kao yan zhengzhi | [POLITICAL] |
| political3 | kao yan zhengzhi | [POLITICAL] |
| political_2024 | 考研政治 | [POLITICAL] |
| math_1 | 考研数学一 | [MATH] |
| english_1 | 考研英语一 | [ENGLISH] |
| politics | 考研政治 | [POLITICAL] |
| computer_408 | 计算机408 | [SPECIALIZED] |

### 题目题型分布
- `SINGLE_CHOICE`：2 题
- `single_choice`：21 题
- **注意**：type/difficulty 大小写混用（`SINGLE_CHOICE` vs `single_choice`），前端需归一化

### 测试账号
| 邮箱 | 密码 | 角色 |
|------|------|------|
| alice@example.com | Alice123456 | STUDENT |
| admin@test.com | Admin123456 | ADMIN |

---

## 五、后端 API 速查

### 响应格式约定
- **history、error-questions**：返回 `{items, total}` 或 `{data, total}`
- **dashboard 系列**：返回 `{data: {data: {...}}}` **双层嵌套**
- **其他端点**：返回 `{data: ...}` 单层

### 核心端点

#### 认证
- `POST /auth/login` → `{data: {token, user}}`
- `POST /auth/register` → `{data: {token, user}}`

#### 练习/考试（tests.py）
- `POST /sessions/start` → `{data: {_session_to_dict}}`
  - Body: `{mode, subject_id?, question_count?, shuffle?}`
  - mode: `PRACTICE` | `MOCK_EXAM` | `CHAPTER_TEST`
- `GET /sessions/current` → `{data: _session_to_dict}`（当前/最近会话）
- `GET /sessions/history?page&page_size&mode` → `{data: [_session_to_dict], total}`
- `POST /sessions/{id}/answer` → `{data: _answer_to_dict}`
  - Body: `{question_id, answer}`（多选传 `"A,C,D"` 逗号串，不带方括号）
  - 多选题必须全大写排序
- `POST /sessions/{id}/submit` → `{data: _session_to_dict}`
- `GET /sessions/{id}/result` → `{data: {session, answers, questions, weak_points, type_breakdown}}`
  - `weak_points`: `[{knowledge_point_id, wrong_count, kp_name}]`
  - `type_breakdown`: `[{type, total, correct, accuracy}]`
  - `questions`: 完整 `_question_to_dict`（含 answer/analysis，未脱敏）
- `DELETE /sessions/{id}`

#### 错题本（error_questions.py）
- `GET /error-questions` → `{items: [item], total}`
  - item 结构：`{id, question_id, user_answer, wrong_answer, is_mastered, ...}`
  - 列表响应已嵌入 `question` 子对象（含 `content, options, answer, analysis`）
  - 新增 `knowledge_point_name` 字段
- `PATCH /error-questions/{id}` → 更新掌握状态
  - Body: `{is_mastered, mastery_level?}`
- `DELETE /error-questions/{id}`
- `POST /error-questions/auto-save`（自动写入，NameError 已修复）

#### 科目
- `GET /subjects` → `[{id, code, name, category, year, total_score, ...}]`
- ~~`GET /subjects/selection`~~ → **404 不可用**

#### 学习计划
- `GET /study-plans` → `[{id, title, phase, phase_name, status, ...}]`
- `GET /study-plans/{id}`
- `PUT /study-plans/{id}` → 422（格式问题，Pydantic schema 待对齐）
- `PATCH /study-plans/{id}` → **405 不可用**
- `GET /study-plans/weak-points` → `[]`（当前为空）

#### 仪表盘
- `GET /dashboard` → `{data: {data: {total_questions, mastered, error_count, accuracy, total_time, streak_days}}}`
- `GET /dashboard/tasks/today` → `[{id, title, type, status}]`
- `GET /dashboard/tests/recent?limit=N`
- `GET /dashboard/knowledge-mastery`
- ~~`GET /sessions/stats`~~ → **404**
- ~~`GET /monthly-stats`~~ → **404**
- ~~`GET /type-distribution`~~ → **404**

#### Admin（需 ADMIN 角色）
- `GET /admin/users`
- `GET /admin/stats`
- `GET /admin/questions`
- `GET /admin/subjects`
- `POST /admin/import-questions`
- `POST /admin/seed-questions`

#### 用户
- `GET /users/me` → `{data: {id, email, role, ...}}`
- `PUT /users/me` → 更新个人信息（可用）
- ~~`GET /users/profile`~~ → **403**

---

## 六、前端页面现状

| 页面 | 文件 | 状态 | 备注 |
|------|------|------|------|
| LoginPage | LoginPage.tsx | ✅ 完成 | 真实 API |
| RegisterPage | RegisterPage.tsx | ✅ 完成 | 真实 API |
| DashboardPage | DashboardPage.tsx | ✅ 完成 | 接 dashboard API，统计卡口接 getStudyOverview |
| HistoryPage | HistoryPage.tsx | ✅ 完成 | 接 historyService，Tabs 含图表 |
| PracticePage | PracticePage.tsx | ✅ 完成 | 选科目配置界面 + 答题；支持 `/practice` 和 `/practice/:subjectId` |
| TestResultPage | TestResultPage.tsx | ✅ 完成 | 接 result API |
| ErrorBookPage | ErrorBookPage.tsx | ✅ 完成 | 接 /error-questions，含 PATCH/DELETE |
| StudyPlanPage | StudyPlanPage.tsx | ✅ 完成 | 接 studyPlanService |
| SubjectsPage | SubjectsPage.tsx | ✅ 完成 | /subjects + localStorage；新增"保存并开始练习"按钮 |
| ProfilePage | ProfilePage.tsx | ✅ 完成 | PUT /users/me |
| SettingsPage | SettingsPage.tsx | ✅ 完成 | 本地 UI |
| **AdminPage** | ❌ 不存在 | 🔴 缺失 | **建议新增** |

**前端页面全部完成接线，无 mock/TODO 残留。**

---

## 七、Service 层现状

| 文件 | 状态 | 说明 |
|------|------|------|
| authService.ts | ✅ | 真实 API |
| subjectService.ts | ✅ | 含 UNIFIED_EXAM_MAPPING、MAJOR_CATEGORIES |
| testService.ts | ✅ | 已修正 data.data 访问路径 |
| historyService.ts | ✅ | dead mock 已清理 |
| dashboardService.ts | ✅ | dead mock 已清理，兼容双层嵌套 |
| studyPlanService.ts | ✅ | 真实 API |

---

## 八、关键实现细节

### 1. 多选题答案格式
前端 `submitAnswer` 必须传逗号分隔大写字符串：`"A,C,D"`（不带方括号）
```ts
const answer = selected.sort().join(',')
```

### 2. options 格式兼容
后端返回：`{"A": "选项内容"}`（字典）
前端需归一化为渲染：
```ts
const options = typeof rawOptions === 'object' && !Array.isArray(rawOptions)
  ? Object.entries(rawOptions).map(([key, text]) => ({ key, text }))
  : rawOptions
```

### 3. 大小写归一化
```ts
const normalizeType = (t: string) => {
  const m = t?.toUpperCase()
  if (m === 'SINGLE_CHOICE') return '单选题'
  if (m === 'MULTIPLE_CHOICE') return '多选题'
  if (m === 'TRUE_FALSE') return '判断题'
  if (m === 'BLANK_FILL') return '填空题'
  return t || '未知'
}
```

### 4. 题型/难度归一化（PracticePage 使用）
- `normalizeQuestionType`：用于题型标签显示
- `normalizeDifficulty`：difficulty → chip 颜色
- `normalizeQuestionTypeForFilter`：用于筛选（已从 ErrorBookPage 导出供复用）

### 5. ErrorQuestion is_mastered 值
- `0`：NOT_MASTERED
- `1`：LEARNING
- `2`：MASTERED

### 6. navigate state 传 mode
Dashboard "模拟考试" 按钮：
```tsx
navigate('/practice', { state: { mode: 'MOCK_EXAM' } })
```
PracticePage 已支持 navigate state.mode 自动开练（提交 `74fd55a`）。

### 7. session 恢复逻辑
PracticePage useEffect 先查 `getSessionDetail('current')`，若有进行中会话直接恢复答题；无会话则进入 setupPhase 选科目。

---

## 九、进程与端口

| 进程 | 端口 | 状态 | 日志文件 |
|------|------|------|----------|
| uvicorn (server) | 8000 | 运行中 | server/uvicorn_fe.out/.err（被锁定） |
| vite (client) | 5173 | 运行中 | client/vite_run.out/.err（被锁定） |

进程启动用 `-WindowStyle Hidden` 脱离 exec 会话，重启前日志文件无法 `git clean`。

---

## 十、待办事项

### 高优先级
1. ~~**AdminPage 新增**~~ ✅ 已完成（提交 `d06c306`）
2. ~~**PracticePage 支持 navigate state**~~ ✅ 已完成（提交 `74fd55a`）

### 中优先级
3. ~~**SubjectsPage 后端持久化**~~ ✅ 已完成（提交 `1d3d3f3`）— 路径 `/subjects/selection/me`，PUT+POST fallback。
4. ~~**PUT /study-plans/{id} 422**~~ ✅ 已探明（2026-08-09）— 端点本身正常，需 StudyPlanCreate schema；前端无需 updatePlan。
5. ~~**knowledge_points 数据为空**~~ ✅ 已完成（2026-08-09）— 初始化 35 个知识点并为 23 题分配，weak_points 端点返回真实数据。
6. ~~**Session history 分页**~~ ✅ 已确认正常（2026-08-09）— total=8，page1=5，page2=3，API 正常。

### 低优先级
7. ~~**AdminPage → seed-questions**~~ ✅ 已完成（提交 `44d8d32`）— 修复 seed options 格式（`[{"key","text"}]`→`{"A":"..."}`）并验证可添加 5 道题。
8. **清理进程锁定的日志文件** — uvicorn PID 26244 / vite PID 31680，重启后可 `git clean -fd`。
9. ~~**测试数据扩充**~~ ✅ 已完成（2026-08-09 14:45）— 现有 85 题；直接写 SQLite 一次性插 20 道高质量题（考研计算机/数据库/网络/算法）；POST /admin/questions 重构为 Pydantic body model（提交 `d0d8b09`），同时支持 dict `{"A":"..."}` 和 list `[{"key":"A","text":"..."}]` 两种 options 格式。

---

## 十一、调试脚本清单

以下文件**不入库**，Git 已 clean（部分被进程锁定暂存）：

**可直接删除（下次重启后）**
```
server/uvicorn_*.out  server/uvicorn_*.err
client/vite_run.out   client/vite_run.err
```

**临时探针（本次新增，不入库）**
```
server/_probe_admin.py   # Admin API 探针
server/_probe_history.py  # Session history 分页验证
```

---

## 十二、文件修改履历（关键变更）

### 后端
| 文件 | 关键变更 |
|------|----------|
| `tests.py` | result 端点补 questions + weak_points 加 kp_name；修复 ErrorQuestion auto-save（补 import uuid） |
| `admin.py` | POST /admin/questions 重构为 body-based Pydantic（QuestionAdminCreate）；options 同时支持 dict/list 格式 |
| `error_questions.py` | 列表嵌 question 子对象 + knowledge_point_name；修 total 用 func.count()；新增 PATCH/DELETE |

### 前端
| 文件 | 关键变更 |
|------|----------|
| `testService.ts` | 重写，修正 data.data 路径；result 不再解包两层 data |
| `historyService.ts` | 重写，删 dead mock；history 返回 `{data, total}` |
| `dashboardService.ts` | 删 dead mock；兼容 dashboard 双层嵌套 |
| `PracticePage.tsx` | 新增 setupPhase 选科目/模式/题量；支持 `/practice` 和 `/practice/:subjectId` |
| `SubjectsPage.tsx` | 新增"保存并开始练习"快捷按钮 |

---

## 十三、快速启动

```powershell
# 1. 启动后端（8000）
cd D:\rep\kaoyan_test_platform\server
uvicorn main:app --host 0.0.0.0 --port 8000 -WindowStyle Hidden

# 2. 启动前端（5173）
cd D:\rep\kaoyan_test_platform\client
Start-Process powershell -ArgumentList "-Command","npm run dev" -WindowStyle Hidden

# 3. 验证（浏览器）
# 前端：http://localhost:5173
# 后端：http://localhost:8000/docs

# 4. 测试账号
# 学生：alice@example.com / Alice123456
# 管理员：admin@test.com / Admin123456

# 5. TypeScript 检查
cd D:\rep\kaoyan_test_platform\client
npx tsc --noEmit
```

---

*日志生成时间：2026-08-08 16:50 GMT+8*
