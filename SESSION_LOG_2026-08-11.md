# SESSION_LOG 2026-08-11（更新版）

> 会话推进日志。供下次直接查阅推进。

---

## 当前进程状态
- 后端 uvicorn：PID **26396**（上次记录）监听 0.0.0.0:8000
- 前端 vite：PID **21960**（上次记录）监听 [::1]:5173
- git：最新提交 `747ba13`，工作区干净（`import_mock_papers.py` 修复已提交）
> ⚠️ 重启后需用 `netstat -ano | Select-String ":8000.*LISTENING"` 确认 PID
- curl 验证后端正常：`GET /questions/count` → `{"count":363}`

---

## 数据库状态（2026-08-12 更新，**1295 题 / 23 个有效科目**）

### 核心科目题量
| 科目 | id 前缀 | category | 题量 |
|---|---|---|---|
| 考研政治 | `e4862c49` | political | 134 |
| 考研数学一 | `84ab9823` | math | 94 |
| 考研英语一 | `64655d0e` | english | 100 |
| 计算机408 | `94ac82ab` | specialized | 105 |
| 396 经济类联考 | `b27477d8` | specialized | 31 |
| 199 管理类联考 | `8e26b9e7` | specialized | 30 |
| 431 金融学综合 | `b69f95a7` | specialized | 119 |
| 法学基础 | `e00e27cc` | specialized | 30 |
| **合计（活跃）** | | | **~643** |

### 2026-08-12 新增科目（模拟卷导入）
| code | 名称 | 题量 |
|---|---|---|
| math_2 | 考研数学二 | 22 |
| math_3 | 考研数学三 | 22 |
| english_2 | 考研英语二 | 42 |
| criminal_law_035101 | 刑法学 | 38 |
| civil_law_035101 | 民法学 | 38 |
| signal_system | 信号与系统 | 19 |
| mechanics | 材料力学·结构力学 | 19 |
| physical_chem | 物理化学 | 19 |
| control_theory | 自动控制原理 | 19 |
| subj_306 | 临床医学综合 | 165 |
| subj_311 | 教育学 | 56 |
| subj_312 | 心理学 | 83 |
| subj_313 | 历史学 | 26 |
| subj_414 | 植物生理生化 | 42 |
| subj_415 | 动物生理生化 | 42 |

> 导入工具：`server/scripts/import_mock_papers.py`（需 query params，详见避坑）

**已停用科目**（is_active=0）：`c8e264a8`（political2）、`510a3648`（political3）、`0d6f9573`（politics）。

**后端 /subjects 返回 category 为小写**：`political / math / english / specialized`

**后端 /subjects 返回 category 为小写**：`political / math / english / specialized`
（⚠️ 重要：前端比对必须用小写，见下方避坑）

---

## git 提交历史（近 5 条）
```
541d022 fix: PracticePage category比对改小写修复题量0和崩溃
68e69dd fix: Math Select空值兜底; PracticePage answers数组防御; setupPhase完整多科目UI; Subject接口补is_active
7b7c238 fix(GuestHomePage): 科目category比对改大写(POLITICAL/ENGLISH/MATH/SPECIALIZED)
e03fd8c fix(GuestHomePage): 数学仅理工/经管显示+默认数学一/三; 文科类显示不考数学
75cca61 feat: 逐科暂停间隔测试+去答题顺序页+专业课联动
```

完整历史：`git log --oneline -20`

---

## 本次会话完成项（16:24–17:33）

### 1. GuestHomePage Math Select 修复 ✅
- 症状：经管类下拉 `math_1` 超范围报错
- 根因：majorCategory 未选时 JSX 返回 null 无 MenuItem，但 Select value='math_1' → MUI 报 out-of-range
- 修复：加 InputLabel + 每项加 disabled 提示 + 空值兜底 MenuItem
- 提交 `68e69dd`

### 2. PracticePage answers 迭代崩溃修复 ✅
- 症状：`object is not iterable (cannot read property Symbol(Symbol.iterator))`
- 根因：`detail.answers` 可能不是数组，`forEach` 崩溃
- 修复：`detail.answers || []` 数组防御（两处：initTestData + loadTest navState）
- 提交 `68e69dd`

### 3. PracticePage setupPhase 多科目配置 UI ✅
- 新 UI：专业类型选择 → 政治固定勾选 + 英语/数学下拉 + 专业课卡片联动勾选 + 模式/题量/摘要 → 开始测试
- state：setupMajorCategory / setupEnglishOn/Type / setupMathOn/Type / setupSpecializedSelected / setupSubjectCountMap
- useEffect：进入 setupPhase 时加载科目列表 + getQuestionCount 题量统计
- 提交 `68e69dd`

### 4. Subject 接口补 is_active ✅
- `client/src/services/subjectService.ts`：`Subject` 接口加 `is_active?: boolean`
- 提交 `68e69dd`

### 5. PracticePage category 比对改小写（关键 Bug）✅
- 症状：题量全显示 0；点击开始测试崩溃
- 根因：后端 `/subjects` 返回 category=`political/math/english`（小写），前端代码比对用 `'POLITICAL'/'MATH'/'ENGLISH'`（大写）→ polSubject/engSubject/mathSubject 全部 undefined → setupSubjectCountMap 全空 → startTest 空 subject_ids → 后端 500 → getSessionDetail 500 → 崩溃
- 修复：第 280/538-540 行 category 比对从大写改小写
- 提交 `541d022`

### 6. GuestHomePage category 比对改大写（已回退）
- 上一轮 `7b7c238` 将 GuestHomePage 比对从大写改大写（POLITICAL 等），但实际后端是小写
- `541d022` 已修正 PracticePage；GuestHomePage 是否也有同样问题待查（题量统计用 `getQuestionCount` 不走 category 比对）

---

## 功能现状

### 游客流程（GuestHomePage）
- `/` → 未登录显示 GuestHomePage
- 4 步：选择专业类型 → 选择科目（政治固定勾选 + 英语/数学下拉 + 专业课联动） → 配置测试 → 开始测试
- Step 1：科目卡片按 category 分组（political/english/math/specialized），右侧实时摘要
- Step 2：答题顺序预览（基于 subjectOrder 序号）
- Step 3：模式（专项练习/章节测试/模拟考试）+ 题量 + 开始
- → `navigate('/practice', { state: { sessionId, questions, answers, session, subjects, mode, subject_ids, subject_order } })`

### PracticePage（答题页）
- `/practice` → setupPhase（多科目配置页）
- `/practice/:subjectId` → 直接答题（单科目，setupPhase 预选）
- 答题模式：**按科目分组答题**（答完一科才进下一科）
- **双计时器**：本门 2h + 全局 30min 强制交卷
- **逐科暂停**：每科最后题答完弹出休息对话框（0/5/10/15/30分钟），倒计时结束后自动进入下一科
- **提交限制**：全局倒计时 ≤30min 才显示可点"提交测试"按钮
- AppBar：当前科目名 + 进度条（本科进度 + 全局进度）
- 答题卡：按科目分组显示各科已答进度

### 结果页
- `/test-result/:sessionId` → PublicResultsPage（游客可访问）
- 显示：总分/正确率/各科明细/知识点掌握情况

---

## 关键 API 端点（均已验证可用）
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | /api/v1/subjects | 裸数组返回，含 is_active |
| GET | /api/v1/questions/count | 轻量题量统计，游客可访问 |
| GET | /api/v1/questions/count?subject_id= | 按科目统计 |
| POST | /api/v1/tests/sessions/start | 游客可用，body: mode/subject_ids/subject_order/question_count/shuffle |
| GET | /api/v1/tests/sessions/{id} | session 详情，返回 {session, questions, answers, subjects} |
| POST | /api/v1/tests/sessions/{id}/answer | 提交单题答案 |
| POST | /api/v1/tests/sessions/{id}/submit | 交卷 |
| GET | /api/v1/tests/sessions/{id}/result | 结果（游客可访问）|

---

## 关键文件
- `client/src/pages/GuestHomePage.tsx`：游客首页，Step1/2/3，MAJOR_SPECIALIZED_LABELS 专业课联动
- `client/src/pages/PracticePage.tsx`：答题页，setupPhase 多科目配置，buildSubjectGroups 分组，双计时器，逐科暂停
- `client/src/services/subjectService.ts`：`getSubjects` / `getQuestionCount` / `getSubjects`（裸数组兼容）
- `client/src/services/testService.ts`：`startTest` / `getSessionDetail` / `submitAnswer` / `submitTest`
- `server/app/api/v1/tests.py`：后端会话 API（可选认证 resolve_user）
- `server/app/api/v1/questions.py`：后端题库 API，含 /questions/count
- `server/app/api/v1/subjects.py`：后端科目 API
- `server/app/models/subject.py`：`SubjectSelection` model（新字段：politics/english_type/math_type/...）

---

## 已知 Bug / 待办
1. **GET /admin/questions 只返回 1 条**：分页/过滤 bug 未根治
2. **#8 日志文件误提交**：6 个进程日志（vite_run/uvicorn_run/uvicorn_fe .out/.err）在提交 b8c785c 误入 git，待 `git rm --cached` + .gitignore
3. **CS408 Cache 标记字段题答案 C=9 位存疑**：analysis 前后矛盾（analysis 说标记字段=10，但分析说选 C=9）
4. **xbrowser SSRF 策略拦截 localhost**：无法用 xbrowser 做真人浏览器验证，靠 API + 用户反馈
5. `server/uvicorn_debug.err`（1566B）：进程锁定无法删除，untracked 不影响 git
6. **GuestHomePage category 比对待确认**：PracticePage 已改小写，GuestHomePage 用 `getQuestionCount` 不依赖 category 比对，但 Step1 科目分组渲染可能有问题
7. e4862c49 知识点 15 条可能重名（旧科目归并遗留），可选清理
8. `result` 端点 score=None（score 在 session 内），前端已适配

---

## 账号
- 管理员：admin@test.com / Admin123456
- 学生：alice@example.com / Alice123456、test@example.com / Alice123456
- 游客：免登录自动创建（user_id 形如 4cb94761-...）

---

## 启动命令备忘
- **后端**：`cd server; D:\QClaw\v0.2.35.624\resources\python\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000`（Start-Process powershell -WindowStyle Hidden；杀进程先 `netstat -ano | Select-String ":8000.*LISTENING"` 找真实监听 PID 再 Stop-Process）
- **前端**：`Start-Process -FilePath "D:\QClaw\v0.2.35.624\resources\node\node.exe" -ArgumentList "client\node_modules\vite\bin\vite.js","--port","5173" -WorkingDirectory client -WindowStyle Hidden`（必须 node.exe+vite.js 直启，powershell 包装会孤儿化导致端口不监听）
- **tsc**：`cd client; npx tsc --noEmit`（⚠️ 用 client 目录下的 tsc，不是项目根 node_modules）
- **清理**：`git clean -fd`（⚠️ 会删所有 untracked，含本日志——先 git add 本日志再 clean，或直接提交后再 clean）

---

## 下一步建议
- **高**：浏览器刷新验证完整游客流程（GuestHomePage → PracticePage → 逐科答题 → 交卷 → 结果页）
- **高**：GuestHomePage Step1 category 比对确认（用小写还是大写，是否也有题量0的问题）
- **高**：处理 #8 日志误提交（`git rm --cached`）
- **中**：GET /admin/questions 分页 bug 根治
- **中**：经管类/文科类专业课题库扩充（目前经管只396/199/431各10/8/9题偏少）
- **低**：CS408 答案修正、知识点重名清理

---

## 2026-08-11 完善记录（WorkBuddy 自动执行）

> 本轮聚焦修复已知 Bug 清单中的高/中优先级项，已验证。

### 已修复
1. **GuestHomePage 游客流程崩溃（关键）**：`s.category` 与后端返回的小写 `political/english/math/specialized` 比对时用了大写 `'POLITICAL'` 等 → 科目顺序/激活 id 全为空，无法开始测试。已全部改为小写，并过滤 `is_active=false` 的停用科目（避免选中“考研政治(旧)”等重复项）。`npx tsc --noEmit` 通过。
2. **`GET /admin/questions` 缺失（405）**：AdminPage 调用该接口但后端只有 `POST`。已在 `server/app/api/v1/admin.py` 新增 `GET /admin/questions`（分页 `skip/limit/subject_id/type`，返回 `{data, total}`），并回填序列化字段。后端重启（QClaw python）后实测：`total=363`，正常返回。AdminPage 拉取上限 100→1000。
3. **#8 日志误提交**：`git rm --cached` 六个进程日志（`vite_run/uvicorn_run/uvicorn_fe` 的 `.out/.err`），并在 `.gitignore` 增加 `*.out`/`*.err` 规则，已 `git check-ignore` 验证不再被追踪。

### 文档
- README 增加「开发与部署说明」：明确 dev 走 SQLite（server/.env 覆盖）、docker-compose 为 Postgres+Celery 集成环境、部分高级特性为 TODO、登录返回 `access_token`。

### 待办（延续）
- 经管/文科类专业课题库扩充（396/199/431 各 10/8/9 题偏少）。
- CS408 个别答案/解析前后矛盾修正（如标记字段题）。
- 知识点重名清理（旧科目归并遗留）。
