import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Card, CardContent,
  Button, Radio, RadioGroup, FormControlLabel, FormControl, FormLabel,
  Checkbox, FormGroup, LinearProgress, Chip, Grid, Alert,
  TextField, Divider, Dialog, DialogTitle, DialogContent, DialogActions,
  AppBar, Toolbar, CircularProgress, Select, MenuItem,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SendIcon from '@mui/icons-material/Send'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import {
  startTest, getCurrentSession, getSessionDetail,
  submitAnswer, submitTest,
  getQuestionTypeLabel, getDifficultyLabel,
  normalizeQuestionType, optionsToArray,
  TestSession as ApiTestSession, TEST_MODE_LABELS,
} from '../services/testService'
import { getSubjects, Subject } from '../services/subjectService'

interface Question {
  id: string
  type: string
  stem: string
  options?: { key: string; text: string }[]
  difficulty: string
  subject_id?: string
}

interface TestSession {
  id: string
  question_count: number
  started_at: string
  mode: string
}

const SUBJECT_TIME_LIMIT = 2 * 60 * 60
const TOTAL_TIME_LIMIT  = 30 * 60

const DIFFICULTY_COLORS: Record<string, 'success' | 'warning' | 'error'> = {
  easy: 'success', medium: 'warning', hard: 'error',
}

export function mapQuestion(q: any): Question {
  return {
    id: String(q.id),
    type: q.type || '',
    stem: q.content || '',
    options: optionsToArray(q.options),
    difficulty: q.difficulty || 'medium',
    subject_id: q.subject_id,
  }
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

interface SubjectGroup {
  subjectId: string
  subject: Subject
  questions: Question[]
}

function buildSubjectGroups(
  questions: Question[],
  subjectOrder: string[],
  subjectMap: Record<string, Subject>,
): SubjectGroup[] {
  const groups: SubjectGroup[] = []
  const seen = new Set<string>()
  for (const sid of subjectOrder) {
    if (seen.has(sid)) continue
    const subject = subjectMap[sid]
    if (!subject) continue
    const qs = questions.filter(q => q.subject_id === sid)
    if (qs.length === 0) continue
    groups.push({ subjectId: sid, subject, questions: qs })
    seen.add(sid)
  }
  for (const q of questions) {
    if (seen.has(q.subject_id || '')) continue
    seen.add(q.subject_id || '')
    const subject = subjectMap[q.subject_id || '']
    if (!subject) continue
    groups.push({ subjectId: q.subject_id!, subject, questions: [q] })
  }
  return groups
}

export default function PracticePage() {
  const navigate = useNavigate()
  const { subjectId } = useParams<{ subjectId?: string }>()
  const location = useLocation()
  const stateMode = (location.state as any)?.mode as 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST' | undefined

  const [session, setSession] = useState<TestSession | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [setupPhase, setSetupPhase] = useState(true)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [availableSubjects, setAvailableSubjects] = useState<Subject[]>([])
  const [practiceMode, setPracticeMode] = useState<'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'>('PRACTICE')
  const [practiceSubject, setPracticeSubject] = useState<string>('')
  const [practiceCount, setPracticeCount] = useState(10)

  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [savedAnswers, setSavedAnswers] = useState<Record<string, boolean>>({})

  const [subjectGroups, setSubjectGroups] = useState<SubjectGroup[]>([])
  const [subjectMap, setSubjectMap] = useState<Record<string, Subject>>({})
  const [subjectOrder, setSubjectOrder] = useState<string[]>([])
  const [currentGroupIdx, setCurrentGroupIdx] = useState(0)
  const [currentIdxInGroup, setCurrentIdxInGroup] = useState(0)

  const [totalTimeLeft, setTotalTimeLeft] = useState(TOTAL_TIME_LIMIT)
  const [subjectTimeLeft, setSubjectTimeLeft] = useState(SUBJECT_TIME_LIMIT)
  const [forcedSubmit, setForcedSubmit] = useState(false)

  const totalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const subjectTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearTimers = () => {
    if (totalTimerRef.current) { clearInterval(totalTimerRef.current); totalTimerRef.current = null }
    if (subjectTimerRef.current) { clearInterval(subjectTimerRef.current); subjectTimerRef.current = null }
  }

  const startTotalTimer = () => {
    clearTimers()
    totalTimerRef.current = setInterval(() => {
      setTotalTimeLeft(prev => {
        if (prev <= 1) {
          clearTimers()
          setForcedSubmit(true)
          void handleSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const startSubjectTimer = () => {
    setSubjectTimeLeft(SUBJECT_TIME_LIMIT)
    if (subjectTimerRef.current) { clearInterval(subjectTimerRef.current); subjectTimerRef.current = null }
    subjectTimerRef.current = setInterval(() => {
      setSubjectTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(subjectTimerRef.current!)
          subjectTimerRef.current = null
          if (currentGroupIdx < subjectGroups.length - 1) {
            setCurrentGroupIdx(prev => prev + 1)
            setCurrentIdxInGroup(0)
          } else {
            void handleSubmit()
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const initTestData = (detail: any, sessionObj: any, sMap: Record<string, Subject>) => {
    const sOrder: string[] =
      sessionObj?.subject_order || sessionObj?.subject_ids ||
      detail.session?.subject_order || detail.session?.subject_ids || []
    const qs = (detail.questions as any[]).map(mapQuestion)
    const groups = buildSubjectGroups(qs, sOrder, sMap)
    setSubjectMap(sMap)
    setSubjectOrder(sOrder)
    setSubjectGroups(groups)
    setQuestions(qs)
    setSession({
      id: sessionObj.id || detail.session?.id,
      question_count: sessionObj?.question_count ?? sessionObj?.total_questions ?? qs.length,
      started_at: sessionObj?.started_at ?? detail.session?.started_at ?? new Date().toISOString(),
      mode: sessionObj?.mode ?? 'PRACTICE',
    })
    const saved: Record<string, any> = {}
    const savedSet: Record<string, boolean> = {}
    ;(detail.answers as any[]).forEach((a: any) => {
      if (a.user_answer != null && String(a.user_answer).trim() !== '') {
        const raw = String(a.user_answer)
        const q = qs.find((x: any) => String(x.id) === String(a.question_id))
        const isMulti = !!(q && normalizeQuestionType(q.type).includes('MULTIPLE'))
        saved[a.question_id] = isMulti
          ? raw.split(',').map((s: string) => s.trim()).filter(Boolean)
          : raw
        savedSet[a.question_id] = true
      }
    })
    setAnswers(saved)
    setSavedAnswers(savedSet)
    setCurrentGroupIdx(0)
    setCurrentIdxInGroup(0)
    setTotalTimeLeft(TOTAL_TIME_LIMIT)
    setSubjectTimeLeft(SUBJECT_TIME_LIMIT)
    startTotalTimer()
    startSubjectTimer()
  }

  useEffect(() => {
    const loadTest = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const navState = location.state as any
        if (navState?.questions?.length) {
          const subs: any[] = navState.subjects || []
          const sMap: Record<string, Subject> = {}
          for (const s of subs) sMap[s.id] = s
          const sOrder: string[] = navState.subject_order || navState.subject_ids || []
          const qs = (navState.questions as any[]).map(mapQuestion)
          const groups = buildSubjectGroups(qs, sOrder, sMap)
          setSubjectMap(sMap)
          setSubjectOrder(sOrder)
          setSubjectGroups(groups)
          setQuestions(qs)
          setSession({
            id: navState.sessionId,
            question_count: navState.session?.question_count ?? qs.length,
            started_at: navState.session?.started_at ?? new Date().toISOString(),
            mode: navState.mode ?? 'PRACTICE',
          })
          const saved: Record<string, any> = {}
          const savedSet: Record<string, boolean> = {}
          ;(navState.answers as any[] || []).forEach((a: any) => {
            if (a.user_answer != null && String(a.user_answer).trim() !== '') {
              const raw = String(a.user_answer)
              const q = qs.find((x: any) => String(x.id) === String(a.question_id))
              const isMulti = !!(q && normalizeQuestionType(q.type).includes('MULTIPLE'))
              saved[a.question_id] = isMulti
                ? raw.split(',').map((s: string) => s.trim()).filter(Boolean)
                : raw
              savedSet[a.question_id] = true
            }
          })
          setAnswers(saved)
          setSavedAnswers(savedSet)
          setCurrentGroupIdx(0)
          setCurrentIdxInGroup(0)
          setTotalTimeLeft(TOTAL_TIME_LIMIT)
          setSubjectTimeLeft(SUBJECT_TIME_LIMIT)
          startTotalTimer()
          startSubjectTimer()
          setSetupPhase(false)
          setLoading(false)
          return
        }

        const apiSession = await getCurrentSession()
        if (apiSession) {
          const detail = await getSessionDetail(apiSession.id)
          const sMap: Record<string, Subject> = {}
          for (const s of ((detail.subjects as unknown) as any[] || [])) sMap[s.id] = s
          initTestData(detail, apiSession, sMap)
          setSetupPhase(false)
          setLoading(false)
          return
        }

        setSetupPhase(true)
        const subs = await getSubjects()
        setAvailableSubjects(subs || [])
        if (subjectId) setPracticeSubject(subjectId)
        if (stateMode) {
          setPracticeMode(stateMode)
          const newSession = await startTest({
            mode: stateMode,
            subject_id: subjectId || undefined,
            question_count: 10,
            shuffle: true,
          })
          const detail = await getSessionDetail(newSession.id)
          const sMap: Record<string, Subject> = {}
          for (const s of ((detail.subjects as unknown) as any[] || [])) sMap[s.id] = s
          initTestData(detail, newSession, sMap)
          setSetupPhase(false)
        }
      } catch (e: any) {
        setLoadError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setLoading(false)
      }
    }
    loadTest()
    return () => clearTimers()
  }, [subjectId])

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
      const sMap: Record<string, Subject> = {}
      for (const s of ((detail.subjects as unknown) as any[] || [])) sMap[s.id] = s
      initTestData(detail, started, sMap)
      setSetupPhase(false)
    } catch (e: any) {
      setSetupError(e?.response?.data?.detail || e?.message || String(e))
    } finally {
      setSetupLoading(false)
    }
  }

  const saveAnswer = async (questionId: string, value: string) => {
    if (!session) return
    setSavedAnswers(prev => ({ ...prev, [questionId]: false }))
    try {
      await submitAnswer(session.id, questionId, value)
      setSavedAnswers(prev => ({ ...prev, [questionId]: true }))
    } catch {
      setSavedAnswers(prev => ({ ...prev, [questionId]: false }))
    }
  }

  const handleSelectAnswer = (questionId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }))
    void saveAnswer(questionId, value)
  }

  const handleMultiSelect = (questionId: string, optionKey: string) => {
    const current: string[] = answers[questionId] as string[] || []
    const newValue = current.includes(optionKey)
      ? current.filter(k => k !== optionKey)
      : [...current, optionKey]
    setAnswers(prev => ({ ...prev, [questionId]: newValue }))
    void saveAnswer(questionId, newValue.join(','))
  }

  const handleSubmit = async () => {
    if (!session || submitting) return
    clearTimers()
    setSubmitting(true)
    setShowConfirm(false)
    setSubmitError(null)
    try {
      const pending: Promise<void>[] = []
      Object.entries(answers).forEach(([qid, val]) => {
        if (!savedAnswers[qid]) {
          pending.push(saveAnswer(qid, Array.isArray(val) ? val.join(',') : String(val ?? '')))
        }
      })
      await Promise.all(pending)
      await submitTest(session.id)
      navigate(`/test-result/${session.id}`)
    } catch (e: any) {
      setSubmitError(e?.response?.data?.detail || e?.message || String(e))
      setSubmitting(false)
      startTotalTimer()
    }
  }

  const goToGroupQuestion = (groupIdx: number, questionIdx: number) => {
    setCurrentGroupIdx(groupIdx)
    setCurrentIdxInGroup(questionIdx)
  }

  const currentGroup = subjectGroups[currentGroupIdx]
  const currentQuestion = currentGroup?.questions[currentIdxInGroup]
  const qType = currentQuestion ? normalizeQuestionType(currentQuestion.type) : ''

  const currentGroupAnswered = currentGroup
    ? currentGroup.questions.filter(q => answers[q.id] != null && String(answers[q.id]).trim() !== '').length
    : 0
  const currentGroupProgress = currentGroup && currentGroup.questions.length > 0
    ? (currentGroupAnswered / currentGroup.questions.length) * 100
    : 0

  const answeredCount = Object.keys(answers).length
  const totalQuestions = questions.length
  const totalProgress = totalQuestions > 0 ? (answeredCount / totalQuestions) * 100 : 0

  const isLastInGroup = currentGroup ? currentIdxInGroup === currentGroup.questions.length - 1 : false
  const isLastGroup = currentGroupIdx === subjectGroups.length - 1

  if (setupPhase) {
    const MODE_OPTIONS = [
      { value: 'PRACTICE',     label: '专项练习', desc: '针对薄弱知识点强化训练' },
      { value: 'CHAPTER_TEST', label: '章节测试', desc: '按章节检验学习效果' },
      { value: 'MOCK_EXAM',    label: '模拟考试', desc: '全真模拟，感受考试节奏' },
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
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>选择科目（可选）</Typography>
            {loading ? (
              <Box sx={{ textAlign: 'center', py: 2 }}><CircularProgress size={24} /></Box>
            ) : (
              <FormControl fullWidth size="small">
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>选择科目</Typography>
                <Select value={practiceSubject} onChange={e => setPracticeSubject(e.target.value)}>
                  <MenuItem value="">全部科目</MenuItem>
                  {availableSubjects.map(s => (
                    <MenuItem key={s.id} value={s.id}>{s.name}（{s.code}）</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </Paper>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>题目数量</Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {COUNT_OPTIONS.map(n => (
                <Chip
                  key={n} label={`${n} 题`} clickable
                  color={practiceCount === n ? 'primary' : 'default'}
                  onClick={() => setPracticeCount(n)}
                  variant={practiceCount === n ? 'filled' : 'outlined'}
                />
              ))}
            </Box>
          </Paper>
          <Box sx={{ textAlign: 'center' }}>
            <Button variant="contained" size="large" onClick={handleStartPractice}
              disabled={setupLoading}
              startIcon={setupLoading ? <CircularProgress size={18} color="inherit" /> : null}
              sx={{ minWidth: 200 }}>
              {setupLoading ? '加载中...' : '开始练习'}
            </Button>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              或 <Button size="small" onClick={() => navigate('/subjects')}>前往科目管理</Button> 导入更多题目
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

  if (!currentQuestion || !currentGroup) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="warning">没有可用的题目。</Alert>
        <Button variant="contained" sx={{ mt: 2 }} onClick={() => navigate('/')}>返回首页</Button>
      </Container>
    )
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* AppBar */}
      <AppBar position="static" color="primary">
        <Toolbar sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontSize: '0.95rem' }}>
              {currentGroup.subject.name}
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.7, fontSize: '0.7rem' }}>
              第 {currentGroupIdx + 1} / {subjectGroups.length} 科
              {' · '}第 {currentIdxInGroup + 1} 题（共 {currentGroup.questions.length} 题）
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexShrink: 0 }}>
            <Chip
              icon={<AccessTimeIcon sx={{ fontSize: '15px !important' }} />}
              label={`本门 ${formatTime(subjectTimeLeft)}`}
              sx={{
                bgcolor: subjectTimeLeft < 300 ? 'error.dark' : 'rgba(255,255,255,0.2)',
                color: 'white', fontWeight: 'bold', fontSize: '0.78rem',
              }}
            />
            <Chip
              icon={<AccessTimeIcon sx={{ fontSize: '15px !important' }} />}
              label={`总 ${formatTime(totalTimeLeft)}`}
              sx={{
                bgcolor: totalTimeLeft < 300 ? 'error.dark' : 'rgba(255,255,255,0.15)',
                color: 'white', fontWeight: 'bold', fontSize: '0.78rem',
              }}
            />
          </Box>
        </Toolbar>
        <Box sx={{ px: 2, pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', width: 64, fontSize: '0.7rem', flexShrink: 0 }}>
              {currentGroup.subject.name}
            </Typography>
            <LinearProgress
              variant="determinate" value={currentGroupProgress}
              sx={{ flex: 1, height: 4, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.2)', '& .MuiLinearProgress-bar': { bgcolor: '#fff' } }}
            />
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', width: 36, textAlign: 'right', fontSize: '0.7rem' }}>
              {currentGroupAnswered}/{currentGroup.questions.length}
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate" value={totalProgress}
            sx={{ height: 3, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.12)', '& .MuiLinearProgress-bar': { bgcolor: '#80deea' } }}
          />
        </Box>
      </AppBar>

      <Container maxWidth="md" sx={{ py: 3 }}>
        <Paper sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip
                label={currentGroup.subject.name}
                size="small"
                sx={{ fontWeight: 'bold', bgcolor: 'primary.light', color: 'primary.dark', fontSize: '0.8rem' }}
              />
              <Chip label={getQuestionTypeLabel(currentQuestion.type)} size="small" variant="outlined" />
            </Box>
            <Chip
              label={getDifficultyLabel(currentQuestion.difficulty)}
              size="small"
              color={DIFFICULTY_COLORS[currentQuestion.difficulty as keyof typeof DIFFICULTY_COLORS] as any}
            />
          </Box>

          <Divider sx={{ mb: 3 }} />

          <Typography variant="body1" sx={{ mb: 3, fontSize: '1.05rem', lineHeight: 1.9, fontWeight: '500' }}>
            {currentQuestion.stem}
          </Typography>

          <FormControl component="fieldset" fullWidth>
            {qType === 'SINGLE_CHOICE' && (
              <RadioGroup
                value={answers[currentQuestion.id] || ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {currentQuestion.options?.map(opt => (
                  <Paper
                    key={opt.key}
                    sx={{
                      p: 2, mb: 1, cursor: 'pointer',
                      border: '1px solid',
                      borderColor: answers[currentQuestion.id] === opt.key ? 'primary.main' : 'divider',
                      bgcolor: answers[currentQuestion.id] === opt.key ? 'action.selected' : 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                    onClick={() => handleSelectAnswer(currentQuestion.id, opt.key)}
                  >
                    <FormControlLabel
                      value={opt.key} control={<Radio />}
                      label={<Typography>{opt.key}. {opt.text}</Typography>}
                      sx={{ m: 0, width: '100%', alignItems: 'flex-start' }}
                    />
                  </Paper>
                ))}
              </RadioGroup>
            )}

            {qType === 'MULTI_CHOICE' && (
              <FormGroup>
                <FormLabel sx={{ mb: 1, color: 'text.secondary' }}>（多选）</FormLabel>
                {currentQuestion.options?.map(opt => (
                  <Paper
                    key={opt.key}
                    sx={{
                      p: 2, mb: 1, cursor: 'pointer',
                      border: '1px solid',
                      borderColor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'primary.main' : 'divider',
                      bgcolor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'action.selected' : 'transparent',
                    }}
                    onClick={() => handleMultiSelect(currentQuestion.id, opt.key)}
                  >
                    <FormControlLabel
                      control={<Checkbox checked={(answers[currentQuestion.id] || []).includes(opt.key)} />}
                      label={<Typography>{opt.key}. {opt.text}</Typography>}
                      sx={{ m: 0, alignItems: 'flex-start' }}
                    />
                  </Paper>
                ))}
              </FormGroup>
            )}

            {qType === 'TRUE_FALSE' && (
              <RadioGroup
                value={answers[currentQuestion.id] || ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {[{ val: 'true', label: '正确' }, { val: 'false', label: '错误' }].map(o => (
                  <Paper
                    key={o.val}
                    sx={{
                      p: 2, mb: 1, cursor: 'pointer',
                      border: '1px solid',
                      borderColor: answers[currentQuestion.id] === o.val ? 'primary.main' : 'divider',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                    onClick={() => handleSelectAnswer(currentQuestion.id, o.val)}
                  >
                    <FormControlLabel value={o.val} control={<Radio />} label={o.label} />
                  </Paper>
                ))}
              </RadioGroup>
            )}

            {qType === 'FILL_BLANK' && (
              <TextField
                fullWidth placeholder="请输入答案"
                value={answers[currentQuestion.id] || ''}
                onChange={e => setAnswers(prev => ({ ...prev, [currentQuestion.id]: e.target.value }))}
                onBlur={e => {
                  const v = e.target.value.trim()
                  if (v) handleSelectAnswer(currentQuestion.id, v)
                }}
                sx={{ mt: 2 }}
              />
            )}
          </FormControl>

          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
            <Button
              variant="outlined" startIcon={<ArrowBackIcon />}
              disabled={currentGroupIdx === 0 && currentIdxInGroup === 0}
              onClick={() => {
                if (currentIdxInGroup > 0) {
                  setCurrentIdxInGroup(prev => prev - 1)
                } else if (currentGroupIdx > 0) {
                  const prevGroup = subjectGroups[currentGroupIdx - 1]
                  setCurrentGroupIdx(prev => prev - 1)
                  setCurrentIdxInGroup(prevGroup.questions.length - 1)
                }
              }}
            >
              上一题
            </Button>

            {(() => {
              if (!isLastInGroup) {
                // 非末题 → 下一题
                return (
                  <Button
                    variant="outlined" endIcon={<ArrowForwardIcon />}
                    onClick={() => setCurrentIdxInGroup(prev => prev + 1)}
                  >
                    下一题
                  </Button>
                )
              }
              if (isLastGroup) {
                // 末科末题 → 提交（≤30min 才可点，否则显示剩余时间）
                if (totalTimeLeft <= 30 * 60) {
                  return (
                    <Button
                      variant="contained" color="success" endIcon={<SendIcon />}
                      onClick={() => setShowConfirm(true)} disabled={submitting}
                    >
                      {submitting ? '提交中...' : '提交测试'}
                    </Button>
                  )
                }
                const remaining = TOTAL_TIME_LIMIT - totalTimeLeft
                return (
                  <Button variant="outlined" disabled startIcon={<AccessTimeIcon />}>
                    距交卷开放 {formatTime(remaining)}
                  </Button>
                )
              }
              // 非末科 → 下一科
              return (
                <Button
                  variant="contained" color="info" endIcon={<ArrowForwardIcon />}
                  onClick={() => {
                    setCurrentGroupIdx(prev => prev + 1)
                    setCurrentIdxInGroup(0)
                    startSubjectTimer()
                  }}
                >
                  下一科 {subjectGroups[currentGroupIdx + 1]?.subject.name}
                </Button>
              )
            })()}
          </Box>
        </Paper>

        {/* 答题卡 */}
        <Paper sx={{ p: 2, mt: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="subtitle2">答题卡</Typography>
            <Typography variant="caption" color="text.secondary">
              已答 {answeredCount} / {totalQuestions} 题
            </Typography>
          </Box>

          {subjectGroups.map((group, gi) => {
            const answered = group.questions.filter(q => answers[q.id] != null && String(answers[q.id]).trim() !== '').length
            const pct = group.questions.length > 0 ? (answered / group.questions.length) * 100 : 0
            const isActive = gi === currentGroupIdx
            return (
              <Box key={group.subjectId} sx={{ mb: 1.5 }}>
                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, cursor: 'pointer' }}
                  onClick={() => goToGroupQuestion(gi, 0)}
                >
                  <Typography
                    variant="caption" fontWeight="bold"
                    color={isActive ? 'primary' : 'text.secondary'}
                    sx={{ width: 72, fontSize: '0.72rem', flexShrink: 0 }}
                  >
                    {isActive ? '\u25B6 ' : ''}{group.subject.name}
                  </Typography>
                  <LinearProgress
                    variant="determinate" value={pct}
                    sx={{
                      flex: 1, height: 3, borderRadius: 2,
                      bgcolor: 'grey.200',
                      '& .MuiLinearProgress-bar': { bgcolor: isActive ? 'primary.main' : 'grey.400' },
                    }}
                  />
                  <Typography variant="caption" color="text.secondary" sx={{ width: 32, textAlign: 'right', fontSize: '0.68rem' }}>
                    {answered}/{group.questions.length}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, pl: 9 }}>
                  {group.questions.map((q, qi) => {
                    const isAnswered = answers[q.id] != null && String(answers[q.id]).trim() !== ''
                    const isCurrent = gi === currentGroupIdx && qi === currentIdxInGroup
                    return (
                      <Chip
                        key={q.id} label={qi + 1} clickable
                        onClick={() => goToGroupQuestion(gi, qi)}
                        size="small"
                        sx={{
                          minWidth: 28, height: 24, fontSize: '0.68rem',
                          bgcolor: isCurrent ? 'primary.main' : isAnswered ? 'primary.light' : 'grey.200',
                          color: isCurrent ? 'white' : isAnswered ? 'primary.dark' : 'text.secondary',
                          fontWeight: isCurrent ? 'bold' : 'normal',
                        }}
                      />
                    )
                  })}
                </Box>
              </Box>
            )
          })}
        </Paper>

        {submitError && <Alert severity="error" sx={{ mt: 2 }}>提交失败：{submitError}</Alert>}
      </Container>

      <Dialog open={showConfirm} onClose={() => !submitting && setShowConfirm(false)}>
        <DialogTitle>确认提交</DialogTitle>
        <DialogContent>
          <Typography>
            已回答 {answeredCount} / {totalQuestions} 题，
            {answeredCount < totalQuestions && (
              <>还有 <strong>{totalQuestions - answeredCount}</strong> 题未作答，</>
            )}
            确认提交测试吗？
          </Typography>
          {totalTimeLeft < 60 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              全局剩余时间不足 {totalTimeLeft} 秒，系统即将自动交卷！
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowConfirm(false)} disabled={submitting}>取消</Button>
          <Button onClick={() => void handleSubmit()} variant="contained" color="success" disabled={submitting}>
            {submitting ? '提交中...' : '确认提交'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
