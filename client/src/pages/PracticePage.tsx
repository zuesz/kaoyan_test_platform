import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Card, CardContent,
  Button, Radio, RadioGroup, FormControlLabel, FormControl, FormLabel,
  Checkbox, FormGroup, LinearProgress, Chip, Grid, Alert,
  TextField, Divider, Dialog, DialogTitle, DialogContent, DialogActions,
  AppBar, Toolbar, CircularProgress, Select, MenuItem, InputLabel,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SendIcon from '@mui/icons-material/Send'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import TimerIcon from '@mui/icons-material/Timer'
import CoffeeIcon from '@mui/icons-material/Coffee'
import {
  startTest, getCurrentSession, getSessionDetail,
  submitAnswer, submitTest,
  getQuestionTypeLabel, getDifficultyLabel,
  normalizeQuestionType, optionsToArray,
  TestSession as ApiTestSession,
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

const GROUP_TIME_LIMIT  = 2 * 60 * 60   // 每科2小时
const TOTAL_TIME_LIMIT  = 30 * 60         // 全局30分钟强制交卷
const REST_OPTIONS      = [0, 5, 10, 15, 30] // 休息选项（分钟）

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
  const [groupTimeLeft, setGroupTimeLeft] = useState(GROUP_TIME_LIMIT)
  const [forcedSubmit, setForcedSubmit] = useState(false)

  // ── 暂停休息对话框 ─────────────────────────────────────
  const [showPause, setShowPause] = useState(false)
  const [restMinutes, setRestMinutes] = useState(5)
  const [isResting, setIsResting] = useState(false)
  const [restTimeLeft, setRestTimeLeft] = useState(0) // 秒
  const restTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const totalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const groupTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearAllTimers = () => {
    if (totalTimerRef.current) { clearInterval(totalTimerRef.current); totalTimerRef.current = null }
    if (groupTimerRef.current)  { clearInterval(groupTimerRef.current);  groupTimerRef.current = null }
    if (restTimerRef.current)  { clearInterval(restTimerRef.current);  restTimerRef.current = null }
  }

  const startTotalTimer = () => {
    clearAllTimers()
    totalTimerRef.current = setInterval(() => {
      setTotalTimeLeft(prev => {
        if (prev <= 1) {
          clearAllTimers()
          setForcedSubmit(true)
          void handleSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const startGroupTimer = () => {
    setGroupTimeLeft(GROUP_TIME_LIMIT)
    if (groupTimerRef.current) { clearInterval(groupTimerRef.current); groupTimerRef.current = null }
    groupTimerRef.current = setInterval(() => {
      setGroupTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(groupTimerRef.current!)
          groupTimerRef.current = null
          void handleGroupTimeUp()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  // 某科时间到：停止计时，推进下一科
  const handleGroupTimeUp = () => {
    const nextIdx = currentGroupIdx + 1
    if (nextIdx < subjectGroups.length) {
      setCurrentGroupIdx(nextIdx)
      setCurrentIdxInGroup(0)
      setGroupTimeLeft(GROUP_TIME_LIMIT)
      startGroupTimer()
    } else {
      void handleSubmit()
    }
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
    setGroupTimeLeft(GROUP_TIME_LIMIT)
    startTotalTimer()
    startGroupTimer()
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
          setGroupTimeLeft(GROUP_TIME_LIMIT)
          startTotalTimer()
          startGroupTimer()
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
      } catch (e: any) {
        setLoadError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setLoading(false)
      }
    }
    loadTest()
    return () => clearAllTimers()
  }, [])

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

  // 提交整卷
  const handleSubmit = async () => {
    if (!session || submitting) return
    clearAllTimers()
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

  // 提交当前组，进入休息→下一组
  const handleFinishGroupAndRest = (restMins: number) => {
    setShowPause(false)
    clearAllTimers()

    if (restMins === 0) {
      // 无间隔，直接下一科
      advanceToNextGroup()
    } else {
      // 开始休息倒计时
      setRestTimeLeft(restMins * 60)
      setIsResting(true)
      restTimerRef.current = setInterval(() => {
        setRestTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(restTimerRef.current!)
            restTimerRef.current = null
            setIsResting(false)
            advanceToNextGroup()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    }
  }

  const advanceToNextGroup = () => {
    const nextIdx = currentGroupIdx + 1
    if (nextIdx < subjectGroups.length) {
      setCurrentGroupIdx(nextIdx)
      setCurrentIdxInGroup(0)
      setGroupTimeLeft(GROUP_TIME_LIMIT)
      startTotalTimer()
      startGroupTimer()
    } else {
      // 最后科答完，直接提交
      void handleSubmit()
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
  const isLastGroup   = currentGroupIdx === subjectGroups.length - 1
  const isGroupAnswered = currentGroup
    ? currentGroup.questions.every(q => answers[q.id] != null && String(answers[q.id]).trim() !== '')
    : false

  if (isResting) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Paper sx={{ p: 5, textAlign: 'center', maxWidth: 400 }}>
          <CoffeeIcon sx={{ fontSize: 64, color: 'primary.main', mb: 2 }} />
          <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>
            ☕ 休息一下
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            距离下一科开始还有
          </Typography>
          <Typography variant="h3" fontWeight="bold" color="primary.main" sx={{ mb: 3, fontFamily: 'monospace' }}>
            {formatTime(restTimeLeft)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {subjectGroups[currentGroupIdx + 1]
              ? `下一科：${subjectGroups[currentGroupIdx + 1].subject.name}`
              : '即将提交测试'}
          </Typography>
          <Button variant="outlined" sx={{ mt: 3 }} onClick={() => {
            clearInterval(restTimerRef.current!)
            restTimerRef.current = null
            setIsResting(false)
            advanceToNextGroup()
          }}>
            立即开始下一科
          </Button>
        </Paper>
      </Box>
    )
  }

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
            <FormControl component="fieldset" sx={{ mb: 3 }}>
              <FormLabel component="legend" sx={{ fontWeight: 'bold', mb: 1 }}>练习模式</FormLabel>
              <RadioGroup
                value={practiceMode}
                onChange={e => setPracticeMode(e.target.value as any)}
              >
                {MODE_OPTIONS.map(opt => (
                  <Paper key={opt.value} sx={{ p: 1.5, mb: 1, border: '1px solid', borderColor: practiceMode === opt.value ? 'primary.main' : 'divider' }}>
                    <FormControlLabel
                      value={opt.value}
                      control={<Radio />}
                      label={<Box><Typography fontWeight="bold">{opt.label}</Typography><Typography variant="caption" color="text.secondary">{opt.desc}</Typography></Box>}
                    />
                  </Paper>
                ))}
              </RadioGroup>
            </FormControl>
            <Divider sx={{ mb: 2 }} />
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>科目</InputLabel>
              <Select
                value={practiceSubject}
                label="科目"
                onChange={e => setPracticeSubject(e.target.value)}
              >
                <MenuItem value="">全部科目</MenuItem>
                {availableSubjects.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </Select>
            </FormControl>
            <Typography fontWeight="bold" sx={{ mb: 1 }}>题目数量</Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
              {COUNT_OPTIONS.map(n => (
                <Chip
                  key={n}
                  label={`${n} 题`}
                  onClick={() => setPracticeCount(n)}
                  color={practiceCount === n ? 'primary' : 'default'}
                  variant={practiceCount === n ? 'filled' : 'outlined'}
                />
              ))}
            </Box>
            <Button
              variant="contained"
              size="large"
              fullWidth
              onClick={handleStartPractice}
              disabled={setupLoading}
              startIcon={setupLoading ? <CircularProgress size={18} /> : null}
            >
              {setupLoading ? '启动中…' : '开始练习'}
            </Button>
          </Paper>
        </Container>
      </Box>
    )
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (loadError) {
    return (
      <Container sx={{ py: 4 }}>
        <Alert severity="error">{loadError}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => window.location.reload()}>刷新重试</Button>
      </Container>
    )
  }

  if (!currentQuestion) {
    return (
      <Container sx={{ py: 4 }}>
        <Alert severity="info">题目加载中或无可用题目</Alert>
      </Container>
    )
  }

  const currentAnswer = answers[currentQuestion.id]
  const isMulti = qType.includes('MULTIPLE')
  const isJudge = qType === 'TRUE_FALSE'
  const isFillBlank = qType === 'BLANK'
  const isEssay = qType === 'ESSAY'

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* ── 顶部栏 ─────────────────────────────────── */}
      <AppBar position="sticky" elevation={1} sx={{ bgcolor: 'white', color: 'text.primary' }}>
        <Toolbar variant="dense" sx={{ gap: 1 }}>
          <Typography variant="subtitle1" fontWeight="bold" sx={{ color: 'primary.main' }}>
            {currentGroup?.subject?.name ?? '测试中'}
          </Typography>
          <Box sx={{ flex: 1 }} />
          {/* 全局计时 */}
          <Chip
            icon={<AccessTimeIcon />}
            label={`全局 ${formatTime(totalTimeLeft)}`}
            color={totalTimeLeft < 600 ? 'error' : 'default'}
            size="small"
            variant="outlined"
          />
          {/* 本科计时 */}
          <Chip
            icon={<TimerIcon />}
            label={formatTime(groupTimeLeft)}
            color={groupTimeLeft < 600 ? 'error' : 'primary'}
            size="small"
          />
        </Toolbar>
        {/* 全局进度 */}
        <LinearProgress
          variant="determinate"
          value={totalProgress}
          sx={{ height: 4 }}
        />
      </AppBar>

      <Container maxWidth="md" sx={{ py: 3 }}>
        {/* ── 题号区 ─────────────────────────────────── */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
          <Chip
            label={`${currentGroupIdx + 1} / ${subjectGroups.length}`}
            size="small"
            color="primary"
            variant="outlined"
          />
          <Chip
            label={`第 ${currentIdxInGroup + 1} 题 / 共 ${currentGroup?.questions.length ?? 0} 题`}
            size="small"
            variant="outlined"
          />
          <Chip
            label={getQuestionTypeLabel(currentQuestion.type)}
            size="small"
            color="secondary"
            variant="outlined"
          />
          <Chip
            label={getDifficultyLabel(currentQuestion.difficulty)}
            size="small"
            color={DIFFICULTY_COLORS[currentQuestion.difficulty] || 'default'}
          />
          {/* 本科进度 */}
          <Box sx={{ flex: 1 }} />
          <Typography variant="caption" color="text.secondary">
            {currentGroupAnswered} / {currentGroup?.questions.length} 已答
          </Typography>
        </Box>

        {/* ── 题目内容 ─────────────────────────────────── */}
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
            {currentQuestion.stem}
          </Typography>
        </Paper>

        {/* ── 选项区 ─────────────────────────────────── */}
        {isMulti ? (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                多选题（可多选）
              </FormLabel>
              <FormGroup>
                {(currentQuestion.options || []).map(opt => {
                  const checked = (currentAnswer as string[] || []).includes(opt.key)
                  return (
                    <FormControlLabel
                      key={opt.key}
                      control={
                        <Checkbox
                          checked={checked}
                          onChange={() => handleMultiSelect(currentQuestion.id, opt.key)}
                        />
                      }
                      label={<Typography>{opt.key}. {opt.text}</Typography>}
                      sx={{
                        mb: 0.5,
                        p: 1,
                        borderRadius: 1,
                        bgcolor: checked ? 'primary.50' : 'transparent',
                        border: '1px solid',
                        borderColor: checked ? 'primary.light' : 'transparent',
                      }}
                    />
                  )
                })}
              </FormGroup>
            </FormControl>
          </Paper>
        ) : isJudge ? (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                判断题
              </FormLabel>
              <RadioGroup
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {['true', 'false'].map(v => (
                  <FormControlLabel
                    key={v}
                    value={v}
                    control={<Radio />}
                    label={v === 'true' ? '正确' : '错误'}
                    sx={{ mb: 0.5, p: 1, borderRadius: 1, bgcolor: currentAnswer === v ? 'primary.50' : 'transparent', border: '1px solid', borderColor: currentAnswer === v ? 'primary.light' : 'transparent' }}
                  />
                ))}
              </RadioGroup>
            </FormControl>
          </Paper>
        ) : isFillBlank ? (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl fullWidth>
              <TextField
                label="填空答案"
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
                placeholder="请输入答案"
                variant="outlined"
              />
            </FormControl>
          </Paper>
        ) : isEssay ? (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl fullWidth>
              <TextField
                label="简答/论述"
                multiline
                rows={8}
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
                placeholder="请输入答案"
                variant="outlined"
              />
            </FormControl>
          </Paper>
        ) : (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                单选题
              </FormLabel>
              <RadioGroup
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {(currentQuestion.options || []).map(opt => (
                  <FormControlLabel
                    key={opt.key}
                    value={opt.key}
                    control={<Radio />}
                    label={<Typography>{opt.key}. {opt.text}</Typography>}
                    sx={{
                      mb: 0.5, p: 1, borderRadius: 1,
                      bgcolor: currentAnswer === opt.key ? 'primary.50' : 'transparent',
                      border: '1px solid',
                      borderColor: currentAnswer === opt.key ? 'primary.light' : 'transparent',
                    }}
                  />
                ))}
              </RadioGroup>
            </FormControl>
          </Paper>
        )}

        {/* ── 导航按钮 ─────────────────────────────────── */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            disabled={currentIdxInGroup === 0}
            onClick={() => goToGroupQuestion(currentGroupIdx, currentIdxInGroup - 1)}
          >
            上一题
          </Button>

          <Box sx={{ display: 'flex', gap: 1 }}>
            {/* 非末题 → 下一题 */}
            {!isLastInGroup && (
              <Button
                variant="contained"
                endIcon={<ArrowForwardIcon />}
                onClick={() => goToGroupQuestion(currentGroupIdx, currentIdxInGroup + 1)}
              >
                下一题
              </Button>
            )}

            {/* 末题：显示不同操作按钮 */}
            {isLastInGroup && (
              <>
                {/* 最后科全部完成 → 提交 */}
                {isLastGroup ? (
                  totalTimeLeft <= 30 * 60 ? (
                    <Button
                      variant="contained"
                      color="warning"
                      startIcon={<SendIcon />}
                      onClick={() => setShowConfirm(true)}
                    >
                      提交测试
                    </Button>
                  ) : (
                    <Button
                      variant="outlined"
                      startIcon={<AccessTimeIcon />}
                      disabled
                      sx={{ minWidth: 200 }}
                    >
                      距交卷开放 {formatTime(30 * 60 - totalTimeLeft)}
                    </Button>
                  )
                ) : (
                  /* 非最后科 → 完成本科 + 休息 */
                  isGroupAnswered ? (
                    <Button
                      variant="contained"
                      color="secondary"
                      endIcon={<ArrowForwardIcon />}
                      onClick={() => setShowPause(true)}
                    >
                      完成本科 · 继续下一科
                    </Button>
                  ) : (
                    <Button
                      variant="outlined"
                      endIcon={<ArrowForwardIcon />}
                      onClick={() => setShowPause(true)}
                    >
                      完成本科 · 继续下一科
                    </Button>
                  )
                )}
              </>
            )}
          </Box>
        </Box>

        {/* ── 答题卡 ─────────────────────────────────── */}
        <Paper sx={{ p: 2, mt: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
            📋 答题卡
          </Typography>
          {subjectGroups.map((grp, gi) => (
            <Box key={grp.subjectId} sx={{ mb: 2 }}>
              <Divider sx={{ mb: 1 }}>
                <Chip
                  label={`${gi + 1}. ${grp.subject.name}`}
                  size="small"
                  color={gi === currentGroupIdx ? 'primary' : 'default'}
                  variant="outlined"
                />
              </Divider>
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                {grp.questions.map((q, qi) => {
                  const answered = answers[q.id] != null && String(answers[q.id]).trim() !== ''
                  const isCurrent = gi === currentGroupIdx && qi === currentIdxInGroup
                  return (
                    <Chip
                      key={q.id}
                      label={qi + 1}
                      size="small"
                      onClick={() => goToGroupQuestion(gi, qi)}
                      sx={{
                        cursor: 'pointer',
                        bgcolor: isCurrent ? 'primary.main' : answered ? 'success.light' : 'grey.200',
                        color: isCurrent || answered ? 'white' : 'text.primary',
                        '&:hover': { bgcolor: isCurrent ? 'primary.dark' : 'success.main', color: 'white' },
                      }}
                    />
                  )
                })}
              </Box>
            </Box>
          ))}
        </Paper>
      </Container>

      {/* ── 提交确认对话框 ─────────────────────────── */}
      <Dialog open={showConfirm} onClose={() => setShowConfirm(false)}>
        <DialogTitle>确认提交</DialogTitle>
        <DialogContent>
          <Typography>确定要提交测试吗？提交后将无法修改答案。</Typography>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>
            已答 {answeredCount} / {totalQuestions} 题
          </Typography>
          {submitError && <Alert severity="error" sx={{ mt: 1 }}>{submitError}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowConfirm(false)}>取消</Button>
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={submitting}
            startIcon={submitting ? <CircularProgress size={16} /> : <SendIcon />}
          >
            {submitting ? '提交中…' : '确认提交'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── 暂停休息对话框 ─────────────────────────── */}
      <Dialog open={showPause} onClose={() => setShowPause(false)}>
        <DialogTitle>
          🎉 {currentGroup?.subject?.name} 已完成！
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            本科 {currentGroup?.questions.length} 题，已答 {currentGroupAnswered} 题。
          </Typography>
          {currentGroupIdx + 1 < subjectGroups.length && (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>下一科：{subjectGroups[currentGroupIdx + 1].subject.name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                选择休息时间（可跳过，直接开始）
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {REST_OPTIONS.map(mins => (
                  <Chip
                    key={mins}
                    label={mins === 0 ? '立即开始' : `${mins} 分钟`}
                    onClick={() => setRestMinutes(mins)}
                    color={restMinutes === mins ? 'primary' : 'default'}
                    variant={restMinutes === mins ? 'filled' : 'outlined'}
                    sx={{ cursor: 'pointer' }}
                  />
                ))}
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowPause(false)}>取消</Button>
          <Button
            variant="contained"
            color="secondary"
            onClick={() => handleFinishGroupAndRest(restMinutes)}
          >
            {currentGroupIdx + 1 < subjectGroups.length
              ? (restMinutes === 0 ? '立即开始下一科' : `${restMinutes} 分钟后开始下一科`)
              : '提交测试'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
