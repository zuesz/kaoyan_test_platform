import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Grid, Button,
  Card, CardContent, CardActionArea, FormControl, InputLabel, Select, MenuItem,
  Alert, CircularProgress, Chip, Divider, Checkbox, FormControlLabel, ListItemText,
  Stack, Stepper, Step, StepLabel,
} from '@mui/material'
import {
  BarChart as StatsIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Quiz as ExamIcon,
  Login as LoginIcon,
  Check as CheckIcon,
} from '@mui/icons-material'
import { getSubjects, getQuestionCount, Subject } from '../services/subjectService'
import { startTest, getSessionDetail } from '../services/testService'

// ── 常量定义 ──────────────────────────────────────────────
const MAJOR_CATEGORIES = [
  { value: 'engineering', label: '理工类',  desc: '考数学一/数学二' },
  { value: 'business',    label: '经管类',  desc: '考数学三 + 经管专业课' },
  { value: 'liberal',     label: '文科类',  desc: '不考数学' },
  { value: 'other',       label: '其他专业', desc: '艺体/医学/法学等' },
]

// 各专业类型 → 对应的专业课列表（subjectId 从后端 getSubjects 获取后再匹配）
// 显示用，专业课卡片列表在 Step1 动态展示
const MAJOR_SPECIALIZED: Record<string, { code: string; label: string; desc: string }[]> = {
  engineering: [
    { code: 'computer_408', label: '计算机408', desc: '统考，覆盖数据结构/计组/OS/计网' },
  ],
  business: [
    { code: '396', label: '经济类联考(396)', desc: '396数学+逻辑+写作，含微积分/逻辑/论证有效性' },
    { code: '199', label: '管理类联考(199)', desc: '199初等数学+逻辑+写作，不考高数' },
    { code: '431', label: '431金融学综合', desc: '货币金融/公司金融/国际金融' },
  ],
  liberal: [
    { code: 'law_base', label: '法学基础', desc: '宪法/民法/刑法/知识产权/诉讼法基础' },
  ],
  other: [
    { code: '396', label: '经济类联考(396)', desc: '396数学+逻辑+写作' },
    { code: '199', label: '管理类联考(199)', desc: '199初等数学+逻辑+写作' },
  ],
}

// ── 考研题型结构模板（每科题量 / 题型，参考真实考研真题）──────────
interface KaoYanTypeSpec { name: string; count: number }
interface KaoYanPlan { total: number; types: KaoYanTypeSpec[]; note?: string }

const KAOYAN_PLANS: Record<string, KaoYanPlan> = {
  political_2024: { total: 38, types: [{ name: '单选', count: 16 }, { name: '多选', count: 17 }, { name: '分析题', count: 5 }] },
  english_1:      { total: 48, types: [{ name: '完形', count: 20 }, { name: '阅读', count: 20 }, { name: '新题型', count: 5 }, { name: '翻译', count: 1 }, { name: '写作', count: 2 }] },
  english_2:      { total: 48, types: [{ name: '完形', count: 20 }, { name: '阅读', count: 20 }, { name: '新题型', count: 5 }, { name: '翻译', count: 1 }, { name: '写作', count: 2 }] },
  math_1:         { total: 22, types: [{ name: '选择题', count: 10 }, { name: '填空题', count: 6 }, { name: '解答题', count: 6 }] },
  math_2:         { total: 22, types: [{ name: '选择题', count: 10 }, { name: '填空题', count: 6 }, { name: '解答题', count: 6 }] },
  math_3:         { total: 22, types: [{ name: '选择题', count: 10 }, { name: '填空题', count: 6 }, { name: '解答题', count: 6 }] },
  computer_408:   { total: 47, types: [{ name: '单项选择题', count: 40 }, { name: '综合应用题', count: 7 }] },
  '396':          { total: 57, types: [{ name: '数学', count: 35 }, { name: '逻辑', count: 20 }, { name: '写作', count: 2 }] },
  '199':          { total: 57, types: [{ name: '数学', count: 25 }, { name: '逻辑', count: 30 }, { name: '写作', count: 2 }] },
  '431':          { total: 38, types: [{ name: '选择题', count: 30 }, { name: '计算/论述', count: 8 }] },
  law_base:       { total: 40, types: [{ name: '选择题', count: 20 }, { name: '简答', count: 10 }, { name: '论述/案例', count: 10 }] },
}
const KAOYAN_FALLBACK: KaoYanPlan = { total: 40, types: [{ name: '选择题', count: 25 }, { name: '简答/论述', count: 15 }] }

function getKaoyanPlan(subject: Subject | undefined): KaoYanPlan {
  if (subject?.code && KAOYAN_PLANS[subject.code]) return KAOYAN_PLANS[subject.code]
  if (subject?.category === 'political') return KAOYAN_PLANS.political_2024
  if (subject?.category === 'english')   return KAOYAN_PLANS.english_1
  if (subject?.category === 'math')      return KAOYAN_PLANS.math_1
  return KAOYAN_FALLBACK
}

// 单科实际抽取题量（受题库可用量约束，参考历年考研真题题量）
function planCountForSubject(subject: Subject, available: number): number {
  return Math.min(getKaoyanPlan(subject).total, available)
}

// ── 辅助函数 ──────────────────────────────────────────────
function buildSubjectOrder(
  majorCategory: string,
  englishOn: boolean,
  englishType: string,
  mathOn: boolean,
  mathType: string,
  selectedSpecialized: string,
  subjectMap: Record<string, Subject>,
): string[] {
  const order: string[] = []
  // 政治固定（后端 /subjects 返回 category 为小写 political/english/math/specialized）
  const pol = Object.values(subjectMap).find(s => s.category === 'political')
  if (pol) order.push(pol.id)
  // 英语（按所选版本 englishType 精确匹配 code）
  if (englishOn) {
    const eng = Object.values(subjectMap).find(s => s.code === englishType)
    if (eng) order.push(eng.id)
  }
  // 数学（按所选版本 mathType 精确匹配 code）
  if (mathOn) {
    const math = Object.values(subjectMap).find(s => s.code === mathType)
    if (math) order.push(math.id)
  }
  // 专业课（单选，仅一科）
  if (selectedSpecialized && !order.includes(selectedSpecialized)) {
    order.push(selectedSpecialized)
  }
  return order
}

function buildSelectedIds(
  englishOn: boolean,
  mathOn: boolean,
  selectedSpecialized: string,
): string[] {
    const ids: string[] = []
    // 政治始终参与（后端会话会用它）
    if (englishOn) ids.push('english')
    if (mathOn) ids.push('math')
    if (selectedSpecialized) ids.push(selectedSpecialized)
    return ids
  }

// ── 主组件 ──────────────────────────────────────────────
export default function GuestHomePage() {
  const navigate = useNavigate()

  // 全局状态
  const [step, setStep] = useState(0)
  const [majorCategory, setMajorCategory] = useState('')
  const [loadingSubjects, setLoadingSubjects] = useState(false)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const [subjectMap, setSubjectMap] = useState<Record<string, Subject>>({})
  const [subjectCountMap, setSubjectCountMap] = useState<Record<string, number>>({})

  // Step 1: 科目选择状态
  // 政治固定勾选，无需 state（用 majorCategory 判断是否"考政治"）
  const [englishOn, setEnglishOn] = useState(true)
  const [englishType, setEnglishType] = useState<'english_1' | 'english_2'>('english_1')
  const [mathOn, setMathOn] = useState(true)
  const [mathType, setMathType] = useState<'math_1' | 'math_2' | 'math_3'>('math_1')
  const [selectedSpecialized, setSelectedSpecialized] = useState<string>('')

  // Step 2: 排序
  const [subjectOrder, setSubjectOrder] = useState<string[]>([])

  // Step 3: 配置
  const [testMode] = useState<'MOCK_EXAM'>('MOCK_EXAM')
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  // ── 数据加载 ──────────────────────────────────────────
  useEffect(() => {
    if ((step === 1 || step === 2) && subjects.length === 0 && !loadingSubjects) {
      setLoadingSubjects(true)
      getSubjects()
        .then(subs => {
          // 只保留启用科目，避免选中已停用的重复科目（如“考研政治(旧)”）
          const activeSubs = (subs || []).filter(s => s.is_active !== false)
          setSubjects(activeSubs)
          const map: Record<string, Subject> = {}
          for (const s of activeSubs) map[s.id] = s
          setSubjectMap(map)
          return activeSubs
        })
        .then(subs => {
          return Promise.all(
            (subs || []).map(async s => {
              try {
                const count = await getQuestionCount(s.id)
                return { id: s.id, count }
              } catch {
                return { id: s.id, count: 0 }
              }
            })
          )
        })
        .then(counts => {
          const m: Record<string, number> = {}
          for (const c of counts) m[c.id] = c.count
          setSubjectCountMap(m)
          setLoadingSubjects(false)
        })
        .catch(() => {
          setSubjectError('加载科目失败，请刷新重试')
          setLoadingSubjects(false)
        })
    }
  }, [step])

  // Step 初始化：专业确定时自动勾选推荐的公共课和专业课
  useEffect(() => {
    if (majorCategory && subjects.length > 0) {
      setEnglishOn(true)
      // 数学仅工程类/经管类默认开启；文科/其他默认关闭
      setMathOn(majorCategory === 'engineering' || majorCategory === 'business')
      // 工程默认数学一，经管默认数学三
      setMathType(majorCategory === 'business' ? 'math_3' : 'math_1')
      // 自动勾选专业课推荐（单选：取第一门有题库的）
      const recs = (MAJOR_SPECIALIZED[majorCategory] || []).map(sp => {
        const found = Object.values(subjectMap).find(s => s.code === sp.code)
        return found ? found.id : null
      }).filter(Boolean) as string[]
      setSelectedSpecialized(recs[0] || '')
    }
  }, [majorCategory, subjects.length])

  // 更新 subject_order（联动 majorCategory / english / math / specialized 变化）
  useEffect(() => {
    if (majorCategory) {
      const order = buildSubjectOrder(
        majorCategory, englishOn, englishType, mathOn, mathType,
        selectedSpecialized, subjectMap,
      )
      setSubjectOrder(order)
    }
  }, [step, majorCategory, englishOn, mathOn, englishType, mathType, selectedSpecialized, subjectMap])

  // ── 工具函数 ──────────────────────────────────────────
  const moveSubject = (id: string, direction: 'up' | 'down') => {
    setSubjectOrder(prev => {
      const idx = prev.indexOf(id)
      if (idx < 0) return prev
      const newIdx = direction === 'up' ? idx - 1 : idx + 1
      if (newIdx < 0 || newIdx >= prev.length) return prev
      const next = [...prev]
      ;[next[idx], next[newIdx]] = [next[newIdx], next[idx]]
      return next
    })
  }

  // 实际参与测试的 subject_ids（送后端）
  const getActiveSubjectIds = (): string[] => {
    const ids: string[] = []
    // 政治始终参与（固定勾选）；后端 /subjects 返回 category 为小写
    const pol = Object.values(subjectMap).find(s => s.category === 'political')
    if (pol) ids.push(pol.id)
    // 英语（按所选版本 englishType 精确匹配 code）
    if (englishOn) {
      const eng = Object.values(subjectMap).find(s => s.code === englishType)
      if (eng) ids.push(eng.id)
    }
    // 数学（按所选版本 mathType 精确匹配 code）
    if (mathOn) {
      const math = Object.values(subjectMap).find(s => s.code === mathType)
      if (math) ids.push(math.id)
    }
    // 专业课（单选，仅一科）
    if (selectedSpecialized && !ids.includes(selectedSpecialized)) {
      ids.push(selectedSpecialized)
    }
    return ids
  }

  const handleStartTest = async () => {
    const activeIds = getActiveSubjectIds()
    if (activeIds.length === 0) return
    setStarting(true)
    setStartError(null)
    try {
      const perSubjectCounts: Record<string, number> = {}
      for (const id of activeIds) {
        const sub = subjectMap[id]
        const avail = subjectCountMap[id] || 0
        perSubjectCounts[id] = sub ? planCountForSubject(sub, avail) : 0
      }
      const session = await startTest({
        mode: testMode,
        subject_ids: activeIds,
        subject_order: subjectOrder.length > 0 ? subjectOrder : activeIds,
        per_subject_question_counts: perSubjectCounts,
        shuffle: true,
      })
      const detail = await getSessionDetail(session.id)
      navigate('/practice', {
        state: {
          sessionId: session.id,
          questions: detail.questions,
          answers: detail.answers,
          session: detail.session,
          subjects: detail.subjects,
          mode: testMode,
          subject_ids: activeIds,
          subject_order: subjectOrder.length > 0 ? subjectOrder : activeIds,
        },
      })
    } catch (e: any) {
      setStartError(e?.response?.data?.detail || e?.message || '启动失败')
      setStarting(false)
    }
  }

  // ─── 摘要计算 ──────────────────────────────────────────
  const orderedSubjects = subjectOrder
    .map(id => subjectMap[id])
    .filter(Boolean) as Subject[]

  const totalQuestions = subjectOrder.reduce((sum, id) => {
    const sub = subjectMap[id]
    return sum + (sub ? planCountForSubject(sub, subjectCountMap[id] || 0) : 0)
  }, 0)

  // 专业课列表：从后端拉到的科目中，按名称匹配 MAJOR_SPECIALIZED_LABELS
  const specializedSubjects: { label: string; desc: string; subjectId: string }[] = []
  if (majorCategory) {
    for (const sp of (MAJOR_SPECIALIZED[majorCategory] || [])) {
      const found = Object.values(subjectMap).find(s => s.code === sp.code)
      if (found) {
        const count = subjectCountMap[found.id] || 0
        if (count > 0) { // 只显示有题目的
          specializedSubjects.push({ label: sp.label, desc: sp.desc, subjectId: found.id })
        }
      }
    }
  }

  // ─── 渲染 ─────────────────────────────────────────────
  // 3步：选择专业 → 选择科目 → 配置+开始（答题顺序预览嵌入Step1右侧）
  const stepLabels = ['选择专业', '选择科目', '开始测试']
  const canGoNext = step === 0 ? !!majorCategory
    : step === 1 ? true
    : true

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f0f4f8' }}>
      {/* 顶部导航栏 */}
      <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 2, px: 3, mb: 4 }}>
        <Container maxWidth="lg">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h5" fontWeight="bold">📝 考研全科刷题平台</Typography>
              <Typography variant="body2" sx={{ opacity: 0.85 }}>无需登录，随时开始</Typography>
            </Box>
            {/* 已去除登录/注册入口，游客直接开始 */}
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg">
        <Stepper activeStep={step} sx={{ mb: 4 }} alternativeLabel>
          {stepLabels.map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
        </Stepper>

        {/* ── Step 0: 选择专业类型 ── */}
        {step === 0 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>请选择你的专业类型</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              根据专业类型，我们将为你推荐合适的考试科目组合
            </Typography>
            <Grid container spacing={2}>
              {MAJOR_CATEGORIES.map(cat => (
                <Grid item xs={12} sm={6} key={cat.value}>
                  <Card
                    sx={{
                      border: majorCategory === cat.value ? '2px solid' : '1px solid transparent',
                      borderColor: majorCategory === cat.value ? 'primary.main' : 'divider',
                      transition: 'all 0.2s',
                    }}
                  >
                    <CardActionArea onClick={() => setMajorCategory(cat.value)}>
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="h6" fontWeight="bold">{cat.label}</Typography>
                          {majorCategory === cat.value && <Chip label="已选" color="primary" size="small" />}
                        </Box>
                        <Typography variant="body2" color="text.secondary">{cat.desc}</Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" size="large" disabled={!canGoNext} onClick={() => setStep(1)}>
                下一步：选择科目 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ══════════════════════════════════════════════════
            Step 1: 选择科目（列表选择 + 联动专业课）
            左侧：科目选择区 | 右侧：实时摘要
        ══════════════════════════════════════════════════ */}
        {step === 1 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>选择要测试的科目</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              根据「{MAJOR_CATEGORIES.find(c => c.value === majorCategory)?.label}」推荐科目，可自行调整
            </Typography>

            {subjectError && <Alert severity="error" sx={{ mb: 2 }}>{subjectError}</Alert>}
            {loadingSubjects && (
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <CircularProgress />
                <Typography sx={{ mt: 2 }} color="text.secondary">加载科目中…</Typography>
              </Box>
            )}

            {!loadingSubjects && (
              <Grid container spacing={3} alignItems="flex-start">
                {/* ─── 左侧：科目选择区 ─── */}
                <Grid item xs={12} md={7}>

                  {/* 政治（固定勾选，灰色不可取消） */}
                  <Paper sx={{ p: 2, mb: 2, bgcolor: '#f5f5f5' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, borderRadius: '4px', bgcolor: 'primary.main', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CheckIcon sx={{ color: 'white', fontSize: 14 }} />
                        </Box>
                        <Typography fontWeight="bold">政治</Typography>
                        <Chip label="必考" size="small" color="primary" variant="outlined" />
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        {subjectCountMap[Object.values(subjectMap).find(s => s.category === 'political')?.id || ''] || 0} 题
                      </Typography>
                    </Box>
                  </Paper>

                  {/* 英语（下拉列表选择） */}
                  <Paper sx={{ p: 2, mb: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: englishOn ? 2 : 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box
                          onClick={() => setEnglishOn(v => !v)}
                          sx={{
                            width: 20, height: 20, borderRadius: '4px',
                            bgcolor: englishOn ? 'primary.main' : 'transparent',
                            border: '2px solid',
                            borderColor: englishOn ? 'primary.main' : 'grey.400',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer', transition: 'all 0.15s',
                          }}
                        >
                          {englishOn && <CheckIcon sx={{ color: 'white', fontSize: 14 }} />}
                        </Box>
                        <Typography fontWeight="bold">英语</Typography>
                      </Box>
                      {englishOn && (
                        <FormControl size="small" sx={{ minWidth: 120 }}>
                          <Select
                            value={englishType}
                            onChange={e => setEnglishType(e.target.value as 'english_1' | 'english_2')}
                          >
                            <MenuItem value="english_1">英语（一）</MenuItem>
                            <MenuItem value="english_2">英语（二）</MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    </Box>
                    {englishOn && (
                      <Typography variant="caption" color="text.secondary">
                        {subjectCountMap[Object.values(subjectMap).find(s => s.code === englishType)?.id || ''] || 0} 题可用
                      </Typography>
                    )}
                  </Paper>

                  {/* 数学（仅工程/经管类可选；文科/其他不考数学） */}
                  {majorCategory === 'engineering' || majorCategory === 'business' ? (
                    <Paper sx={{ p: 2, mb: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: mathOn ? 2 : 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Box
                            onClick={() => setMathOn(v => !v)}
                            sx={{
                              width: 20, height: 20, borderRadius: '4px',
                              bgcolor: mathOn ? 'primary.main' : 'transparent',
                              border: '2px solid',
                              borderColor: mathOn ? 'primary.main' : 'grey.400',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              cursor: 'pointer', transition: 'all 0.15s',
                            }}
                          >
                            {mathOn && <CheckIcon sx={{ color: 'white', fontSize: 14 }} />}
                          </Box>
                          <Typography fontWeight="bold">数学</Typography>
                          <Chip
                            label={majorCategory === 'engineering' ? '数学一/二' : '数学三'}
                            size="small" color="info" variant="outlined"
                          />
                        </Box>
                        {mathOn && (
                          <FormControl size="small" sx={{ minWidth: 140 }}>
                            <InputLabel>数学类型</InputLabel>
                            <Select
                              label="数学类型"
                              value={mathType}
                              onChange={e => setMathType(e.target.value as 'math_1' | 'math_2' | 'math_3')}
                            >
                              <MenuItem value="math_1" disabled={majorCategory !== 'engineering'}>
                                数学（一）{majorCategory !== 'engineering' && '(本专业不考)'}
                              </MenuItem>
                              <MenuItem value="math_2" disabled={majorCategory !== 'engineering'}>
                                数学（二）{majorCategory !== 'engineering' && '(本专业不考)'}
                              </MenuItem>
                              <MenuItem value="math_3" disabled={majorCategory === 'engineering'}>
                                数学（三）{majorCategory === 'engineering' && '(本专业不考)'}
                              </MenuItem>
                            </Select>
                          </FormControl>
                        )}
                      </Box>
                      {mathOn && (
                        <Typography variant="caption" color="text.secondary">
                          {subjectCountMap[Object.values(subjectMap).find(s => s.code === mathType)?.id || ''] || 0} 题可用
                        </Typography>
                      )}
                    </Paper>
                  ) : (
                    <Paper sx={{ p: 2, mb: 2, bgcolor: '#fafafa' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, borderRadius: '4px', bgcolor: 'grey.300', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CheckIcon sx={{ color: 'white', fontSize: 14 }} />
                        </Box>
                        <Typography fontWeight="bold">数学</Typography>
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        {majorCategory === 'liberal' ? '文科类专业不考数学' : '该类专业不考数学'}
                      </Typography>
                    </Paper>
                  )}

                  {/* 专业课（下拉单选，只能选一科进行测试） */}
                  <FormControl fullWidth sx={{ mt: 1 }}>
                    <Select
                      displayEmpty
                      value={selectedSpecialized}
                      onChange={(e) => setSelectedSpecialized(e.target.value as string)}
                      renderValue={(selected: string) =>
                        !selected
                          ? '请选择专业课（仅选一科）'
                          : (specializedSubjects.find(sp => sp.subjectId === selected)?.label || '请选择专业课')
                      }
                    >
                      {specializedSubjects.map(sp => {
                        const count = subjectCountMap[sp.subjectId] || 0
                        return (
                          <MenuItem key={sp.subjectId} value={sp.subjectId}>
                            <ListItemText
                              primary={sp.label}
                              secondary={`${sp.desc}（${count > 0 ? `${count} 题` : '暂无题目'}）`}
                            />
                          </MenuItem>
                        )
                      })}
                    </Select>
                    {specializedSubjects.length === 0 && (
                      <Typography variant="caption" color="text.secondary">暂无题库可选专业课</Typography>
                    )}
                  </FormControl>
                </Grid>

                {/* ─── 右侧：实时摘要 ─── */}
                <Grid item xs={12} md={5}>
                  <Paper sx={{ p: 2, position: 'sticky', top: 16 }}>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>
                      📋 答题顺序预览
                    </Typography>

                    {orderedSubjects.length === 0 ? (
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                        暂无科目
                      </Typography>
                    ) : (
                      <Stack spacing={1} sx={{ mb: 2 }}>
                        {orderedSubjects.map((sub, idx) => (
                          <Box
                            key={sub.id}
                            sx={{
                              display: 'flex', gap: 1, alignItems: 'center',
                              p: 1, borderRadius: 1,
                              bgcolor: sub.category === 'political' ? 'primary.50'
                                : sub.category === 'specialized' ? 'secondary.50'
                                : 'grey.100',
                              borderLeft: '3px solid',
                              borderLeftColor: sub.category === 'political' ? 'primary.main'
                                : sub.category === 'specialized' ? 'secondary.main'
                                : 'grey.400',
                            }}
                          >
                            <Chip label={idx + 1} size="small" sx={{ minWidth: 24, fontSize: '0.75rem' }}
                              color={sub.category === 'political' ? 'primary' : sub.category === 'specialized' ? 'secondary' : 'default'} />
                            <Box sx={{ flex: 1 }}>
                              <Typography variant="body2" fontWeight="bold" sx={{ fontSize: '0.85rem' }}>
                                {sub.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {subjectCountMap[sub.id] || 0} 题
                              </Typography>
                            </Box>
                          </Box>
                        ))}
                      </Stack>
                    )}

                    <Divider sx={{ my: 1.5 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="subtitle2">合计（参考考研题量）</Typography>
                      <Typography variant="h6" color="primary" fontWeight="bold">
                        {totalQuestions} 题
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">公共课</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {orderedSubjects.filter(s => s.category !== 'specialized').reduce((sum, s) => sum + planCountForSubject(s, subjectCountMap[s.id] || 0), 0)} 题
                      </Typography>
                    </Box>
                    {orderedSubjects.some(s => s.category === 'specialized') && (
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">专业课</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {orderedSubjects.filter(s => s.category === 'specialized').reduce((sum, s) => sum + planCountForSubject(s, subjectCountMap[s.id] || 0), 0)} 题
                        </Typography>
                      </Box>
                    )}
                  </Paper>
                </Grid>
              </Grid>
            )}

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
              <Button onClick={() => setStep(0)}>← 上一步</Button>
              <Button variant="contained" size="large" disabled={!canGoNext} onClick={() => setStep(2)}>
                下一步：配置测试 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ══ Step 2: 配置并开始（跳过独立答题顺序页）═ */}
        {step === 2 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>测试配置</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              共 {orderedSubjects.length} 个科目，{totalQuestions} 题
            </Typography>

            {startError && <Alert severity="error" sx={{ mb: 3 }}>{startError}</Alert>}

            {/* 已选科目摘要 + 考研题型结构 */}
            <Paper sx={{ p: 2, mb: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>答题顺序与题型（参考历年考研真题）</Typography>
              <Stack spacing={1.5}>
                {orderedSubjects.map((sub, idx) => {
                  const plan = getKaoyanPlan(sub)
                  const avail = subjectCountMap[sub.id] || 0
                  const cnt = planCountForSubject(sub, avail)
                  return (
                    <Box key={sub.id} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', p: 1, borderRadius: 1, bgcolor: 'grey.50' }}>
                      <Chip label={idx + 1} size="small" color="primary" sx={{ minWidth: 24, fontSize: '0.75rem', mt: 0.3 }} />
                      <Box sx={{ flex: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Typography variant="body2" fontWeight="bold">{sub.name}</Typography>
                          <Chip label={`约 ${cnt} 题${avail < cnt ? `（可用${avail}）` : ''}`} size="small" color="primary" variant="outlined" />
                        </Box>
                        <Typography variant="caption" color="text.secondary">
                          题型：{plan.types.map(t => `${t.name} ${t.count}`).join(' · ')}
                        </Typography>
                      </Box>
                    </Box>
                  )
                })}
              </Stack>
            </Paper>


            {/* 题量说明（已按考研题型自动分配，无需手动设置） */}
            <Alert severity="info" sx={{ mb: 3 }}>
              每科题量与题型已参考历年考研真题自动配置，无需手动设置。
            </Alert>

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button onClick={() => setStep(1)}>← 上一步</Button>
              <Button
                variant="contained" size="large" color="success"
                disabled={starting || orderedSubjects.length === 0}
                startIcon={starting ? <CircularProgress size={20} color="inherit" /> : <ExamIcon />}
                onClick={handleStartTest}
                sx={{ px: 4, fontWeight: 'bold', fontSize: '1.1rem' }}
              >
                {starting ? '启动中…' : '🚀 开始测试'}
              </Button>
            </Box>
          </Box>
        )}
      </Container>
    </Box>
  )
}
