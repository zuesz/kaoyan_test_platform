import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Grid, Button,
  Card, CardContent, CardActionArea, CardActions,
  Alert, CircularProgress, Chip, Divider,
  IconButton, Stack, Stepper, Step, StepLabel,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField,
} from '@mui/material'
import {
  Psychology as PracticeIcon,
  Quiz as ExamIcon,
  BarChart as StatsIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  LockOpen as GuestIcon,
  Login as LoginIcon,
  RemoveCircleOutline as ClearIcon,
} from '@mui/icons-material'
import { getSubjects, getQuestionCount, Subject } from '../services/subjectService'
import { startTest, getSessionDetail } from '../services/testService'
import { useAuthStore } from '../stores/authStore'

// 专业类型 → 推荐的默认科目映射
const MAJOR_CATEGORY_SUBJECTS: Record<string, string[]> = {
  'engineering': [],   // 理工类：数学+英语+政治（专业课由用户自选）
  'business':     [],   // 经管类：数学+英语+政治+专业课
  'liberal':      [],   // 文科类：英语+政治+专业课
  'other':        [],   // 其他：自定义
}

// 专业类型中文标签
const MAJOR_CATEGORIES = [
  { value: 'engineering', label: '理工类',  desc: '考数学一/数学二' },
  { value: 'business',    label: '经管类',  desc: '考数学三 + 经管专业课' },
  { value: 'liberal',     label: '文科类',  desc: '不考数学' },
  { value: 'other',       label: '其他专业', desc: '艺体/医学/法学等' },
]

// 科目分组
const SUBJECT_CATEGORY_LABELS: Record<string, string> = {
  political: '公共课 · 政治',
  english:   '公共课 · 英语',
  math:      '公共课 · 数学',
  specialized: '专业课',
  other:     '其他',
}

function getSubjectCategory(sub: Subject): string {
  return SUBJECT_CATEGORY_LABELS[sub.category] || sub.category || 'other'
}

function getSubjectCategoryOrder(cat: string): number {
  const order: Record<string, number> = {
    political: 0, english: 1, math: 2, specialized: 3, other: 4,
  }
  return order[cat] ?? 99
}

export default function GuestHomePage() {
  const navigate = useNavigate()
  const isLoggedIn = useAuthStore(s => s.isAuthenticated)

  // Step 0: 选择专业类型
  const [step, setStep] = useState(0)
  const [majorCategory, setMajorCategory] = useState<string>('')
  const [loadingSubjects, setLoadingSubjects] = useState(false)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectError, setSubjectError] = useState<string | null>(null)

  // Step 1: 选择科目
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  // Step 2: 排序答题顺序
  const [subjectOrder, setSubjectOrder] = useState<string[]>([])
  // Step 3: 配置
  const [testMode, setTestMode] = useState<'PRACTICE' | 'MOCK_EXAM'>('PRACTICE')
  const [questionCount, setQuestionCount] = useState(10)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const [subjectMap, setSubjectMap] = useState<Record<string, Subject>>({})
  const [subjectCountMap, setSubjectCountMap] = useState<Record<string, number>>({})

  // 加载科目列表（仅在科目数据为空时拉取，避免 step 1↔2 往返重复请求）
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
          // 轻量统计每个科目的题目数量（GET /questions/count，不创建 session）
          return Promise.all(
            (subs || []).map(async (s) => {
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

  // 进入科目选择后，自动预选公共课
  useEffect(() => {
    if (step === 1 && subjects.length > 0) {
      const publicSubjects = subjects
        .filter(s => ['political', 'english', 'math'].includes(s.category || ''))
        .map(s => s.id)
      setSelectedSubjectIds(publicSubjects)
    }
  }, [step, subjects])

  // 进入排序步骤时初始化顺序
  useEffect(() => {
    if (step === 2 && selectedSubjectIds.length > 0) {
      setSubjectOrder([...selectedSubjectIds])
    }
  }, [step, selectedSubjectIds])

  // 工具函数
  const toggleSubject = (id: string) => {
    setSelectedSubjectIds(prev =>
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

  const handleStartTest = async () => {
    if (selectedSubjectIds.length === 0) return
    setStarting(true)
    setStartError(null)
    try {
      const session = await startTest({
        mode: testMode,
        subject_ids: selectedSubjectIds,
        subject_order: subjectOrder.length > 0 ? subjectOrder : selectedSubjectIds,
        question_count: questionCount,
        shuffle: true,
      })
      // startTest 返回不含 questions，重新拉取 detail
      const detail = await getSessionDetail(session.id)
      // 带上多科目信息导航到 PracticePage
      navigate('/practice', {
        state: {
          sessionId: session.id,
          questions: detail.questions,
          answers: detail.answers,
          session: detail.session,
          subjects: detail.subjects,
          mode: testMode,
          subject_ids: selectedSubjectIds,
          subject_order: subjectOrder.length > 0 ? subjectOrder : selectedSubjectIds,
        },
      })
    } catch (e: any) {
      setStartError(e?.response?.data?.detail || e?.message || '启动失败')
      setStarting(false)
    }
  }

  const handleLoginRedirect = () => {
    navigate('/login')
  }

  // ─── 渲染 ───
  const orderedSubjects = subjectOrder
    .map(id => subjectMap[id])
    .filter(Boolean) as Subject[]

  const groupedSubjects = subjects.reduce<Record<string, Subject[]>>((acc, s) => {
    const cat = getSubjectCategory(s)
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(s)
    return acc
  }, {})

  const stepLabels = ['选择专业', '勾选科目', '答题顺序', '开始测试']
  const canGoNext = step === 0 ? !!majorCategory
    : step === 1 ? selectedSubjectIds.length > 0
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
              <Button
                color="inherit"
                startIcon={<StatsIcon />}
                onClick={() => navigate('/dashboard')}
                sx={{ fontWeight: 'bold' }}
              >
                进入学习后台
              </Button>
            ) : (
              <Button
                color="secondary"
                variant="contained"
                startIcon={<LoginIcon />}
                onClick={handleLoginRedirect}
                sx={{ fontWeight: 'bold', bgcolor: 'rgba(255,255,255,0.2)' }}
              >
                登录 / 注册
              </Button>
            )}
          </Box>
        </Container>
      </Box>

      <Container maxWidth="md">
        {/* 步骤指示器 */}
        <Stepper activeStep={step} sx={{ mb: 4 }} alternativeLabel>
          {stepLabels.map(label => (
            <Step key={label}><StepLabel>{label}</StepLabel></Step>
          ))}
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
                          {majorCategory === cat.value && (
                            <Chip label="已选" color="primary" size="small" />
                          )}
                        </Box>
                        <Typography variant="body2" color="text.secondary">{cat.desc}</Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                variant="contained"
                size="large"
                disabled={!canGoNext}
                onClick={() => setStep(1)}
              >
                下一步：选择科目 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ── Step 1: 勾选科目 ── */}
        {step === 1 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>选择要测试的科目</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              至少选择 1 个科目，支持多选（公共课已默认勾选）
            </Typography>

            {subjectError && <Alert severity="error" sx={{ mb: 2 }}>{subjectError}</Alert>}
            {loadingSubjects && (
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <CircularProgress />
                <Typography sx={{ mt: 2 }} color="text.secondary">加载科目中…</Typography>
              </Box>
            )}

            {!loadingSubjects && (
              <>
                {Object.entries(groupedSubjects).map(([cat, subs]) => {
                  const visibleSubs = subs.filter(sub => (subjectCountMap[sub.id] ?? -1) !== 0)
                  if (visibleSubs.length === 0) return null
                  const catLabel = SUBJECT_CATEGORY_LABELS[cat] || cat
                  return (
                    <Box key={cat} sx={{ mb: 3 }}>
                      <Divider sx={{ mb: 1.5 }}>
                        <Chip label={catLabel} size="small" color="primary" variant="outlined" />
                      </Divider>
                      <Grid container spacing={1.5}>
                        {visibleSubs.map(sub => {
                          const count = subjectCountMap[sub.id] ?? '…'
                          const checked = selectedSubjectIds.includes(sub.id)
                          return (
                            <Grid item xs={12} sm={6} md={4} key={sub.id}>
                              <Card
                                sx={{
                                  cursor: 'pointer',
                                  border: checked ? '2px solid' : '1px solid transparent',
                                  borderColor: checked ? 'primary.main' : 'divider',
                                  bgcolor: checked ? 'primary.50' : 'background.paper',
                                  transition: 'all 0.15s',
                                }}
                                onClick={() => toggleSubject(sub.id)}
                              >
                                <CardContent sx={{ py: '12px !important', px: 2 }}>
                                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box>
                                      <Typography variant="body1" fontWeight={checked ? 'bold' : 'normal'} sx={{ fontSize: '0.9rem' }}>
                                        {sub.name}
                                      </Typography>
                                      <Typography variant="caption" color="text.secondary">
                                        {String(count) === '…' ? '加载中…' : `${count} 题可用`}
                                      </Typography>
                                    </Box>
                                    <Chip
                                      label={checked ? '✓' : '+'}
                                      size="small"
                                      color={checked ? 'primary' : 'default'}
                                      sx={{ minWidth: 28 }}
                                    />
                                  </Box>
                                </CardContent>
                              </Card>
                            </Grid>
                          )
                        })}
                      </Grid>
                    </Box>
                  )
                })}
              </>
            )}

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
              <Button onClick={() => setStep(0)}>← 上一步</Button>
              <Button
                variant="contained"
                size="large"
                disabled={!canGoNext}
                onClick={() => setStep(2)}
              >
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
              决定测试时的答题顺序（↑↓按钮调整）。{selectedSubjectIds.length} 个科目，共
              {subjectOrder.reduce((sum, id) => sum + (subjectCountMap[id] || 0), 0)} 题
            </Typography>

            <Paper sx={{ p: 2, mb: 3 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                💡 提示：你将在测试页面看到所有题目，可以按自己意愿跳着做，也可以按下面的顺序依次答题
              </Typography>
              <Stack spacing={1}>
                {orderedSubjects.map((sub, idx) => (
                  <Box
                    key={sub.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      p: 1.5,
                      borderRadius: 1,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                    }}
                  >
                    <Chip
                      label={idx + 1}
                      size="small"
                      color="primary"
                      sx={{ minWidth: 28, fontWeight: 'bold' }}
                    />
                    <Box sx={{ flex: 1 }}>
                      <Typography fontWeight="bold" sx={{ fontSize: '0.95rem' }}>{sub.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {String(subjectCountMap[sub.id] || 0)} 题 · {sub.category || ''}
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={() => moveSubject(sub.id, 'up')}
                      disabled={idx === 0}
                    >
                      <ArrowUpIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => moveSubject(sub.id, 'down')}
                      disabled={idx === orderedSubjects.length - 1}
                    >
                      <ArrowDownIcon fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
              </Stack>
            </Paper>

            <Alert severity="info" sx={{ mb: 3 }}>
              <strong>测试模式说明：</strong>
              <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
                <li><strong>练习模式</strong>：做完立即显示正误，随学随练</li>
                <li><strong>模拟考试</strong>：全部做完再提交，计时训练</li>
              </ul>
            </Alert>

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
              <Button onClick={() => setStep(1)}>← 上一步</Button>
              <Button
                variant="contained"
                size="large"
                disabled={!canGoNext}
                onClick={() => setStep(3)}
              >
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
              共 {selectedSubjectIds.length} 个科目，{subjectOrder.reduce((sum, id) => sum + (subjectCountMap[id] || 0), 0)} 题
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
                <Grid item xs={12} sm={6}>
                  <Card
                    sx={{
                      cursor: 'pointer',
                      border: testMode === 'PRACTICE' ? '2px solid' : '1px solid transparent',
                      borderColor: testMode === 'PRACTICE' ? 'primary.main' : 'divider',
                    }}
                    onClick={() => setTestMode('PRACTICE')}
                  >
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography fontWeight="bold">📖 练习模式</Typography>
                        {testMode === 'PRACTICE' && <Chip label="已选" color="primary" size="small" />}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        每题提交后立即显示正误，适合学习和巩固
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Card
                    sx={{
                      cursor: 'pointer',
                      border: testMode === 'MOCK_EXAM' ? '2px solid' : '1px solid transparent',
                      borderColor: testMode === 'MOCK_EXAM' ? 'primary.main' : 'divider',
                    }}
                    onClick={() => setTestMode('MOCK_EXAM')}
                  >
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography fontWeight="bold">📋 模拟考试</Typography>
                        {testMode === 'MOCK_EXAM' && <Chip label="已选" color="primary" size="small" />}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        全部题目完成后再提交，计时训练考试节奏
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Paper>

            {/* 题量 */}
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>每科目题量</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {[5, 10, 15, 20, 30].map(n => (
                  <Chip
                    key={n}
                    label={`${n} 题`}
                    onClick={() => setQuestionCount(n)}
                    color={questionCount === n ? 'primary' : 'default'}
                    variant={questionCount === n ? 'filled' : 'outlined'}
                    clickable
                    sx={{ fontWeight: questionCount === n ? 'bold' : 'normal' }}
                  />
                ))}
              </Box>
            </Paper>

            {/* 开始按钮 */}
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button onClick={() => setStep(2)}>← 上一步</Button>
              <Button
                variant="contained"
                size="large"
                color="success"
                disabled={starting || selectedSubjectIds.length === 0}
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
