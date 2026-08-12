# 考研测试平台 · 本轮迭代实施方案与任务分解

> 架构师：高见远（Bob / Architect）
> 输入：产品经理许清楚《增量 PRD》
> 状态：已完成代码库与数据库实测核对（非纸面设计）

---

## 0. 【重要】事实校正：PRD 与主理人提供的数据已过期

我对 `server/kaoyan_dev.db` 做了实测（服务在线，`/health` = healthy，`/api/v1/questions/count` = 433）。**结论与任务书中的数据严重不一致，P0-1 的工作量下降约 93%，但出现了一个高危风险。**

### 0.1 题库真实现状

| 科目 code | 任务书称 | **实测 active** | 目标 | 结论 |
|---|---|---|---|---|
| `political_2024` | 101 | 101 | — | 不动 |
| `computer_408` | 99 | 99 | — | 含 18 行重复 |
| `math_1` | 72 | 72 | — | 不动 |
| `english_1` | 55 | 55 | — | 不动 |
| `396` | 28 | **31** | ≥30 | ✅ **已达标，无需补题** |
| `199` | 8 | **30** | ≥30 | ✅ **已达标，无需补题** |
| `431` | 9 | **30** | ≥30 | ✅ **已达标，无需补题** |
| `law_base` | 9 | **15** | ≥30 | ❗ **仅此一项需补 15 题** |
| 合计 | 381 | **433** | — | — |

按 `source` 字段拆解，可确证 `expand_specialized_banks.py` **已经跑过且在 law_base 中途中断**：

| code | `source='prof'`（历史） | `source='XX题库扩充-2026'`（脚本注入） | 脚本内数据总量 |
|---|---|---|---|
| `396` | 10 | 21 | 21（全部注入完成） |
| `199` | 8 | 22 | 22（全部注入完成） |
| `431` | 9 | 21 | 21（全部注入完成） |
| `law_base` | 9 | **6** | 21（**仅注入前 6 条即中断**） |

脚本 `QUESTIONS` 字典顺序为 `396 → 199 → 431 → law_base`，law_base 恰好只落库了列表中的前 6 条（根本大法/规范作用/统帅/国体/人民代表大会/一切权力属于），与中断假设完全吻合。

### 0.2 🔴 高危风险：直接重跑现有脚本会灌入 64 条重复题

现有脚本**无任何幂等保护**（`main()` 无条件遍历全部 85 条数据 POST）。若工程师按任务书字面"执行入库脚本"，结果将是：

```
396      31 → 52   (+21 重复)
199      30 → 52   (+22 重复)
431      30 → 51   (+21 重复)
law_base 15 → 36   (+6 重复, 且 15 条新题混入)
总计     433 → 497 (+64 条脏数据)
```

**因此"脚本幂等性"是本轮第一优先级架构约束，而非可选优化。** 这也解释了 396 为何是 31 而非 30——`prof` 侧本就有 10 条，属正常，非重复。

### 0.3 CS408 质检：真实缺陷不是"答案错误"，而是"重复题"

我实测跑了两套自动化启发式，结论对 PRD 的 P0-2 定义构成实质性修正：

**(a) 结构一致性：0 缺陷。** 99 题中 89 题为选择类，其 `answer` 字母全部落在 `options` 键集合内。另 10 题被初筛标记，经核查全部是 `blank` 填空题（`options` 为空属正常），**非缺陷**。

**(b) 字母冲突启发式（解析点名选项字母 vs answer）：0 命中，但覆盖率仅 7%。** 89 道选择题中只有 6 题的解析显式出现"X 选项/选 X/答案为 X"字样，故该规则无法作为全量判据。

**(c) 文本重合启发式（正确项文本 vs 干扰项文本在解析中的命中度）：3 条命中，经我逐条人工核对，全部为假阳性：**

| 题干 | answer | 判定 |
|---|---|---|
| Cache 命中率与（ ）无关 | D（CPU主频） | ✅ **正确**。解析枚举了 A/B/C 三个"相关项"故干扰项文本重合度高 |
| 补码运算判断溢出 | C（正溢出或负溢出） | ✅ **正确**。解析同时解释正溢出与负溢出，天然覆盖 A/B 文本 |
| 以太网交换机依据___转发帧 | B（目标MAC地址） | ✅ **正确**。解析附带说明"自学习源MAC"，故命中 C 文本 |

> **架构判断：CS408 的「答案–选项–解析」一致性质量良好，本轮预期修正数为 0。**
> P0-2 的真实交付物应是**质检报告（举证已核查 99 题）+ 去重**，而不是"修改答案"。
> ⚠️ **必须明确禁止工程师依据启发式命中自动改答案**——那会把 3 道正确题改错。上表 3 条须写入白名单固化。

**(d) 真实缺陷 = 重复题。** `computer_408` 内 6 组题干精确重复，共 **18 行冗余**：

| 重复次数 | 题干 |
|---|---|
| ×6 | 计算机系统中，CPU的中文含义是？ |
| ×4 | 在MySQL的InnoDB存储引擎中，以下哪种索引数据结构支持范围查询且最节省空间？ |
| ×4 | 关于进程与线程的区别，以下说法错误的是？ |
| ×4 | 以下哪些属于HTTP请求方法？（多选） |
| ×4 | TCP协议是面向连接的可靠传输协议。 |
| ×2 | TCP/IP 传输层协议包括：（多选） |

根因已定位：`POST /api/v1/admin/seed-questions` 内嵌 5 条 seed 数据且**无幂等保护**，被反复调用。全平台冗余行共 26 行（CS408 占 18，其余 8 行分布在其他科目）。

### 0.4 🟠 额外发现：`type`/`difficulty` 大小写不一致（真实功能缺陷，建议纳入 P1 技术债）

```
type:        single_choice 209 | SINGLE_CHOICE 97 | MULTIPLE_CHOICE 25 | multiple_choice 23
             true_false 22 | BLANK 21 | blank 20 | ESSAY 6 | short_answer 5 | essay 5
difficulty:  medium 262 | easy 116 | hard 53 | MEDIUM 2
```

**共 151 行使用了枚举名（大写）而非枚举值（小写）**，这不是风格问题而是会造成功能失效：

- `GET /api/v1/admin/questions?type=single_choice` 用 `Question.type == type` 精确比较 → **漏掉 97 行大写行**；
- `GET /api/v1/questions/random?difficulty=medium` 同理 → 2 行 `MEDIUM` 永不被抽到；
- `GET /api/v1/questions/stats` 中 `if d in by_difficulty` → `MEDIUM` 被静默丢弃，统计口径失真。

一条 `UPDATE ... SET type=lower(type), difficulty=lower(difficulty)` 即可修复，成本极低、收益明确，与 PRD"技术债清理"主题高度契合，建议纳入本轮。

---

## Part A：系统设计

## 1. 实现方案与关键技术选型

### 1.1 核心结论：混合写入策略（API 写入 + SQL 修正），而非二选一

任务书让我在"走 API"和"直接写 SQLite"之间选择。实测代码后发现这是一个**伪二选一**——因为存在一个硬约束：

> **`server/app/api/v1/admin.py` 只有 `GET /questions`、`POST /questions`、`POST /seed-questions`、`POST /import-questions`。
> 全平台 `PUT/PATCH/DELETE /admin/questions/{id}` 端点均不存在。**（已 grep 全量 `app/api/v1` 确认）

因此：**新增题只能走 API（且应该走），修正与去重不可能走 API。** 最终方案：

| 操作 | 通道 | 理由 |
|---|---|---|
| **插入新题**（P0-1，15 条） | ✅ **HTTP API** `POST /api/v1/admin/questions` | 复用 Pydantic 校验、subject FK 存在性校验、type/difficulty 枚举校验、uuid 与时间戳自动生成。15 条量级下性能完全无关，**不需要为提速改用 SQL** |
| **软删除重复题**（P0-2，18 行） | ✅ **直接 SQLite** | 无对应 API；仅改 `is_active` 单列 |
| **修正 answer/analysis**（P0-2，预期 0 条） | ✅ **直接 SQLite** | 无对应 API；列白名单严格限定 |
| **枚举大小写规范化**（P1，151 行） | ✅ **直接 SQLite** | 批量 UPDATE，无 API 语义 |
| **读取/幂等比对/冒烟校验** | ✅ 读 SQLite + 读 API | SQL 做集合比对高效；API 做端到端冒烟 |

**明确否决**："为提速而批量直接 SQL 插入"。本轮实际插入量是 15 条，API 单条往返约 10~30ms，总耗时 < 1s。用 SQL 绕过校验层去换取不存在的性能收益，是纯粹的风险敞口。

**明确否决**"新增 PATCH/DELETE admin 端点"。PRD 明确"不新增科目、不改既有接口"，且本轮无前端消费方；为一次性数据修正引入公开可写端点会扩大攻击面。记为 P2 待办（见 §9）。

### 1.2 关键技术挑战与对策

| # | 挑战 | 对策 |
|---|---|---|
| C1 | **幂等性**（§0.2，会灌 64 条脏数据） | 注入前用 `BankRepo.existing_contents(subject_id)` 拉取该科目全部题干，按 `Normalizer.norm_content()`（去空白/统一全半角标点）比对，命中即 skip。**默认 `--dry-run`，必须显式 `--apply` 才写库** |
| C2 | **自动化质检不可靠**（§0.3，启发式 3 命中全假阳性） | 采用**双层设计**：脚本只做"分级筛查 + 举证"，**绝不自动改数据**。3 条已核实假阳性写入 `qa_whitelist.py` 固化，避免后续误判 |
| C3 | **SQLite 与在线服务并发写** | 服务用 `sqlite+aiosqlite` 持有连接。写库前 `PRAGMA busy_timeout=5000`；短事务、单条 `BEGIN...COMMIT`；写库前先 `backup()` 复制 `.bak-<ts>`；写完重启服务再冒烟，规避连接级缓存 |
| C4 | **`options` 必须是 dict** | `QuestionResponse.options` 声明为 `Optional[Dict[str,str]]`。若写入 list 格式，`GET /questions/random` 会 500。实测现网 406 条非空 `options` **全部是 dict**，此约定必须守住（`admin.py` 注释虽称接受 list，但那条路径会打穿响应校验） |
| C5 | **去重会使题数下降** | 软删除 18 行后 CS408 由 99 → 81。`/questions/count` 过滤 `is_active==True`，故对外口径自动变化。文档口径须同步（§0.1、§6） |
| C6 | 数据与逻辑耦合（85 条元组硬编码在脚本里） | 拆出 `server/scripts/data/specialized_banks.py` 纯数据模块；逻辑侧用 `QuestionSpec.from_tuple()` 承接，**保持既有元组字面量零改写**，迁移成本最低 |

### 1.3 架构模式

- **分层**：`data/`（纯数据）→ `_bank_common.py`（基础设施：ApiClient / BankRepo / Normalizer）→ 应用脚本（Injector / QaScanner / DedupPlanner / SmokeVerifier）。
- **Plan–Apply 两阶段**（借鉴 Terraform）：所有写操作先出计划再执行，`--dry-run` 为默认值。这是本轮防止 §0.2 事故重演的关键机械保障。
- **只读与可写严格分离**：`scan` 子命令物理上不含写路径；写能力集中在 `dedup` / `canonicalize` 且需 `--apply`。
- **零新增依赖**：全部使用标准库。

---

## 2. 文件清单

### 2.1 新增

| 相对路径 | 用途 |
|---|---|
| `server/scripts/_bank_common.py` | 基础设施层：`ApiClient`（登录/请求/建题/计数）、`BankRepo`（SQLite 只读查询 + 备份 + 受控写）、`Normalizer`（题干/类型/难度/答案/选项归一）。被其余脚本共同引用 |
| `server/scripts/data/__init__.py` | 数据包声明（空） |
| `server/scripts/data/specialized_banks.py` | 纯数据模块：由现脚本 `QUESTIONS` 字典**原样迁出**（85 条元组字面量零改写）。**无需新增题目**——现有数据量经实测已恰好足够（见 §2.5） |
| `server/scripts/data/qa_whitelist.py` | 质检白名单：固化 §0.3(c) 三条已人工核实的假阳性（按 question_id + 规则名），防止后续误判误改 |
| `server/scripts/qa_question_bank.py` | 质检工具，三个子命令：`scan`（只读筛查出报告）/ `dedup`（软删除重复题）/ `verify`（冒烟校验）。含 `canonicalize` 开关处理枚举大小写 |
| `docs/qa_cs408_report.md` | **P0-2 交付物**：CS408 质检清单（99 题分级结论 + 6 组重复题处置 + 假阳性举证） |
| `docs/system_design.md` | 本文档 |
| `docs/class-diagram.mermaid` | 类图（§3 抽取） |
| `docs/sequence-diagram.mermaid` | 时序图（§4 抽取） |

### 2.2 修改

| 相对路径 | 改动 |
|---|---|
| `server/scripts/expand_specialized_banks.py` | **重构为幂等注入器**：题目数据外移至 `data/`；接入 `BankInjector`；新增 `--dry-run`（默认）/`--apply`/`--target N`/`--subject CODE`；输出 inserted/skipped/failed 三段式报告。**这是本轮最关键的一处改造（对策 C1）** |
| `项目完善文档.md` | 按 §0.1 与 §6 更新各科目达成状态、总题数口径、去重与规范化说明 |

### 2.3 删除（`git rm`，P1 技术债）

已 `git ls-files` 确认 6 个文件均被跟踪，且已全仓 grep（排除 `node_modules`）确认**零引用、零导入、零 CI 编排引用**，可安全删除：

| 相对路径 |
|---|
| `final_fix.py` |
| `fix_all_files.py` |
| `fix_all_models.py` |
| `fix_files_v2.py` |
| `smart_fix.py` |
| `server/_migrate_multi_subject.py` |

> 当前工作区仅 3 项未跟踪：`.workbuddy/`、`server/scripts/expand_specialized_banks.py`、`项目完善文档.md`，无未提交的修改冲突，删除操作干净。

### 2.4 明确不改动

`server/app/**`（含 `admin.py`、`questions.py`、`models/question.py`、`schemas/question.py`）本轮**一行不动**。所有数据操作在 `scripts/` 层完成，零生产代码风险。

### 2.5 ✅ 注入计划已预先实测验证（无需新增题目）

我用 AST 解析现脚本 `QUESTIONS` 并与数据库做归一化题干比对，**预演了 T01 的 `--dry-run` 输出**：

| code | 脚本数据量 | DB 现有 | 幂等跳过 | **待插入** | **最终** | 目标 |
|---|---|---|---|---|---|---|
| `396` | 21 | 31 | 21 | **0** | 31 | ≥30 ✅ |
| `199` | 22 | 30 | 22 | **0** | 30 | ≥30 ✅ |
| `431` | 21 | 30 | 21 | **0** | 30 | ≥30 ✅ |
| `law_base` | 21 | 15 | 6 | **15** | **30** | ≥30 ✅ |

**两个关键结论：**

1. **现有脚本的 85 条题目数据恰好足够，工程师无需新编写任何题目。** law_base 剩余 15 条（1982宪法/法律面前人人平等/罪刑法定/最高行政机关/公民基本权利/唐律疏议/铸刑书/法经/三法司/2 条判断题/1 条多选/法治核心/法律关系三要素/民族区域自治）与既有 9 条 `prof` 题（宪法修改/民事法律行为/代理/知识产权/刑法主刑/民诉举证/法定解除/汽车抵押/诚实信用）**主题完全不重叠**，无冲突。
2. 该表即 T01 `--dry-run` 的期望输出，可直接作为验收断言。

> ⚠️ 但请注意：**这 4 个数字（0/0/0/15）成立的前提正是幂等机制生效**。若幂等实现有误，实际会插入 21/22/21/21 = 85 条（其中 70 条是重复题）。因此 T01 的幂等回归测试（重复 `--apply` 必须 `inserted=0`）是不可省略的验收项。

---

## 3. 数据结构与接口

### 3.1 类图

见 `docs/class-diagram.mermaid`（内容同下）。

```mermaid
classDiagram
    class QuestionSpec {
        +str type
        +str difficulty
        +str content
        +dict options
        +str answer
        +str analysis
        +str source
        +int year
        +from_tuple(t: tuple) QuestionSpec
        +to_api_body(subject_id: str) dict
        +validate() list[str]
    }
    class Finding {
        +str level
        +str rule
        +str question_id
        +str subject_code
        +str content_head
        +str detail
        +str suggestion
    }
    class DedupAction {
        +str keep_id
        +list~str~ drop_ids
        +str subject_code
        +int total
    }
    class Normalizer {
        <<static>>
        +norm_content(s) str
        +norm_type(s) str
        +norm_difficulty(s) str
        +norm_answer(s) str
        +norm_options(o) dict
        +is_choice_type(t) bool
    }
    class ApiClient {
        -str base_url
        -str _token
        +login(email, pwd) str
        +request(method, path, body, auth) dict
        +get_subject_map() dict
        +create_question(body) dict
        +count_questions(subject_id) int
        +health() dict
    }
    class BankRepo {
        -str db_path
        +backup() str
        +subject_map() dict
        +existing_contents(subject_id) set~str~
        +fetch_questions(subject_code) list~Row~
        +soft_delete(ids) int
        +update_fields(qid, answer, analysis) int
        +canonicalize_enums() dict
    }
    class BankInjector {
        +plan(target) dict
        +execute(plan, apply) dict
        +report(result) str
    }
    class QaScanner {
        +scan(subject_code) list~Finding~
        +render_report(findings, stats) str
    }
    class DedupPlanner {
        +plan(subject_code) list~DedupAction~
        +apply(actions) int
    }
    class SmokeVerifier {
        +verify_health() bool
        +verify_bank_counts(expected) dict
        +verify_quiz_flow(subject_id) bool
    }
    BankInjector --> ApiClient : 写入走 HTTP API
    BankInjector --> BankRepo : 读已存在题干做幂等
    BankInjector ..> QuestionSpec
    QuestionSpec ..> Normalizer
    QaScanner --> BankRepo : 只读扫描
    QaScanner ..> Finding
    DedupPlanner --> BankRepo : 读 + 软删除
    DedupPlanner ..> DedupAction
    SmokeVerifier --> ApiClient
    BankRepo ..> Normalizer
```

### 3.2 题目元组结构（`data/specialized_banks.py` 契约）

沿用现有 7 元组顺序，**不改写既有 85 条字面量**；`year` 由 `QuestionSpec` 默认补 2025：

```
QUESTIONS: dict[str, list[tuple]]
   key   = subject.code            # "396" | "199" | "431" | "law_base"
   value = list of 7-tuple:
     ( type      : str    # single_choice | multiple_choice | true_false
     , difficulty: str    # easy | medium | hard
     , content   : str    # 题干
     , options   : dict   # {"A": "...", "B": "..."}  —— 必须 dict，见 C4
     , answer    : str    # "B" 或多选 "A,B,C"
     , analysis  : str    # 解析
     , source    : str    # "XX题库扩充-2026"
     )
```

### 3.3 关键函数签名

```python
# ── _bank_common.py ────────────────────────────────────────────
class ApiClient:
    def __init__(self, base_url: str = "http://localhost:8000") -> None: ...
    def health(self) -> dict: ...
    def login(self, email: str = "admin@test.com",
              pwd: str = "Admin123456") -> str: ...
    def request(self, method: str, path: str,
                body: dict | None = None, auth: bool = True) -> dict: ...
    def get_subject_map(self) -> dict[str, str]:          # {code: subject_id}
        ...
    def create_question(self, body: dict) -> dict:        # POST /api/v1/admin/questions
        ...
    def count_questions(self, subject_id: str | None = None) -> int:
        ...                                               # GET /api/v1/questions/count

class BankRepo:
    def __init__(self, db_path: str = "server/kaoyan_dev.db") -> None: ...
    def backup(self) -> str: ...                          # -> ".bak-<ts>" 路径
    def subject_map(self, active_only: bool = True) -> dict[str, str]: ...
    def existing_contents(self, subject_id: str) -> set[str]: ...   # 归一化后题干集合
    def fetch_questions(self, subject_code: str | None = None) -> list[sqlite3.Row]: ...
    def soft_delete(self, ids: list[str]) -> int: ...     # UPDATE is_active=0
    def update_fields(self, qid: str, answer: str | None = None,
                      analysis: str | None = None) -> int: ...   # 列白名单
    def canonicalize_enums(self) -> dict[str, int]: ...   # {"type": n1, "difficulty": n2}

class Normalizer:
    @staticmethod
    def norm_content(s: str) -> str: ...       # strip + 压缩空白 + 全角→半角标点
    @staticmethod
    def norm_type(s: str) -> str: ...          # "SINGLE_CHOICE" -> "single_choice"
    @staticmethod
    def norm_difficulty(s: str) -> str: ...    # "MEDIUM" -> "medium"
    @staticmethod
    def norm_answer(s: str) -> str: ...        # " b , a " -> "A,B"（大写/去空格/升序）
    @staticmethod
    def norm_options(o) -> dict: ...           # list[{key,text}] -> {"A": "..."}
    @staticmethod
    def is_choice_type(t: str) -> bool: ...    # single/multiple/true_false

# ── expand_specialized_banks.py ───────────────────────────────
class BankInjector:
    def plan(self, target: int = 30) -> dict: ...
    #   -> {code: {"current": int, "to_insert": list[QuestionSpec],
    #              "skipped_dup": int, "gap_after": int}}
    def execute(self, plan: dict, apply: bool = False) -> dict: ...
    #   -> {code: {"inserted": int, "skipped": int, "failed": list[tuple]}}

def main(argv: list[str] | None = None) -> int: ...
#   --dry-run(默认) / --apply / --target N / --subject CODE / --base-url URL

# ── qa_question_bank.py ───────────────────────────────────────
class QaScanner:
    def scan(self, subject_code: str) -> list[Finding]: ...
    def render_report(self, findings: list[Finding], stats: dict) -> str: ...

class DedupPlanner:
    def plan(self, subject_code: str | None = None) -> list[DedupAction]: ...
    def apply(self, actions: list[DedupAction]) -> int: ...

class SmokeVerifier:
    def verify_health(self) -> bool: ...
    def verify_bank_counts(self, expected: dict[str, int]) -> dict: ...
    def verify_quiz_flow(self, subject_id: str) -> bool: ...

def main(argv=None) -> int: ...
#   子命令: scan | dedup | verify
#   scan  --subject computer_408 [--out docs/qa_cs408_report.md]
#   dedup --subject computer_408 [--dry-run(默认) | --apply] [--canonicalize]
#   verify [--base-url URL]
```

### 3.4 依赖的既有 HTTP 接口（均已实测可用，不修改）

| 方法 | 路径 | 鉴权 | 用途 |
|---|---|---|---|
| GET | `/health` | 否 | 冒烟 |
| POST | `/api/v1/auth/login` | 否 | 取 ADMIN token；body `{email,password}` → `{access_token}` |
| GET | `/api/v1/subjects` | Bearer | 取 `{code: id}` 映射 |
| POST | `/api/v1/admin/questions` | **Bearer ADMIN** | 建题；body 见 `QuestionAdminCreate` |
| GET | `/api/v1/questions/count?subject_id=` | 否（公开） | 计数（仅计 `is_active=1`） |
| GET | `/api/v1/questions/random?subject_id=&count=` | 否 | 刷题核心接口冒烟 |

### 3.5 质检规则表（`QaScanner`）

| 规则 | 级别 | 判据 | 实测命中 |
|---|---|---|---|
| `R1_structural` | ERROR | 必填字段空 / `options` 非 dict / 选择题 `options` 少于 2 项 | 0 |
| `R2_answer_in_options` | ERROR | 选择题 `answer` 字母集合 ⊄ `options` 键集合（`blank/short_answer/essay` 豁免） | 0 |
| `R3_letter_conflict` | ERROR | 解析显式点名字母集合 ∩ `answer` = ∅ | 0（覆盖率仅 7%，不可单独作结论） |
| `R4_text_overlap` | **WARN** | 某干扰项文本与解析重合度 > 正确项重合度 | 3（全部白名单假阳性） |
| `R5_enum_casing` | WARN | `type`/`difficulty` ≠ 其小写形式 | 151（全平台） |
| `R6_duplicate` | ERROR | 同 `subject_id` 下归一化题干重复 | CS408 18 行 / 全平台 26 行 |

> `R4` 级别刻意定为 WARN 而非 ERROR，并强制人工复核——这是 §0.3 的直接教训。

---

## 4. 程序调用流程（时序）

完整四阶段时序见 `docs/sequence-diagram.mermaid`。核心执行序列摘要：

```mermaid
sequenceDiagram
    autonumber
    actor Eng as 工程师
    participant CLI as expand_specialized_banks.py
    participant Inj as BankInjector
    participant Repo as BankRepo
    participant Api as ApiClient
    participant Srv as FastAPI :8000
    participant DB as kaoyan_dev.db

    rect rgb(235,245,255)
    note over Eng,DB: 阶段一 P0-1 幂等补题（law_base +15）
    Eng->>CLI: --dry-run
    CLI->>Api: health() / login()
    Api->>Srv: GET /health, POST /auth/login
    Srv-->>Api: healthy + access_token
    CLI->>Inj: plan(target=30)
    Inj->>Repo: subject_map() + existing_contents()
    Repo->>DB: SELECT content FROM questions WHERE subject_id=?
    DB-->>Repo: 已有题干集合
    Inj->>Inj: norm_content 比对过滤
    Inj-->>Eng: law_base:+15 / 396,199,431: 已达标跳过
    Eng->>CLI: --apply
    loop 仅计划内 15 题
        Inj->>Api: create_question(body)
        Api->>Srv: POST /api/v1/admin/questions
        Srv->>DB: INSERT
    end
    CLI->>Api: count_questions(law_base) -> 30 ✅
    end

    rect rgb(240,255,240)
    note over Eng,DB: 阶段二 P0-2 质检（只读举证）
    Eng->>CLI: qa_question_bank.py scan --subject computer_408
    CLI->>Repo: fetch_questions("computer_408") -> 99 rows
    CLI->>CLI: R1~R6 六条规则 + 白名单降级
    CLI-->>Eng: docs/qa_cs408_report.md
    Eng->>Eng: 人工确认（仅确认项才修正）
    end

    rect rgb(255,248,235)
    note over Eng,DB: 阶段三 去重 + 枚举规范化（写库）
    Eng->>CLI: dedup --dry-run -> 6 组/18 行
    Eng->>CLI: dedup --apply --canonicalize
    CLI->>Repo: backup() -> .bak-<ts>
    CLI->>Repo: soft_delete(18) + canonicalize_enums(151)
    Repo->>DB: BEGIN; UPDATE...; COMMIT
    end

    rect rgb(250,240,255)
    note over Eng,Srv: 阶段四 P1 清理 + 冒烟
    Eng->>Eng: git rm 6 个遗留脚本
    Eng->>Srv: 重启服务
    Eng->>CLI: verify
    CLI->>Api: /health + /questions/count + /questions/random
    Srv-->>CLI: healthy / 430 / 5 题
    CLI-->>Eng: 冒烟通过 ✅
    end
```

**关键顺序约束**：
1. `plan` 必须先于 `execute`，且 `--dry-run` 为默认（防 §0.2 事故）。
2. 任何写库前必须 `backup()`。
3. 清理脚本（阶段四）与数据变更（阶段一~三）解耦，但**冒烟必须在全部变更之后**执行一次，覆盖最终状态。
4. 枚举规范化后建议重启服务，避免 ORM 连接层观测不一致。

---

## 5. Anything UNCLEAR / 已决策事项

任务书列出的 3 项"待确认"，我基于实测事实直接决策如下：

| 待确认项 | **决策** | 依据 |
|---|---|---|
| 复用 `expand_specialized_banks.py` vs 新建标准化脚本 | **重构复用**（保留路径与文件名，逻辑替换为幂等 Plan-Apply，数据外移 `data/`） | 该脚本 85 条题目数据已人工核对且大部分已成功入库；重写会丢弃这份资产。但**必须重构**——原脚本无幂等性是 §0.2 高危点，不可原样重跑 |
| CS408 矛盾题以"解析逻辑"为权威判据 | **原则采纳，但本轮预期修正数为 0** | 实测 0 条结构性/字母冲突缺陷；3 条启发式命中经逐条核对全为假阳性（§0.3c）。已固化白名单，**禁止自动改答案** |
| 新增题 `source` 用「XX题库扩充-2026」 | **采纳并已既成事实** | 现网 `396/199/431/law_base` 已有 70 条使用该规范（`经济类联考题库扩充-2026` 等），补题沿用同一规范以保证 `source` 口径可追溯 |

### 仍需产品/主理人确认（不阻塞开发，默认按下列执行）

| # | 事项 | 默认执行 |
|---|---|---|
| U1 | **PRD 数据源已过期**（§0.1）。P0-1 从"4 个科目补 73 题"缩为"1 个科目补 15 题" | 按实测执行，仅补 `law_base`；`396/31`、`199/30`、`431/30` 视为已达标 |
| U2 | **P0-2 语义变更**：CS408 无答案错误，真实缺陷是 18 行重复题 | 交付"质检报告 + 去重"，修正数 0；若产品坚持要"改出几道题"，我建议拒绝——那是数据劣化 |
| U3 | 去重范围。PRD 限定 CS408（18 行），但全平台另有 8 行冗余 | 本轮**仅处置 CS408 18 行**（守 PRD 边界）；其余 8 行写入报告作为 P2 待办 |
| U4 | 去重使 CS408 由 99 → 81，总量 433 → 430，与 PRD"不改既有 381 题"表述冲突 | 以"去重是质量修复而非内容变更"解释，文档口径按 §6 更新 |
| U5 | 枚举大小写规范化（151 行）是否纳入本轮 | **建议纳入 P1**（§0.4，真实功能缺陷、一条 UPDATE、收益明确）。若产品否决则降为 P2，仅在报告中举证 |
| U6 | `POST /admin/seed-questions` 无幂等保护（18 行重复的根因） | 本轮**不改生产代码**，仅在报告中记录根因；建议下轮加 `(content, source)` 幂等或限制为 dev-only |
| U7 | `admin.py:require_admin()` 引用了未导入的 `status`（`NameError`） | 潜在缺陷：非 ADMIN 调用会得 500 而非 403。本轮不动生产代码，记为 P2 |

---

## Part B：任务分解

## 6. 预期最终状态（验收基线）

| 科目 code | 当前 active | 变更 | **目标 active** |
|---|---|---|---|
| `political_2024` | 101 | — | 101 |
| `computer_408` | 99 | 软删除 18 行重复 | **81** |
| `math_1` | 72 | — | 72 |
| `english_1` | 55 | — | 55 |
| `396` | 31 | — | 31 |
| `199` | 30 | — | 30 |
| `431` | 30 | — | 30 |
| `law_base` | 15 | **+15** | **30** |
| **合计** | **433** | −18 +15 | **430** |

其他基线：8 个有效科目全部 ≥30 题；`type`/`difficulty` 全部为小写规范值（151 行修正）；6 个遗留脚本删除；`/health` healthy；`/questions/random` 正常返回。

---

## 7. 依赖包列表

**无需任何第三方依赖**——全部使用 Python 标准库：

```
urllib.request, urllib.error   HTTP 调用（沿用现脚本方案，避免引入 requests）
json                           请求/响应与 options 序列化
sqlite3                        只读查询、软删除、枚举规范化
dataclasses                    QuestionSpec / Finding / DedupAction
argparse                       子命令与 --dry-run/--apply
re                             题干归一、解析字母抽取、分词
shutil, pathlib, datetime      数据库备份与时间戳
sys, os                        退出码与路径解析
```

- `server/requirements.txt` **无需改动**。
- 脚本以 Python 3.11 运行（现网 `__pycache__` 为 cpython-311/313，均满足 `dataclasses`/`X | None` 语法要求）。

---

## 8. 任务列表（有序、含依赖）

> 共 5 个任务，均由 **工程师（Engineer）** 执行；质检确认环节需 **产品经理** 会签。

### T01 · 脚本基础设施 + 幂等注入器 + 补齐 law_base

- **负责人**：工程师（Engineer）
- **依赖**：无
- **优先级**：**P0**
- **源文件**：
  - `server/scripts/_bank_common.py`（新增：`ApiClient` / `BankRepo` / `Normalizer`）
  - `server/scripts/data/__init__.py`、`server/scripts/data/specialized_banks.py`（新增：从现脚本**原样迁出** `QUESTIONS`，无需新增题目）
  - `server/scripts/expand_specialized_banks.py`（重构：`BankInjector` + Plan-Apply + `--dry-run` 默认）
- **要点**：
  1. **幂等是硬要求**（§0.2）：注入前按归一化题干比对，已存在即 skip。
  2. **无需编写新题**（§2.5 已实测验证）：law_base 现有 15 题中 6 题来自脚本前 6 条须被 skip，剩余 15 条插入后恰好达 30。
  3. 新题 `type` 仅限 `single_choice/multiple_choice/true_false`；`options` 必须 dict；`source` 用 `法学基础题库扩充-2026`。
  4. 先 `--dry-run` 核对计划，再 `--apply`。
- **验收**：
  - `--dry-run` 输出须与 §2.5 表格逐格一致：`law_base to_insert=15`，`396/199/431` 均 `to_insert=0`。
  - `--apply` 后 `GET /questions/count?subject_id=<law_base>` = **30**。
  - **再次执行 `--apply` 必须 `inserted=0`**（幂等回归测试，本任务核心验收项）。
  - 全平台总量 = 448（433+15），去重前。

### T02 · 质检扫描器 + CS408 质检报告

- **负责人**：工程师（Engineer）执行，**产品经理会签结论**
- **依赖**：无（只读，可与 T01 并行）
- **优先级**：**P0**
- **源文件**：
  - `server/scripts/qa_question_bank.py`（新增：`QaScanner` + `scan` 子命令 + R1~R6 规则）
  - `server/scripts/data/qa_whitelist.py`（新增：固化 §0.3c 三条假阳性）
  - `docs/qa_cs408_report.md`（新增：交付物）
- **要点**：
  1. **脚本绝不自动改数据**，只出分级清单与举证。
  2. `R4_text_overlap` 定为 WARN；命中白名单降级为 INFO 并附"已核实正确"说明。
  3. 报告须覆盖全部 99 题的结论（而非只列异常），以举证"全量核对"。
- **验收**：
  - `docs/qa_cs408_report.md` 生成，含：99 题分级汇总表、6 组重复题清单、3 条假阳性举证、根因说明（`seed-questions` 无幂等）。
  - ERROR 级（R1/R2/R3）命中数 = 0，与本设计 §0.3 结论一致。
  - 产品经理确认"本轮 answer/analysis 修正数 = 0"或明确指出需修正的具体题目 id。

### T03 · CS408 去重 + 枚举大小写规范化

- **负责人**：工程师（Engineer）
- **依赖**：**T02**（须依据已确认的重复清单执行）
- **优先级**：**P0**
- **源文件**：
  - `server/scripts/qa_question_bank.py`（扩展：`DedupPlanner` + `dedup` 子命令 + `--canonicalize`）
  - `server/scripts/_bank_common.py`（扩展：`backup()` / `soft_delete()` / `update_fields()` / `canonicalize_enums()`）
  - `docs/qa_cs408_report.md`（追加实际处置结果）
- **要点**：
  1. 写库前必须 `backup()` 生成 `kaoyan_dev.db.bak-<ts>`。
  2. 去重策略：同题干保留 `created_at` **最早**一条，其余 `is_active=0`（软删除，可回滚）。
  3. `PRAGMA busy_timeout=5000`，短事务，规避与在线服务的 SQLite 锁竞争。
  4. 仅处置 `computer_408`（守 PRD 边界，见 U3）；其余 8 行仅报告。
  5. 枚举规范化按 U5 决策执行（默认纳入）。
- **验收**：
  - `dedup --dry-run` 列出 6 组 / 18 行待删。
  - `--apply` 后 `GET /questions/count?subject_id=<computer_408>` = **81**。
  - `SELECT COUNT(*) FROM questions WHERE type<>lower(type) OR difficulty<>lower(difficulty)` = **0**。
  - CS408 内已无 `is_active=1` 的重复题干。
  - 备份文件存在且可回滚。

### T04 · 遗留脚本清理 + 冒烟回归

- **负责人**：工程师（Engineer）
- **依赖**：**T01, T03**（冒烟须覆盖最终数据状态）
- **优先级**：**P1**
- **源文件**（删除）：
  - `final_fix.py`、`fix_all_files.py`、`fix_all_models.py`、`fix_files_v2.py`、`smart_fix.py`
  - `server/_migrate_multi_subject.py`
  - `server/scripts/qa_question_bank.py`（扩展：`SmokeVerifier` + `verify` 子命令）
- **要点**：
  1. 用 `git rm`（6 个文件均被跟踪，已确认零引用）。
  2. 删除前后各跑一次冒烟；删除后重启服务再验证。
- **验收**：
  - `git status` 显示 6 个文件为 deleted，无其他意外变更。
  - `/health` = `{"status":"healthy"}`。
  - `GET /api/v1/questions/count` = **430**。
  - `GET /api/v1/questions/random?subject_id=<law_base>&count=5` 返回 5 题且无 500（验证 `options` 均为 dict）。
  - `POST /api/v1/auth/login` 正常取 token。

### T05 · 文档更新与分类标签提交

- **负责人**：工程师（Engineer）
- **依赖**：**T01, T02, T03, T04**
- **优先级**：**P2**
- **源文件**：
  - `项目完善文档.md`（更新各科目达成状态、总量口径 430、去重与规范化说明）
  - `docs/system_design.md`、`docs/class-diagram.mermaid`、`docs/sequence-diagram.mermaid`、`docs/qa_cs408_report.md`
  - `server/scripts/**`（全部本轮脚本）
- **要点**：文档口径必须与 §6 一致，并显式说明"总量由 433 变为 430 系去重所致，非内容删减"。
- **验收**：
  - `项目completion` 文档中 8 个有效科目均标注 ≥30 达成。
  - 提交信息带分类标签，建议拆分为多次提交：
    ```
    feat(question-bank): 幂等补齐 law_base 专业课题库至 30 题
    fix(data-quality): 软删除 CS408 18 行重复题并规范化 type/difficulty 枚举
    chore(cleanup): 移除 6 个一次性历史编码修复脚本
    docs: 补充本轮系统设计、CS408 质检报告与题库达成状态
    ```
  - `git status` 干净（除 `.workbuddy/`）。

---

## 9. 任务依赖图

```mermaid
graph TD
    T01["T01 · P0<br/>脚本基础设施 + 幂等注入器<br/>law_base 15→30<br/><i>_bank_common / data / expand</i>"]
    T02["T02 · P0<br/>质检扫描器 + CS408 报告<br/>只读举证 99 题<br/><i>qa_question_bank / whitelist</i>"]
    T03["T03 · P0<br/>CS408 去重 18 行<br/>+ 枚举规范化 151 行<br/><i>dedup / canonicalize</i>"]
    T04["T04 · P1<br/>删除 6 个遗留脚本<br/>+ 冒烟回归<br/><i>git rm / verify</i>"]
    T05["T05 · P2<br/>文档更新<br/>+ 分类标签提交"]

    T01 --> T04
    T02 --> T03
    T03 --> T04
    T01 --> T05
    T02 --> T05
    T03 --> T05
    T04 --> T05

    PM{{"产品经理会签<br/>修正数 = 0 ?"}}
    T02 --> PM
    PM --> T03

    style T01 fill:#dbeafe,stroke:#2563eb,stroke-width:2px
    style T02 fill:#dcfce7,stroke:#16a34a,stroke-width:2px
    style T03 fill:#fef3c7,stroke:#d97706,stroke-width:2px
    style T04 fill:#f3e8ff,stroke:#9333ea,stroke-width:2px
    style T05 fill:#f1f5f9,stroke:#64748b,stroke-width:2px
    style PM fill:#fee2e2,stroke:#dc2626,stroke-width:2px
```

**并行机会**：T01 与 T02 无依赖关系，可并行开工（T02 为只读扫描）。T03 需等 T02 的清单与产品会签。

---

## 10. 共享知识 / 跨文件约定

以下约定为**强制**，所有脚本与数据文件必须遵守（多数已由实测数据验证）：

### 10.1 数据格式约定

| 字段 | 约定 | 实测依据 |
|---|---|---|
| `options` | **必须 `dict`**，形如 `{"A": "文本", "B": "文本"}`。**禁止 `list[{key,text}]`** | 现网 406 条非空 `options` 全为 dict。`QuestionResponse.options: Optional[Dict[str,str]]`，写入 list 会使 `/questions/random` 抛 500 |
| `answer`（单选） | 单个大写字母，如 `"B"` | — |
| `answer`（多选） | 大写字母 + 半角逗号、无空格、按字母升序，如 `"A,B,C"` | 现网 `A,B,C`(23)、`A,B,D`(7)、`A,B,C,D`(6) 均为此格式 |
| `answer`（判断题） | `"A"` = 正确、`"B"` = 错误 | 配合 `options={"A":"正确","B":"错误"}` |
| `type` | **小写枚举值**：`single_choice` / `multiple_choice` / `true_false` / `blank` / `short_answer` / `essay`。本轮新增题仅用前 3 种 | 现网 151 行误用大写枚举名，T03 统一修正 |
| `difficulty` | **小写**：`easy` / `medium` / `hard` | 现网 2 行 `MEDIUM`，T03 修正 |
| `source` | 新增题统一 `「XX题库扩充-2026」`，如 `法学基础题库扩充-2026` | 现网已有 70 条遵循此规范 |
| `year` | 新增题统一 `2025`（整数） | 沿用现脚本 |
| `is_active` | `1` = 有效；去重用 `0` 软删除，**不做物理删除** | `/questions/count` 与 `/questions/random` 均过滤 `is_active==True` |

### 10.2 比对与归一约定

- **题干去重键** = `Normalizer.norm_content(content)`：`strip()` + 连续空白压缩为单空格 + 全角标点转半角。**同一 `subject_id` 内**比对（跨科目同题干不算重复）。
- **枚举比对**统一走 `norm_type()` / `norm_difficulty()`（小写化），**禁止裸字符串 `==`**——现网大小写混存会导致漏匹配。
- **答案比对**统一走 `norm_answer()`（大写 + 去空格 + 升序），避免 `"A,B"` 与 `"B, A"` 被判为不同。
- **`options` 键比对**统一大写。

### 10.3 脚本行为约定

- 所有写库/写库外部状态的脚本，**`--dry-run` 必须是默认值**，`--apply` 显式开启。
- 任何 SQLite 写操作前必须 `BankRepo.backup()`。
- `BankRepo.update_fields()` 采用**列白名单**，仅允许 `answer` / `analysis` / `is_active`，防止误改 `content`/`options`。
- 退出码：`0` 成功；`1` 有 ERROR 级发现；`2` 参数/环境错误（服务不可达、DB 不存在）。
- 脚本从仓库根目录执行：`python server/scripts/xxx.py`；DB 路径默认 `server/kaoyan_dev.db`，可用 `--db` 覆盖。

### 10.4 环境约定

- 服务地址 `http://localhost:8000`，dev DB `server/kaoyan_dev.db`（`.env`: `DATABASE_URL=sqlite+aiosqlite:///./kaoyan_dev.db`）。
- 管理员 `admin@test.com` / `Admin123456`；token 由 `POST /api/v1/auth/login` 取，放 `Authorization: Bearer <token>`。
- 注意 `server/kaoyan.db` 是 **0 字节的废弃文件**，勿误连；本轮不删（不在 PRD 范围），记为 P2。
- 有效科目 `is_active=1` 共 8 个；`political2`/`political3`/`politics` 为 `is_active=0` 旧科目且题数为 0，**本轮完全不触碰**。

### 10.5 禁止事项

1. ❌ **禁止原样重跑旧版 `expand_specialized_banks.py`**（会灌 64 条重复题，§0.2）。
2. ❌ **禁止依据 `R4_text_overlap` 命中自动修改答案**（3 条命中全为假阳性，会把正确题改错，§0.3c）。
3. ❌ 禁止修改 `server/app/**` 生产代码。
4. ❌ 禁止物理 `DELETE` 题目行；统一软删除。
5. ❌ 禁止新增第三方依赖。
6. ❌ 禁止改动 `is_active=0` 的旧科目与 `knowledge_points` 表。
7. ❌ 禁止调用 `POST /api/v1/admin/seed-questions`（无幂等，正是 18 行重复的根因）。


