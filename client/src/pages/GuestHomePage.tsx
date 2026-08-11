import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Grid, Button,
  Card, CardContent, CardActionArea, FormControl, InputLabel, Select, MenuItem,
  Alert, CircularProgress, Chip, Divider,
  IconButton, Stack, Stepper, Step, StepLabel,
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
import { useAuthStore } from '../stores/authStore'

// ── 常量定义 ──────────────────────────────────────────────
const MAJOR_CATEGORIES = [
  { value: 'engineering', label: '理工类',  desc: '考数学一/数学二' },
  { value: 'business',    label: '经管类',  desc: '考数学三 + 经管专业课' },
  { value: 'liberal',     label: '文科类',  desc: '不考数学' },
  { value: 'other',       label: '其他专业', desc: '艺体/医学/法学等' },
]

// 专业课分类 → 后端专业课科目 id（当前题库有：计算机408）
const MAJOR_SPECIALIZED_MAP: Record<string, { label: string; code: string; subjectId: string }[]> = {
  engineering: [
    { label: '计算机408', code: 'computer_408', subjectId: '94ac82ab-d2b2-4043-9821-a7a71d70a843' },
  ],
  business: [
    { label: '计算机408', code: 'computer_408', subjectId: '94ac82ab-d2b2-4043-9821-a7a71d70a843' },
  ],
  liberal: [
    { label: '计算机408', code: 'computer_408', subjectId: '94ac82ab-d2b2-4043-9821-a7a71d70a843' },
  ],
  other: [
    { label: '计算机408', code: 'computer_408', subjectId: '94ac82ab-d2b2-4043-9821-a7a71d70a843' },
  ],
}

// ── 辅助函数 ──────────────────────────────────────────────
function buildSubjectOrder(
  majorCategory: string,
  englishOn: boolean,
  englishType: string,
  mathOn: boolean,
  mathType: string,
  selectedSpecialized: string[],
  subjectMap: Record<string, Subject>,
): string[] {
  const order: string[] = []
  // 政治固定
  const pol = Object.values(subjectMap).find(s => s.category === 'political')
  if (pol) order.push(pol.id)
  // 英语
  if (englishOn) {
    const eng = Object.values(subjectMap).find(s => s.category === 'english')
    if (eng) order.push(eng.id)
  }
  // 数学
  if (mathOn) {
    const math = Object.values(subjectMap).find(s => s.category === 'math')
    if (math) order.push(math.id)
  }
  // 专业课
  for (const id of selectedSpecialized) {
    if (!order.includes(id)) order.push(id)
  }
  return order
}

function buildSelectedIds(
  englishOn: boolean,
  mathOn: boolean,
  selectedSpecialized: string[],
): string[] {
  const ids: string[] = []
  // 政治始终参与（后端会话会用它）
  if (englishOn) ids.push('english')
  if (mathOn) ids.push('math')
  for (const id of selectedSpecialized) ids.push(id)
  return ids
}

// ── 主组件 ──────────────────────────────────────────────
export default function GuestHomePage() {
  const navigate = useNavigate()
  const isLoggedIn = useAuthStore(s => s.isAuthenticated)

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
  const [selectedSpecialized, setSelectedSpecialized] = useState<string[]>([])

  // Step 2: 排序
  const [subjectOrder, setSubjectOrder] = useState<string[]>([])

  // Step 3: 配置
  const [testMode, setTestMode] = useState<'PRACTICE' | 'MOCK_EXAM'>('PRACTICE')
  const [questionCount, setQuestionCount] = useState(10)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  // ── 数据加载 ──────────────────────────────────────────
  useEffect(() => {
    if ((step === 1 || step === 2) && subjects.length === 0 && !loadingSubjects) {
      setLoadingSubjects(true)
      getSubjects()
        .then(subs => {
          setSubjects(subs || [])
          const map: Record<string, Subject> = {}
          for (const s of subs) map[s.id] = s
          setSubjectMap(map)
          return subs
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

  // Step 1 初始化：专业确定时自动勾选推荐的公共课和专业课
  useEffect(() => {
    if (step === 1 && majorCategory && subjects.length > 0) {
      setEnglishOn(true)
      setMathOn(true)
      // 自动勾选专业课推荐
      const recs = MAJOR_SPECIALIZED_MAP[majorCategory] || []
      setSelectedSpecialized(recs.map(r => r.subjectId))
    }
  }, [step, majorCategory])

  // 更新 subject_order（联动 majorCategory / english / math / specialized 变化）
  useEffect(() => {
    if (step === 2 && majorCategory) {
      const order = buildSubjectOrder(
        majorCategory, englishOn, englishType, mathOn, mathType,
        selectedSpecialized, subjectMap,
      )
      setSubjectOrder(order)
    }
  }, [step, majorCategory, englishOn, mathOn, selectedSpecialized, subjectMap])

  // ── 工具函数 ──────────────────────────────────────────
  const toggleSpecialized = (id: string) => {
    setSelectedSpecialized(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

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
    // 政治始终参与（固定勾选）
    const pol = Object.values(subjectMap).find(s => s.category === 'political')
    if (pol) ids.push(pol.id)
    // 英语
    if (englishOn) {
      const eng = Object.values(subjectMap).find(s => s.category === 'english')
      if (eng) ids.push(eng.id)
    }
    // 数学
    if (mathOn) {
      const math = Object.values(subjectMap).find(s => s.category === 'math')
      if (math) ids.push(math.id)
    }
    // 专业课
    for (const id of selectedSpecialized) {
      if (!ids.includes(id)) ids.push(id)
    }
    return ids
  }

  const handleStartTest = async () => {
    const activeIds = getActiveSubjectIds()
    if (activeIds.length === 0) return
    setStarting(true)
    setStartError(null)
    try {
      const session = await startTest({
        mode: testMode,
        subject_ids: activeIds,
        subject_order: subjectOrder.length > 0 ? subjectOrder : activeIds,
        question_count: questionCount,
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

  const handleLoginRedirect = () => navigate('/login')

  // ─── 摘要计算 ──────────────────────────────────────────
  const orderedSubjects = subjectOrder
    .map(id => subjectMap[id])
    .filter(Boolean) as Subject[]

  const totalQuestions = subjectOrder.reduce((sum, id) => sum + (subjectCountMap[id] || 0), 0)

  const specializedSubjects = majorCategory
    ? MAJOR_SPECIALIZED_MAP[majorCategory] || []
    : []

  // ─── 渲染 ─────────────────────────────────────────────
  const stepLabels = ['选择专业', '选择科目', '答题顺序', '开始测试']
  const canGoNext = step === 0 ? !!majorCategory
    : step === 1 ? true  // 至少政治会勾选
    : step === 2 ? subjectOrder.length > 0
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
            {isLoggedIn ? (
              <Button color="inherit" startIcon={<StatsIcon />} onClick={() => navigate('/dashboard')} sx={{ fontWeight: 'bold' }}>
                进入学习后台
              </Button>
            ) : (
              <Button color="secondary" variant="contained" startIcon={<LoginIcon />}
                onClick={handleLoginRedirect} sx={{ fontWeight: 'bold', bgcolor: 'rgba(255,255,255,0.2)' }}>
                登录 / 注册
              </Button>
            )}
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
                        {subjectCountMap[Object.values(subjectMap).find(s => s.category === 'english')?.id || ''] || 0} 题可用
                      </Typography>
                    )}
                  </Paper>

                  {/* 数学（下拉列表选择） */}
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
                      </Box>
                      {mathOn && (
                        <FormControl size="small" sx={{ minWidth: 140 }}>
                          <Select
                            value={mathType}
                            onChange={e => setMathType(e.target.value as 'math_1' | 'math_2' | 'math_3')}
                          >
                            <MenuItem value="math_1">数学（一）</MenuItem>
                            <MenuItem value="math_2">数学（二）</MenuItem>
                            <MenuItem value="math_3">数学（三）</MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    </Box>
                    {mathOn && (
                      <Typography variant="caption" color="text.secondary">
                        {subjectCountMap[Object.values(subjectMap).find(s => s.category === 'math')?.id || ''] || 0} 题可用
                      </Typography>
                    )}
                  </Paper>

                  {/* 专业课（联动列表，根据 majorCategory 显示） */}
                  {specializedSubjects.length > 0 && (
                    <Paper sx={{ p: 2 }}>
                      <Divider sx={{ mb: 2 }}>
                        <Chip label="专业课" size="small" color="secondary" variant="outlined" />
                      </Divider>
                      <Stack spacing={1}>
                        {specializedSubjects.map(sp => {
                          const count = subjectCountMap[sp.subjectId] || 0
                          const checked = selectedSpecialized.includes(sp.subjectId)
                          return (
                            <Box
                              key={sp.subjectId}
                              onClick={() => toggleSpecialized(sp.subjectId)}
                              sx={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                p: 1.5, borderRadius: 1, cursor: 'pointer',
                                border: checked ? '2px solid' : '1px solid',
                                borderColor: checked ? 'secondary.main' : 'divider',
                                bgcolor: checked ? 'secondary.50' : 'transparent',
                                transition: 'all 0.15s',
                              }}
                            >
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                <Box sx={{
                                  width: 20, height: 20, borderRadius: '4px',
                                  bgcolor: checked ? 'secondary.main' : 'transparent',
                                  border: '2px solid',
                                  borderColor: checked ? 'secondary.main' : 'grey.400',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                  {checked && <CheckIcon sx={{ color: 'white', fontSize: 14 }} />}
                                </Box>
                                <Typography fontWeight={checked ? 'bold' : 'normal'}>{sp.label}</Typography>
                              </Box>
                              <Typography variant="caption" color="text.secondary">
                                {count > 0 ? `${count} 题` : '暂无题目'}
                              </Typography>
                            </Box>
                          )
                        })}
                      </Stack>
                    </Paper>
                  )}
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
                      <Typography variant="subtitle2">合计</Typography>
                      <Typography variant="h6" color="primary" fontWeight="bold">
                        {totalQuestions} 题
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">公共课</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {orderedSubjects.filter(s => s.category !== 'specialized').reduce((sum, s) => sum + (subjectCountMap[s.id] || 0), 0)} 题
                      </Typography>
                    </Box>
                    {orderedSubjects.some(s => s.category === 'specialized') && (
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">专业课</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {orderedSubjects.filter(s => s.category === 'specialized').reduce((sum, s) => sum + (subjectCountMap[s.id] || 0), 0)} 题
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
                下一步：答题顺序 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ── Step 2: 答题顺序 ── */}
        {step === 2 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>调整答题顺序</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              决定测试时的科目顺序（↑↓按钮调整）。共 {orderedSubjects.length} 个科目，{totalQuestions} 题
            </Typography>
            <Paper sx={{ p: 2, mb: 3 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                💡 提示：你将在测试页面看到所有题目，可以按自己意愿跳着做
              </Typography>
              <Stack spacing={1}>
                {orderedSubjects.map((sub, idx) => (
                  <Box
                    key={sub.id}
                    sx={{
                      display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: 1,
                      border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper',
                    }}
                  >
                    <Chip label={idx + 1} size="small" color="primary" sx={{ minWidth: 28, fontWeight: 'bold' }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography fontWeight="bold" sx={{ fontSize: '0.95rem' }}>{sub.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {subjectCountMap[sub.id] || 0} 题
                      </Typography>
                    </Box>
                    <IconButton size="small" onClick={() => moveSubject(sub.id, 'up')} disabled={idx === 0}>
                      <ArrowUpIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => moveSubject(sub.id, 'down')} disabled={idx === orderedSubjects.length - 1}>
                      <ArrowDownIcon fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
              </Stack>
            </Paper>
            <Alert severity="info" sx={{ mb: 3 }}>
              <strong>测试模式：</strong>
              <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
                <li><strong>练习模式</strong>：做完立即显示正误，随学随练</li>
                <li><strong>模拟考试</strong>：全部做完再提交，计时训练</li>
              </ul>
            </Alert>
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
              <Button onClick={() => setStep(1)}>← 上一步</Button>
              <Button variant="contained" size="large" disabled={!canGoNext} onClick={() => setStep(3)}>
                下一步：配置测试 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ── Step 3: 配置并开始 ── */}
        {step === 3 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>测试配置</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              共 {orderedSubjects.length} 个科目，{totalQuestions} 题
            </Typography>

            {startError && <Alert severity="error" sx={{ mb: 3 }}>{startError}</Alert>}

            {/* 已选科目摘要 */}
            <Paper sx={{ p: 2, mb: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>答题顺序</Typography>
              <Stack spacing={0.5}>
                {orderedSubjects.map((sub, idx) => (
                  <Box key={sub.id} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Chip label={idx + 1} size="small" color="primary" sx={{ minWidth: 24, fontSize: '0.75rem' }} />
                    <Typography variant="body2">{sub.name}</Typography>
                    <Typography variant="caption" color="text.secondary">（{subjectCountMap[sub.id] || 0} 题）</Typography>
                  </Box>
                ))}
              </Stack>
            </Paper>

            {/* 测试模式 */}
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>测试模式</Typography>
              <Grid container spacing={2}>
                {[{ val: 'PRACTICE', label: '📖 练习模式', desc: '做完立即显示正误，随学随练' },
                  { val: 'MOCK_EXAM', label: '📋 模拟考试', desc: '全部做完再提交，计时训练考试节奏' }].map(m => (
                  <Grid item xs={12} sm={6} key={m.val}>
                    <Card
                      sx={{
                        cursor: 'pointer',
                        border: testMode === m.val ? '2px solid' : '1px solid transparent',
                        borderColor: testMode === m.val ? 'primary.main' : 'divider',
                      }}
                      onClick={() => setTestMode(m.val as 'PRACTICE' | 'MOCK_EXAM')}
                    >
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography fontWeight="bold">{m.label}</Typography>
                          {testMode === m.val && <Chip label="已选" color="primary" size="small" />}
                        </Box>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{m.desc}</Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Paper>

            {/* 题量 */}
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>每科目题量</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {[5, 10, 15, 20, 30].map(n => (
                  <Chip
                    key={n} label={`${n} 题`} onClick={() => setQuestionCount(n)}
                    color={questionCount === n ? 'primary' : 'default'}
                    variant={questionCount === n ? 'filled' : 'outlined'}
                    clickable sx={{ fontWeight: questionCount === n ? 'bold' : 'normal' }}
                  />
                ))}
              </Box>
            </Paper>

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button onClick={() => setStep(2)}>← 上一步</Button>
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
