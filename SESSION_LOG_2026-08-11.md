# SESSION_LOG 2026-08-11

> 会话推进日志（替代 2026-08-10 版，已合并更新）。供下次查阅直接推进。

## 当前进程状态
- 后端 uvicorn：PID **26396** 监听 0.0.0.0:8000（重启后；启动命令见文末）
- 前端 vite：PID **21960** 监听 [::1]:5173
- git：最新提交 `9e3e479`（提交按钮限制），工作区干净
- 题库新增111题（政治45+数学44+英语22，来源考研全科资料）

## 数据库状态（2026-08-11 扩充后，共 363 题 / 8 个有效科目）
| 科目 | id 前缀 | 题量 | 说明 |
|---|---|---|---|
| 考研政治 | e4862c49 | 101 | |
| 考研数学一 | 84ab9823 | 72 | |
| 考研英语一 | 64655d0e | 55 | |
| 计算机408 | 94ac82ab | 99 | |
| 经济类联考(396) | - | 10 | 微积分5+逻辑3+写作1 |
| 管理类联考(199) | - | 8 | 初数4+逻辑3+写作1 |
| 431金融学综合 | - | 9 | 货币金融6+公司金融1+国际金融1+论述1 |
| 法学基础 | - | 9 | 宪法1+民法3+刑法1+知识产权1+民诉1+论述1 |

已停用科目（is_active=0）：c8e264a8（kao yan zhengzhi）、510a3648（political3）、0d6f9573（politics）。

## 本轮已完成（2026-08-11 15:48–16:20）
### 1. 题库扩充 ✅（+36题，新增专业课）
- 新增 4 个专业课题库：经济类联考(396)10题、管理类联考(199)8题、431金融学综合9题、法学基础9题
- 合计 363 题（政治101+数学72+英语55+计算机99+396+199+431+法学）
- 来源：经管类/法学资料文档

### 2. PracticePage 逐科暂停间隔测试 ✅
- 本科测完弹出休息对话框（0/5/10/15/30分钟可选），倒计时结束后自动进入下一科
- 最后科：答完弹出提示，直接进入交卷流程
- 全局30分钟强制交卷不变

### 3. GuestHomePage 去📋答题顺序独立页面 ✅
- 4步→3步（选择专业→选择科目→开始测试），右侧摘要保留
- Step2 答题顺序页删除，导航到 Step2 直接配置+开始

### 4. 专业课联动 ✅
- 经管类：显示经济类联考(396)/管理类联考(199)/431金融学综合
- 文科类：显示法学基础
- 理工类：显示计算机408
- 根据题库实际有题目的科目动态过滤显示

## 本轮已完成（2026-08-11 13:43–14:05）
（见上节 13:43–14:05 完成清单）

### 5. GuestHomePage 科目卡片空白根因修复 ✅
- 根因：后端 `GET /subjects` 返回**裸数组**，前端 `getSubjects()` 取 `response.data.data` → undefined → 空数组
- 修复：subjectService 解包兼容裸数组/`{data}` 两种结构（getSubjects + getSubject）
- tsc 全绿，已提交

### 2. GET /questions?subject_id=math 500 根因修复 ✅
- 根因：14 道题的 options 存为 **list 格式** `[{"key","text"}]`，QuestionResponse 期望 dict → Pydantic 序列化 500
- 修复：`_fix_options.py` 归一化 14 条 → dict（math 3 / english 3 / politics 3 / cs408 3 / 旧政治 2）
- 验证：4 科过滤全部 HTTP 200

### 3. 轻量题量统计 ✅
- 后端 `questions.py` 新增 `GET /questions/count?subject_id=`（游客可访问，过滤 is_active）
- 前端 `getQuestionCount()`；GuestHomePage 题量探测从 `startTest`（每科创建一个垃圾 session）改为 count 接口
- 验证：全部 216 / 政治 56 / 数学 28 / 英语 33 / 计算机 99

### 4. 科目去重归并 ✅
- 3 个政治科目（c8e264a8 54题 / 0d6f9573 23题 / e4862c49 41题）→ 题全部归并到 e4862c49
- 旧科目 + 空科目（510a3648）设 is_active=0；前端过滤 0 题科目 + 空分组不显示标题
- 知识点同步归并（旧科目各 5 条挂到 e4862c49，共 15 条，可能有重名待清理）

### 5. 政治科目下计算机错题分拣 ✅
- 历史遗留：早期 seed 把 62 道计算机题（source 含 数据结构/操作系统/数据库/网络/编程/Web 等）挂到政治科目
- 按 source 关键词分拣回计算机408（37+62=99 题）
- 抽查政治 8 题全部为政治内容 ✅

### 6. 游客全链路端到端验证 ✅
- 游客创建 10 题 session（4 科）→ 按 subject_order 混合出题 → 10 题作答全 200 → 提交 score=100.0 → result 10 题 10 答案

## 关键 API（验证可用）
- `GET /subjects`（裸数组，含 is_active=0 的停用科目）
- `GET /questions/count?subject_id=`（新增，游客可用）
- `GET /questions?subject_id=`（过滤 500 已修复）
- `POST /tests/sessions/start`（游客可用，body: mode/subject_ids/subject_order/question_count/shuffle）
- `GET /tests/sessions/{id}`、`POST /tests/sessions/{id}/answer`、`POST /tests/sessions/{id}/submit`、`GET /tests/sessions/{id}/result`

## 已知问题
1. **GET /admin/questions 只返回 1 条**（分页/过滤 bug，未根治）
2. **#8 日志文件误提交**：6 个进程日志（vite_run/uvicorn_run/uvicorn_fe .out/.err）在提交 b8c785c 误入 git，待 `git rm --cached` + .gitignore 或砍提交
3. CS408 Cache 标记字段题答案 C=9 位存疑（analysis 前后矛盾）
4. xbrowser SSRF 策略拦截 localhost/127.0.0.1 导航 → 无法真人浏览器验证，靠 API 层验证 + 用户反馈
5. `server/uvicorn_debug.err`（1566B）进程锁定无法删除，untracked 不影响 git
6. e4862c49 知识点 15 条可能重名（旧科目归并），可选清理
7. result 端点返回 score=None 字段（score 在 session 内），前端 TestResultPage 已适配过可忽略

## 下一步建议
- 高：等用户浏览器刷新验证游客流程（科目卡片应显示 4 个：政治101/数学72/英语55/计算机99，共327题）
- 高：处理 #8 日志误提交（git rm --cached）
- 中：GET /admin/questions 分页 bug
- 中：PracticePage 是否已支持多科目（GuestHomePage 已传 subject_ids/order state，需确认 PracticePage 消费）
- 低：知识点重名清理、CS408 答案修正

## 账号
- 管理员：admin@test.com / Admin123456
- 学生：alice@example.com / Alice123456、test@example.com / Alice123456
- 游客：免登录自动创建（user_id 形如 4cb94761-...）

## 启动命令备忘
- 后端：`cd server; D:\QClaw\v0.2.35.624\resources\python\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000`（Start-Process powershell -WindowStyle Hidden；杀进程先 netstat 找真实监听 PID）
- 前端：`Start-Process -FilePath "D:\QClaw\v0.2.35.624\resources\node\node.exe" -ArgumentList "client\node_modules\vite\bin\vite.js","--port","5173" -WorkingDirectory client -WindowStyle Hidden`（必须 node.exe+vite.js 直启，powershell 包装会孤儿化）
- tsc：`cd client; npx tsc --noEmit`
- 清理临时文件：`git clean -fd`（⚠️ 会删所有 untracked，含日志文档——先 `git add` 日志再 clean）
