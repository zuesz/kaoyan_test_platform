import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  Container,
  Box,
  Typography,
  Paper,
  Card,
  CardContent,
  CardActions,
  Button,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  FormLabel,
  Checkbox,
  FormGroup,
  LinearProgress,
  Chip,
  Grid,
  Alert,
  TextField,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  AppBar,
  Toolbar,
  Select,
  MenuItem,
  InputLabel,
  CircularProgress,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SendIcon from '@mui/icons-material/Send'
import {
  startTest,
  getCurrentSession,
  getSessionDetail,
  submitAnswer,
  submitTest,
  getQuestionTypeLabel,
  getDifficultyLabel,
  normalizeDifficulty,
  normalizeQuestionType,
  optionsToArray,
  TestSession as ApiTestSession,
  TEST_MODE_LABELS,
} from '../services/testService'
import { getSubjects, Subject } from '../services/subjectService'

interface Question {
  id: string
  type: string
  stem: string
  options?: { key: string; text: string }[]
  difficulty: string
}

interface TestSession {
  id: string
  question_count: number
  started_at: string
  mode: string
}

const DIFFICULTY_COLORS: Record<string, 'success' | 'warning' | 'error'> = {
  easy: 'success',
  medium: 'warning',
  hard: 'error',
}

// 后端题目 dict -> 页面 Question；options 兼容 {A:text} 字典与数组
export function mapQuestion(q: any): Question {
  return {
    id: String(q.id),
    type: q.type || '',
    stem: q.content || '',
    options: optionsToArray(q.options),
    difficulty: normalizeDifficulty(q.difficulty),
  }
}

export default function PracticePage() {
  const navigate = useNavigate()
  const { subjectId } = useParams<{ subjectId?: string }>()
  const location = useLocation()
  const stateMode = (location.state as any)?.mode as 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST' | undefined
  
  // 测试状态
  const [session, setSession] = useState<TestSession | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [savedAnswers, setSavedAnswers] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)

  // 练习前配置状态
  const [setupPhase, setSetupPhase] = useState(true)  // 还未选科目/模式
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [availableSubjects, setAvailableSubjects] = useState<Subject[]>([])
  const [practiceMode, setPracticeMode] = useState<'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'>('PRACTICE')
  const [practiceSubject, setPracticeSubject] = useState<string>('')
  const [practiceCount, setPracticeCount] = useState(10)
  
  // 加载/恢复测试
  useEffect(() => {
    const loadTest = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        // 1) 优先恢复进行中的会话
        let apiSession: ApiTestSession | null = await getCurrentSession()
        if (apiSession) {
          setSetupPhase(false)
          const detail = await getSessionDetail(apiSession.id)
          setSession({
            id: apiSession.id,
            question_count: apiSession.question_count ?? apiSession.total_questions ?? detail.questions.length,
            started_at: apiSession.started_at,
            mode: apiSession.mode,
          })
          setQuestions(detail.questions.map(mapQuestion))
          const saved: Record<string, any> = {}
          const savedSet: Record<string, boolean> = {}
          detail.answers.forEach((a: any) => {
            if (a.user_answer !== null && a.user_answer !== undefined && String(a.user_answer).trim() !== '') {
              const q = detail.questions.find((x: any) => String(x.id) === String(a.question_id))
              const raw = String(a.user_answer)
              const isMulti = q && normalizeDifficulty(q.type).includes('multi')
              saved[a.question_id] = isMulti ? raw.split(',').map((s: string) => s.trim()).filter(Boolean) : raw
              savedSet[a.question_id] = true
            }
          })
          setAnswers(saved)
          setSavedAnswers(savedSet)
          if (apiSession.started_at) {
            setElapsedTime(Math.max(0, Math.floor((Date.now() - new Date(apiSession.started_at).getTime()) / 1000)))
          }
        } else {
          // 2) 无进行中会话 → 停在选科目配置页
          setSetupPhase(true)
          const subs = await getSubjects()
          setAvailableSubjects(subs || [])
          // URL 有 subjectId 时预选科目
          if (subjectId) setPracticeSubject(subjectId)
          // navigate state 有 mode 时自动开始练习
          if (stateMode) {
            setPracticeMode(stateMode)
            // 自动开始练习
            const newSession = await startTest({
              mode: stateMode,
              subject_id: subjectId || undefined,
              question_count: 10,
              shuffle: true,
            })
            // startTest 返回的 session 不含 questions，需要重新拉取 detail
            const detail = await getSessionDetail(newSession.id)
            setSetupPhase(false)
            setSession({
              id: newSession.id,
              question_count: newSession.question_count ?? newSession.total_questions ?? detail.questions.length,
              started_at: newSession.started_at,
              mode: newSession.mode,
            })
            setQuestions(detail.questions.map(mapQuestion))
            setAnswers({})
            setSavedAnswers({})
            setElapsedTime(0)
            return
          }
        }
      } catch (e: any) {
        setLoadError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setLoading(false)
      }
    }
    
    loadTest()
  }, [subjectId])

  // 保存单题答案到后端（多选传逗号拼接串）
  const saveAnswer = async (questionId: string, value: string) => {
    if (!session) return
    setSavedAnswers(prev => ({ ...prev, [questionId]: false }))
    try {
      await submitAnswer(session.id, questionId, value)
      setSavedAnswers(prev => ({ ...prev, [questionId]: true }))
    } catch (e) {
      console.error('保存答案失败:', e)
      setSavedAnswers(prev => ({ ...prev, [questionId]: false }))
    }
  }

  // 单选/判断/填空答案
  const handleSelectAnswer = (questionId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }))
    saveAnswer(questionId, value)
  }
  
  // 多选答案
  const handleMultiSelect = (questionId: string, optionKey: string) => {
    const current: string[] = answers[questionId] as string[] || []
    const newValue = current.includes(optionKey)
      ? current.filter(k => k !== optionKey)
      : [...current, optionKey]
    setAnswers(prev => ({ ...prev, [questionId]: newValue }))
    saveAnswer(questionId, newValue.join(','))
  }
  
  // 计时器
  useEffect(() => {
    if (!session) return
    
    const timer = setInterval(() => {
      setElapsedTime(prev => prev + 1)
    }, 1000)
    
    return () => clearInterval(timer)
  }, [session])
  
  // 格式化时间
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  
  // 切换题目
  const goToQuestion = (index: number) => {
    if (index >= 0 && index < questions.length) {
      setCurrentIndex(index)
    }
  }
  
  // 提交测试
  const handleSubmit = async () => {
    if (!session) return
    setSubmitting(true)
    setShowConfirm(false)
    setSubmitError(null)
    try {
      // 先把所有已作答但尚未保存成功的答案补齐，再提交
      const pending: Promise<void>[] = []
      Object.entries(answers).forEach(([qid, val]) => {
        if (!savedAnswers[qid]) {
          const strVal = Array.isArray(val) ? val.join(',') : String(val ?? '')
          pending.push(saveAnswer(qid, strVal))
        }
      })
      await Promise.all(pending)
      await submitTest(session.id)
      navigate(`/test-result/${session.id}`)
    } catch (e: any) {
      setSubmitError(e?.response?.data?.detail || e?.message || String(e))
      setSubmitting(false)
    }
  }
  
  const currentQuestion = questions[currentIndex]
  const qType = currentQuestion ? normalizeQuestionType(currentQuestion.type) : ''
  const answeredCount = Object.keys(answers).length
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0

  // 开始练习
  const handleStartPractice = async () => {
    setSetupLoading(true)
    setSetupError(null)
    try {
      const started = await startTest({
        mode: practiceMode,
        subject_id: practiceSubject || undefined,
        question_count: practiceCount,
        shuffle: true,
      })
      const detail = await getSessionDetail(started.id)
      setSetupPhase(false)
      setSession({
        id: started.id,
        question_count: started.question_count ?? started.total_questions ?? detail.questions.length,
        started_at: started.started_at,
        mode: started.mode,
      })
      setQuestions(detail.questions.map(mapQuestion))
      setAnswers({})
      setSavedAnswers({})
      setCurrentIndex(0)
      setElapsedTime(0)
    } catch (e: any) {
      setSetupError(e?.response?.data?.detail || e?.message || String(e))
    } finally {
      setSetupLoading(false)
    }
  }

  // ===== 练习前：选科目/模式配置界面 =====
  if (setupPhase) {
    const MODE_OPTIONS = [
      { value: 'PRACTICE',       label: '专项练习',  desc: '针对薄弱知识点强化训练' },
      { value: 'CHAPTER_TEST',   label: '章节测试',  desc: '按章节检验学习效果' },
      { value: 'MOCK_EXAM',      label: '模拟考试',  desc: '全真模拟，感受考试节奏' },
    ]
    const COUNT_OPTIONS = [5, 10, 15, 20, 30]
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5', py: 4 }}>
        <Container maxWidth="md">
          <Typography variant="h4" gutterBottom>开始练习</Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
            选择练习模式和科目，开启你的学习之旅
          </Typography>

          {setupError && <Alert severity="error" sx={{ mb: 2 }}>{setupError}</Alert>}

          {/* 练习模式 */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>练习模式</Typography>
            <Grid container spacing={2}>
              {MODE_OPTIONS.map(opt => (
                <Grid item xs={12} sm={4} key={opt.value}>
                  <Card
                    variant="outlined"
                    sx={{
                      cursor: 'pointer',
                      borderColor: practiceMode === opt.value ? 'primary.main' : 'divider',
                      bgcolor: practiceMode === opt.value ? 'action.selected' : 'transparent',
                      '&:hover': { borderColor: 'primary.main' },
                    }}
                    onClick={() => setPracticeMode(opt.value as typeof practiceMode)}
                  >
                    <CardContent sx={{ pb: '8px !important' }}>
                      <Typography variant="subtitle1" fontWeight={practiceMode === opt.value ? 700 : 400}>
                        {opt.label}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{opt.desc}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </Paper>

          {/* 科目选择 */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>选择科目（可选）</Typography>
            {loading ? (
              <Box sx={{ textAlign: 'center', py: 2 }}><CircularProgress size={24} /></Box>
            ) : availableSubjects.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                暂无科目数据，请在科目管理页导入题目
              </Typography>
            ) : (
              <FormControl fullWidth size="small">
                <InputLabel>选择科目</InputLabel>
                <Select
                  value={practiceSubject}
                  label="选择科目"
                  onChange={e => setPracticeSubject(e.target.value)}
                >
                  <MenuItem value="">全部科目</MenuItem>
                  {availableSubjects.map(s => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.name}（{s.code}）
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </Paper>

          {/* 题量选择 */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>题目数量</Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {COUNT_OPTIONS.map(n => (
                <Chip
                  key={n}
                  label={`${n} 题`}
                  clickable
                  color={practiceCount === n ? 'primary' : 'default'}
                  onClick={() => setPracticeCount(n)}
                  variant={practiceCount === n ? 'filled' : 'outlined'}
                />
              ))}
            </Box>
          </Paper>

          {/* 开始按钮 */}
          <Box sx={{ textAlign: 'center' }}>
            <Button
              variant="contained"
              size="large"
              onClick={handleStartPractice}
              disabled={setupLoading}
              startIcon={setupLoading ? <CircularProgress size={18} color="inherit" /> : null}
              sx={{ minWidth: 200 }}
            >
              {setupLoading ? '加载中...' : '开始练习'}
            </Button>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              或{' '}
              <Button size="small" onClick={() => navigate('/subjects')}>
                前往科目管理
              </Button>
              {' '}导入更多题目
            </Typography>
          </Box>
        </Container>
      </Box>
    )
  }

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography align="center" sx={{ mt: 2 }}>加载题目中...</Typography>
      </Container>
    )
  }

  if (loadError) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error" sx={{ mb: 2 }}>加载测试失败：{loadError}</Alert>
        <Button variant="contained" onClick={() => window.location.reload()}>重试</Button>
      </Container>
    )
  }

  if (!currentQuestion) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="warning">没有可用的题目，请先在科目页导入题目。</Alert>
        <Button variant="contained" sx={{ mt: 2 }} onClick={() => navigate('/subjects')}>
          前往科目管理
        </Button>
      </Container>
    )
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* 顶部导航 */}
      <AppBar position="static" color="primary">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            {session ? (TEST_MODE_LABELS[session.mode as keyof typeof TEST_MODE_LABELS] || '练习模式') : '练习模式'}
          </Typography>
          <Chip 
            label={formatTime(elapsedTime)} 
            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }} 
          />
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <Grid container spacing={3}>
          {/* 左侧题目区 */}
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3 }}>
              {/* 题目头部 */}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="h6">
                    第 {currentIndex + 1} 题 / 共 {questions.length} 题
                  </Typography>
                  <Chip 
                    label={getQuestionTypeLabel(currentQuestion.type)}
                    size="small"
                    variant="outlined"
                  />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip 
                    label={getDifficultyLabel(currentQuestion.difficulty)}
                    size="small"
                    color={DIFFICULTY_COLORS[currentQuestion.difficulty as keyof typeof DIFFICULTY_COLORS] as any}
                  />
                </Box>
              </Box>

              <LinearProgress variant="determinate" value={progress} sx={{ mb: 3 }} />

              {/* 题目内容 */}
              <Typography variant="body1" sx={{ mb: 3, fontSize: '1.1rem', lineHeight: 1.8 }}>
                {currentQuestion.stem}
              </Typography>

              {/* 选项区 */}
              <FormControl component="fieldset" fullWidth>
                {qType === 'SINGLE_CHOICE' && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQuestion.id, e.target.value)}
                  >
                    {currentQuestion.options?.map(opt => (
                      <Paper
                        key={opt.key}
                        sx={{
                          p: 2,
                          mb: 1,
                          border: '1px solid',
                          borderColor: answers[currentQuestion.id] === opt.key ? 'primary.main' : 'divider',
                          bgcolor: answers[currentQuestion.id] === opt.key ? 'action.selected' : 'transparent',
                          cursor: 'pointer',
                          '&:hover': { bgcolor: 'action.hover' },
                        }}
                        onClick={() => handleSelectAnswer(currentQuestion.id, opt.key)}
                      >
                        <FormControlLabel
                          value={opt.key}
                          control={<Radio />}
                          label={`${opt.key}. ${opt.text}`}
                          sx={{ width: '100%', m: 0 }}
                        />
                      </Paper>
                    ))}
                  </RadioGroup>
                )}

                {qType === 'MULTI_CHOICE' && (
                  <FormGroup>
                    <FormLabel sx={{ mb: 1 }}>（多选）</FormLabel>
                    {currentQuestion.options?.map(opt => (
                      <Paper
                        key={opt.key}
                        sx={{
                          p: 2,
                          mb: 1,
                          border: '1px solid',
                          borderColor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'primary.main' : 'divider',
                          bgcolor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'action.selected' : 'transparent',
                          cursor: 'pointer',
                        }}
                        onClick={() => handleMultiSelect(currentQuestion.id, opt.key)}
                      >
                        <FormControlLabel
                          control={<Checkbox checked={(answers[currentQuestion.id] || []).includes(opt.key)} />}
                          label={`${opt.key}. ${opt.text}`}
                        />
                      </Paper>
                    ))}
                  </FormGroup>
                )}

                {qType === 'TRUE_FALSE' && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQuestion.id, e.target.value)}
                  >
                    <Paper sx={{ p: 2, mb: 1, cursor: 'pointer', borderColor: answers[currentQuestion.id] === 'true' ? 'primary.main' : 'divider' }}>
                      <FormControlLabel value="true" control={<Radio />} label="正确" />
                    </Paper>
                    <Paper sx={{ p: 2, cursor: 'pointer', borderColor: answers[currentQuestion.id] === 'false' ? 'primary.main' : 'divider' }}>
                      <FormControlLabel value="false" control={<Radio />} label="错误" />
                    </Paper>
                  </RadioGroup>
                )}

                {qType === 'FILL_BLANK' && (
                  <TextField
                    fullWidth
                    placeholder="请输入答案"
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => setAnswers(prev => ({ ...prev, [currentQuestion.id]: e.target.value }))}
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v) handleSelectAnswer(currentQuestion.id, v)
                    }}
                    sx={{ mt: 2 }}
                  />
                )}
              </FormControl>

              {/* 导航按钮 */}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
                <Button
                  variant="outlined"
                  startIcon={<ArrowBackIcon />}
                  onClick={() => goToQuestion(currentIndex - 1)}
                  disabled={currentIndex === 0}
                >
                  上一题
                </Button>
                <Button
                  variant="outlined"
                  endIcon={<ArrowForwardIcon />}
                  onClick={() => goToQuestion(currentIndex + 1)}
                  disabled={currentIndex === questions.length - 1}
                >
                  下一题
                </Button>
              </Box>
            </Paper>
          </Grid>

          {/* 右侧答题卡 */}
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, position: 'sticky', top: 20 }}>
              <Typography variant="h6" gutterBottom>
                答题卡
              </Typography>
              
              <Alert severity="info" sx={{ mb: 2 }}>
                已答 {answeredCount} / {questions.length} 题
              </Alert>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
                {questions.map((q, idx) => (
                  <Chip
                    key={q.id}
                    label={idx + 1}
                    clickable
                    onClick={() => goToQuestion(idx)}
                    color={answers[q.id] ? 'primary' : 'default'}
                    variant={currentIndex === idx ? 'filled' : 'outlined'}
                    sx={{ minWidth: 40 }}
                  />
                ))}
              </Box>

              <Divider sx={{ my: 2 }} />

              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                图例：
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 20, height: 20, bgcolor: 'primary.main', borderRadius: 1 }} />
                  <Typography variant="caption">已答</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 20, height: 20, border: '1px solid', borderColor: 'divider', borderRadius: 1 }} />
                  <Typography variant="caption">未答</Typography>
                </Box>
              </Box>

              <Button
                variant="contained"
                color="success"
                fullWidth
                startIcon={<SendIcon />}
                onClick={() => setShowConfirm(true)}
                disabled={submitting}
              >
                {submitting ? '提交中...' : '提交测试'}
              </Button>
              {submitError && (
                <Alert severity="error" sx={{ mt: 2 }}>提交失败：{submitError}</Alert>
              )}
            </Paper>
          </Grid>
        </Grid>
      </Container>

      {/* 提交确认对话框 */}
      <Dialog open={showConfirm} onClose={() => setShowConfirm(false)}>
        <DialogTitle>确认提交</DialogTitle>
        <DialogContent>
          <Typography>
            您已回答 {answeredCount} / {questions.length} 题，
            {answeredCount < questions.length && `还有 ${questions.length - answeredCount} 题未作答，`}
            确认提交测试吗？
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowConfirm(false)}>取消</Button>
          <Button onClick={handleSubmit} variant="contained" color="success">
            确认提交
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
