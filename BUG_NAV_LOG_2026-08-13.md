# 日志：答题导航跨题型跳题 + 答题卡题型计数错误（2026-08-13）

> 目的：记录本次 bug 现象、根因、修复方案与验证结果，便于下次查阅与继续推进。

## 一、用户反馈（现象）

1. **导航跳题型**：进行多科目测试时，在某一「单选题」上点击「下一题」（该题**不是**该题型最后一题），结果跳到了「多选题」，而不是下一道单选题。
2. **答题卡计数错误**：答题卡底部显示 `题型：单选16 · 多选17 · 分析题5`，但该题实际选题为 `单选24 · 多选14`（以政治为例）。即答题卡显示的是「计划模板」的题量，不是真实抽到的题量。

## 二、根因分析

### Bug 1：跨题型跳题

- 前端 `PracticePage.tsx` 的 `buildSubjectGroups()`（约 line 115/124）只按 `subject_id` 过滤分组，**不对组内题做题型排序**，直接沿用入参 `questions` 的顺序。
- 「下一题」按钮逻辑（`goToGroupQuestion(currentGroupIdx, currentIdxInGroup + 1)`，约 line 1337）是按**组内原始索引 +1** 推进的。
- 当组内题目顺序为「交错」排列（如 `s1, m1, s2, m2 …`）时，`+1` 会落到相邻的不同题型上 → 表现为「点下一题跳到别的题型」。
- **交错顺序从哪来？**
  - 新建测试（`startTest` → 后端 `_select_questions_multi`，`tests.py:216`）会按 `QUESTION_TYPE_ORDER` 排序，返回题型连续（如 24 单选 → 14 多选），此路径正常。
  - 但**刷新/恢复会话**走 `getSessionDetail`（`tests.py:688` `get_test_session_detail`）：`select(Question).where(Question.id.in_(question_ids))` **没有 `order_by`**，返回顺序由 DB 行序（插入顺序）决定 = 题型交错。前端此前原样透传该顺序 → 跳题型 bug 复现。
- 答题卡本身在渲染时**按题型重新分组**显示（line ~1400 的 `byType` Map + `QUESTION_TYPE_ORDER` 排序），所以视觉上题型是成块排列的，把底层交错顺序「藏」了起来，但导航用的是原始交错顺序，于是出现矛盾。

### Bug 2：答题卡题型计数错误

- 答题卡底部计数行（`PracticePage.tsx` 约 line 1466）原代码为：
  ```ts
  `题型：${getKaoyanPlan(currentGroup.subject).types.map(t => `${t.name}${t.count}`).join(' · ')}`
  ```
  它取的是 **`getKaoyanPlan()` 计划模板**（政治模板 = 单选16/多选17/分析5），而不是当前这组题里**真实抽到**的题型分布。
- 实际 `_select_questions_multi` 对政治抽 38 题时，池中单选 24、多选 14、分析 0，于是真实应为 `单选24 · 多选14`。计划模板与真实抽题不一致 → 显示错误。

## 三、修复方案（已实施）

### 修复 1：组内按题型排序（根治跳题）

`client/src/pages/PracticePage.tsx` 的 `buildSubjectGroups()` 中，对每个分组 `qs` 做题型排序：

```ts
const qs = dedupQuestions.filter(q => q.subject_id === sid)
if (qs.length === 0) continue
// 按题型排序，保证「下一题」在同一题型内顺序推进，不会跨题型跳题
qs.sort((a, b) => (QUESTION_TYPE_ORDER[a.type] ?? 99) - (QUESTION_TYPE_ORDER[b.type] ?? 99))
groups.push({ subjectId: sid, subject, questions: qs })
```

- `QUESTION_TYPE_ORDER` 为模块级常量（single_choice→0 … essay→5），作用域可直接访问。
- 排序后 `currentGroup.questions` 题型连续（如 `s1..s24, m1..m14`），「下一题」`+1` 恒停在同题型内；仅在题型真正最后一题时（如 s24）才进入下一题型首题（m1），符合预期。
- 该修复对「新建测试」与「刷新恢复」两条路径都生效，前端成为题型连续性的权威来源，不再依赖后端顺序。

### 修复 2：答题卡改用真实题型计数

`PracticePage.tsx` 答题卡底部计数行改为基于 `currentGroup.questions` 实际统计：

```tsx
<Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
  {(() => {
    const order = [...new Set(currentGroup.questions.map(q => q.type))]
      .sort((a, b) => (QUESTION_TYPE_ORDER[a] ?? 99) - (QUESTION_TYPE_ORDER[b] ?? 99))
    return `题型：${order.map(t => `${getQuestionTypeLabel(t)}${currentGroup.questions.filter(q => q.type === t).length}`).join(' · ')}`
  })()}
</Typography>
```

- 显示 `getQuestionTypeLabel()` 的真实题型名（如「单选题」「多选题」「简答题」），计数为该组真实抽题数。
- 例：政治组将正确显示为 `题型：单选题24 · 多选题14`。

## 四、验证

- `tsc --noEmit --project client/tsconfig.json` → **EXIT 0**（无类型错误）。
- 逻辑核对：排序后组内题型连续，「下一题/上一题」按索引推进恒停留同题型；答题卡 chip 点击用 `globalIdx = currentGroup.questions.indexOf(q)`，与排序后数组一致；`isLastInGroup` 判定正常。
- ⚠️ 浏览器工具受策略拦截，未能做可视化端到端点击验证。建议下次人工验证：
  1. 新建多科目测试 → 在某单选题（非末题）点「下一题」→ 应停在下一道单选题。
  2. 浏览器刷新页面（触发 `getSessionDetail` 恢复路径）→ 重复步骤 1，确认恢复路径下也不再跨题型跳题。
  3. 查看答题卡底部计数，确认与真实抽题一致（非计划模板）。

## 五、本次未改动 / 相关上下文（供下次推进）

- **后端 `getSessionDetail`（`tests.py:688`）未加 `order_by`**：目前靠前端排序兜底。若后续希望后端也返回稳定题型顺序，可在此处对 `questions` 做 `sorted(..., key=QUESTION_TYPE_ORDER)`。非必须。
- **逐科提交 / 成绩分析 / 复习计划导出** 等较大功能（前序会话已做大量改造，含 `handleSubmitSubject`、`GET /tests/sessions/{id}/subject-result`、`essay→简答题` 标签、清理 14 道占位题）与本次导航 bug 相互独立，本次未触碰。
- **已知遗留数据问题**：`kaoyan_dev.db` 中存在 31 条 `test_answers` 指向已不存在的 question_id（预存在的孤儿数据，非本次产生），暂未处理，属独立数据治理项。
- **未提交改动**：本次及前序会话大量前端/后端改动均未 `git commit`（延续「不擅自提交」约定），待用户确认后统一提交。

## 六、改动文件清单

- `client/src/pages/PracticePage.tsx`
  - `buildSubjectGroups()`：组内题目按题型排序（修复跳题）。
  - 答题卡底部题型计数：由计划模板改为真实抽题统计（修复计数）。
