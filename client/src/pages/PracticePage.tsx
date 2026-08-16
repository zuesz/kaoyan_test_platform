import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Container, Box, Typography, useMediaQuery, Paper, Card, CardContent,
  Button, Radio, RadioGroup, FormControlLabel, FormControl, FormLabel,
  Checkbox, FormGroup, LinearProgress, Chip, Grid, Alert, FormHelperText,
  ListItemText, Stack, ToggleButton, ToggleButtonGroup, Tooltip,
  TextField, Divider, Dialog, DialogTitle, DialogContent, DialogActions,
  AppBar, Toolbar, CircularProgress, Select, MenuItem, InputLabel,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SendIcon from '@mui/icons-material/Send'
import EditIcon from '@mui/icons-material/Edit'
import DownloadIcon from '@mui/icons-material/Download'
import SolutionDialog from '../components/SolutionDialog'
import {
  startTest, getCurrentSession, getSessionDetail,
  submitAnswer, submitTest, getSubjectResult,
  getQuestionTypeLabel, getDifficultyLabel,
  normalizeQuestionType, optionsToArray,
  TestSession as ApiTestSession,
} from '../services/testService'
import { getSubjects, getQuestionCount, Subject } from '../services/subjectService'
import { RichText, RichTextEditor } from '../components/RichText'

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

const GROUP_TIME_LIMIT      = 2 * 60 * 60   // 每科时长（参考考研单科，UI 不展示倒计时）

// ── 考研题型结构模板（每科题量 / 题型，参考真实考研）──────────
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

// 计算单科实际抽取题量（受题库可用量约束）
function planCountForSubject(subject: Subject, available: number): number {
  return Math.min(getKaoyanPlan(subject).total, available)
}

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

const QUESTION_TYPE_ORDER: Record<string, number> = {
  single_choice: 0,
  multiple_choice: 1,
  true_false: 2,
  blank: 3,
  short_answer: 4,
  essay: 5,
}

function buildSubjectGroups(
  questions: Question[],
  subjectOrder: string[],
  subjectMap: Record<string, Subject>,
): SubjectGroup[] {
  // 先按 id 去重，避免同一题目出现两次导致答题卡渲染 key 冲突
  const qseen = new Set<string>()
  const dedupQuestions = questions.filter(q => {
    if (!q?.id || qseen.has(q.id)) return false
    qseen.add(q.id)
    return true
  })
  const groups: SubjectGroup[] = []
  const seen = new Set<string>()
  for (const sid of subjectOrder) {
    if (seen.has(sid)) continue
    const subject = subjectMap[sid]
    if (!subject) continue
    const qs = dedupQuestions.filter(q => q.subject_id === sid)
    if (qs.length === 0) continue
    // 按题型排序，保证「下一题」在同一题型内顺序推进，不会跨题型跳题
    qs.sort((a, b) => (QUESTION_TYPE_ORDER[a.type] ?? 99) - (QUESTION_TYPE_ORDER[b.type] ?? 99))
    groups.push({ subjectId: sid, subject, questions: qs })
    seen.add(sid)
  }
  for (const q of dedupQuestions) {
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
  // 视口宽度判断：移动端答题卡改为底部抽屉并选中后自动收起，避免遮挡题目
  const isMobile = useMediaQuery('(max-width: 900px)')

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
  const [practiceMode, setPracticeMode] = useState<'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'>('MOCK_EXAM')
  const [practiceSubject, setPracticeSubject] = useState<string>('')
  // 多科目配置（setupPhase）
  const [setupSubjects, setSetupSubjects] = useState<Subject[]>([])
  const [setupSubjectMap, setSetupSubjectMap] = useState<Record<string, Subject>>({})
  const [setupSubjectCountMap, setSetupSubjectCountMap] = useState<Record<string, number>>({})
  const [setupMajorCategory, setSetupMajorCategory] = useState<string>('engineering')
  const [setupEnglishOn, setSetupEnglishOn] = useState(true)
  const [setupEnglishType, setSetupEnglishType] = useState<'english_1' | 'english_2'>('english_1')
  const [setupDegreeType, setSetupDegreeType] = useState<'academic' | 'professional'>('academic')  // 学硕 / 专硕
  const [setupMathOn, setSetupMathOn] = useState(true)
  const [setupMathType, setSetupMathType] = useState<'math_1' | 'math_2' | 'math_3'>('math_1')
  const [setupSpecializedSelected, setSetupSpecializedSelected] = useState<string>('')
  const [setupLoadingSubjects, setSetupLoadingSubjects] = useState(false)
  const [practiceCount, setPracticeCount] = useState(10)
  // 插页：已选入本次测试的科目列表（含状态：pending / done）
  const [setupSessionSubjects, setSetupSessionSubjects] = useState<{id: string; name: string; done: boolean}[]>([])

  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [savedAnswers, setSavedAnswers] = useState<Record<string, boolean>>({})

  const [subjectGroups, setSubjectGroups] = useState<SubjectGroup[]>([])
  const [subjectMap, setSubjectMap] = useState<Record<string, Subject>>({})
  const [subjectOrder, setSubjectOrder] = useState<string[]>([])
  const [currentGroupIdx, setCurrentGroupIdx] = useState(0)
  const [currentIdxInGroup, setCurrentIdxInGroup] = useState(0)

  const [groupTimeLeft, setGroupTimeLeft] = useState(GROUP_TIME_LIMIT)
  const [showSolution, setShowSolution] = useState(false)
  // 科后分析 / 复习计划（完成一科后展示，而非立即进入下一科）
  const [reviewGroupIdx, setReviewGroupIdx] = useState<number | null>(null)
  // 已提交（锁定）的科目分组索引：提交后不可重新进入作答
  const [submittedGroups, setSubmittedGroups] = useState<Set<number>>(new Set())
  // 逐科提交后的成绩分析结果（真实分数 + 逐题型正确率）
  const [subjectResult, setSubjectResult] = useState<any>(null)
  const [resultLoading, setResultLoading] = useState(false)
  // 答题卡显隐（右上角固定面板，可收起）
  const [showAnswerSheet, setShowAnswerSheet] = useState(true)

  const groupTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  // 当前题目卡片引用：跳转答题卡题号后滚动到该卡片，确保对应题目进入可视区域
  const questionCardRef = useRef<HTMLDivElement | null>(null)

  const clearAllTimers = () => {
    if (groupTimerRef.current)  { clearInterval(groupTimerRef.current);  groupTimerRef.current = null }
  }

  // 倒计时已按需求去除（不在 UI 展示、不自动交卷）；保留重置以便后续如需恢复
  const startGroupTimer = () => {
    setGroupTimeLeft(GROUP_TIME_LIMIT)
  }

  // 本科计时归零：最后科直接交卷；非最后科进入该科分析页
  const handleGroupTimeUp = () => {
    clearAllTimers()
    if (currentGroupIdx >= subjectGroups.length - 1) {
      void handleSubmit()
    } else {
      setReviewGroupIdx(currentGroupIdx)
    }
  }

  const initTestData = (detail: any, sessionObj: any, sMap: Record<string, Subject>) => {
    const sOrder: string[] =
      sessionObj?.subject_order || sessionObj?.subject_ids ||
      detail.session?.subject_order || detail.session?.subject_ids || []
    const qs = (detail.questions as any[]).map(mapQuestion).filter((q: Question, i: number, arr: Question[]) => arr.findIndex(x => x.id === q.id) === i)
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
    ;((detail.answers || []) as any[]).forEach((a: any) => {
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
    setGroupTimeLeft(GROUP_TIME_LIMIT)
    startGroupTimer()
  }

  // setupPhase 加载科目列表
  useEffect(() => {
    if (!setupPhase) return
    if (setupSubjects.length > 0) return
    setSetupLoadingSubjects(true)
    getSubjects()
      .then(subs => {
        const active = subs.filter((s: Subject) => s.is_active !== false)
        setSetupSubjects(active)
        const map: Record<string, Subject> = {}
        for (const s of active) map[s.id] = s
        setSetupSubjectMap(map)
        return active
      })
      .then((subs: Subject[]) =>
        Promise.all(
          (subs || []).map(async (s: Subject) => {
            try {
              const count = await getQuestionCount(s.id)
              return { id: s.id, count }
            } catch { return { id: s.id, count: 0 } }
          })
        )
      )
      .then(counts => {
        const m: Record<string, number> = {}
        for (const { id, count } of counts) m[id] = count
        setSetupSubjectCountMap(m)
      })
      .catch(() => {})
      .finally(() => setSetupLoadingSubjects(false))
  }, [setupPhase])

  // subjectMap 就绪时设置默认勾选
  useEffect(() => {
    if (Object.keys(setupSubjectMap).length === 0) return
    // 政治默认勾选（固定）
    const polId = Object.values(setupSubjectMap).find((s: Subject) => s.category === 'political')?.id
    if (polId) setSetupSpecializedSelected(prev => prev === '' ? polId : prev)
  }, [setupSubjectMap])

  useEffect(() => {
    const loadTest = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const navState = location.state as any
        if (navState?.questions?.length) {
          // subjects 可能是数组，也可能是后端返回的 Record<id, Subject> 对象映射，需兼容两种结构
          const rawSubs = navState.subjects
          const navSubs: any[] = Array.isArray(rawSubs)
            ? rawSubs
            : Object.values(rawSubs || {})
          const sMap: Record<string, Subject> = {}
          for (const s of navSubs) sMap[s.id] = s
          const sOrder: string[] = navState.subject_order || navState.subject_ids || []
          const qs = (navState.questions as any[]).map(mapQuestion).filter((q: Question, i: number, arr: Question[]) => arr.findIndex(x => x.id === q.id) === i)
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
          ;((navState.answers || []) as any[]).forEach((a: any) => {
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
          setGroupTimeLeft(GROUP_TIME_LIMIT)
          startGroupTimer()
          setSetupPhase(false)
          setLoading(false)
          return
        }

        const apiSession = await getCurrentSession()
        if (apiSession) {
          const detail = await getSessionDetail(apiSession.id)
          const sMap: Record<string, Subject> = {}
          for (const s of (Object.values(detail.subjects || {}) as any[])) sMap[s.id] = s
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
      // 标记所有未完成的科目为已完成（插页状态同步）
      setSetupSessionSubjects(prev => prev.map(s => ({ ...s, done: true })))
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
    }
  }

  // 进入下一科：退出分析页，重置本科计时
  const advanceToNextGroup = () => {
    // 标记当前科为已完成（插页状态同步）
    const curSubj = subjectGroups[currentGroupIdx]?.subject
    if (curSubj) {
      setSetupSessionSubjects(prev =>
        prev.map(s => s.id === curSubj.id ? { ...s, done: true } : s)
      )
    }
    setReviewGroupIdx(null)
    const nextIdx = currentGroupIdx + 1
    if (nextIdx < subjectGroups.length) {
      setCurrentGroupIdx(nextIdx)
      setCurrentIdxInGroup(0)
      setGroupTimeLeft(GROUP_TIME_LIMIT)
      startGroupTimer()
    } else {
      // 最后科答完，直接提交
      void handleSubmit()
    }
  }

  // 逐科提交：保存本科未保存答案 → 锁定本科 → 展示科后分析与复习计划
  const handleSubmitSubject = async () => {
    if (!session || submitting) return
    clearAllTimers()
    setSubmitting(true)
    setSubmitError(null)
    try {
      const grp = subjectGroups[currentGroupIdx]
      if (grp) {
        const pending: Promise<void>[] = []
        for (const q of grp.questions) {
          const val = answers[q.id]
          if (val != null && String(val).trim() !== '' && !savedAnswers[q.id]) {
            pending.push(saveAnswer(q.id, Array.isArray(val) ? val.join(',') : String(val)))
          }
        }
        await Promise.all(pending)
      }
      setSubmittedGroups(prev => new Set(prev).add(currentGroupIdx))
      setReviewGroupIdx(currentGroupIdx)
    } catch (e: any) {
      setSubmitError(e?.response?.data?.detail || e?.message || String(e))
    } finally {
      setSubmitting(false)
    }
  }

  const goToGroupQuestion = (groupIdx: number, questionIdx: number) => {
    const grp = subjectGroups[groupIdx]
    if (!grp) return
    // 切换到该科时，目标题号可能超出新科范围，做安全裁剪
    const qIdx = Math.max(0, Math.min(questionIdx, grp.questions.length - 1))
    setCurrentGroupIdx(groupIdx)
    setCurrentIdxInGroup(qIdx)
    // 移动端：选中题号后立即收起答题卡，避免固定面板遮挡题目导致「点了没反应」
    if (isMobile) setShowAnswerSheet(false)
    // 跳转后把当前题目卡片滚动到可视区域顶部（比 window.scrollTo 更可靠，避免「点了没反应」）
    requestAnimationFrame(() => {
      const el = questionCardRef.current
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      else window.scrollTo({ top: 0, behavior: 'auto' })
    })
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

  // 进入科后分析页时，拉取该科判分结果（真实分数 + 逐题型正确率）
  useEffect(() => {
    if (reviewGroupIdx === null) { setSubjectResult(null); return }
    const rg = subjectGroups[reviewGroupIdx]
    if (!rg || !session?.id) return
    let cancelled = false
    setResultLoading(true)
    getSubjectResult(session.id, rg.subjectId)
      .then(res => { if (!cancelled) setSubjectResult(res) })
      .catch(() => { if (!cancelled) setSubjectResult(null) })
      .finally(() => { if (!cancelled) setResultLoading(false) })
    return () => { cancelled = true }
  }, [reviewGroupIdx, subjectGroups, session])

  // ── 科后分析 + 复习学习计划（完成一科后展示，而非立即进入下一科）──
  if (reviewGroupIdx !== null && subjectGroups[reviewGroupIdx]) {
    const rg = subjectGroups[reviewGroupIdx]
    const rQuestions = rg.questions
    const rTotal = rQuestions.length
    const rAnswered = rQuestions.filter(q => answers[q.id] != null && String(answers[q.id]).trim() !== '').length
    const rBlank = rTotal - rAnswered
    const byType: Record<string, { total: number; answered: number }> = {}
    for (const q of rQuestions) {
      const t = getQuestionTypeLabel(q.type)
      if (!byType[t]) byType[t] = { total: 0, answered: 0 }
      byType[t].total++
      if (answers[q.id] != null && String(answers[q.id]).trim() !== '') byType[t].answered++
    }
    const weakTypes = Object.entries(byType).filter(([, v]) => v.answered < v.total).map(([t]) => t)
    // 难度分布（参考 EXAM-MASTER / 校园在线考试系统的统计分析）
    const byDiff: Record<string, number> = {}
    for (const q of rQuestions) {
      const d = q.difficulty || 'medium'
      byDiff[d] = (byDiff[d] || 0) + 1
    }
    // 待复习题（未作答）—— 形成「答题→错题→复习」闭环
    const rUnanswered = rQuestions
      .map((q, qi) => ({ q, qi }))
      .filter(({ q }) => answers[q.id] == null || String(answers[q.id]).trim() === '')
    const plan = getKaoyanPlan(rg.subject)
    const isLastReview = reviewGroupIdx >= subjectGroups.length - 1

    // 复习计划 / 成绩分析导出（CSV / JSON）
    const buildReviewExport = () => {
      const meta: [string, string][] = [
        ['科目', rg.subject.name],
        ['得分', subjectResult && subjectResult.score != null ? String(subjectResult.score) : '—'],
        ['总题数', String(subjectResult ? subjectResult.total : rTotal)],
        ['已答', String(subjectResult ? subjectResult.answered : rAnswered)],
        ['正确', String(subjectResult ? subjectResult.correct : '—')],
        ['错误', String(subjectResult ? subjectResult.wrong : '—')],
        ['未答', String(subjectResult ? subjectResult.blank : rBlank)],
      ]
      const typeRows: string[][] = (subjectResult ? subjectResult.by_type : []).map(function (t: any) {
        return [getQuestionTypeLabel(t.type), String(t.total), String(t.correct), String(t.accuracy) + '%']
      })
      const planRows: [string, string][] = [
        ['阶段一 · 基础梳理（约 40%）', '通读 ' + rg.subject.name + ' 全部题型（' + plan.types.map(function (x) { return x.name + x.count }).join('、') + '），建立知识框架' + (weakTypes.length ? '，重点补齐 ' + weakTypes.join('、') + ' 的基础概念' : '') + '。'],
        ['阶段二 · 专项强化（约 35%）', '针对' + (weakTypes.length ? ' ' + weakTypes.join('、') + ' ' : '各题型') + '集中刷题，错题归入错题本，总结高频陷阱与解题模板。'],
        ['阶段三 · 冲刺模考（约 25%）', '按考研单科 3 小时节奏做全真模考，训练时间分配；本平台「模拟考试」模式可直接复用已选科目组合。'],
      ]
      return { meta: meta, typeRows: typeRows, planRows: planRows, weakTypes: weakTypes }
    }
    const downloadFile = (filename: string, content: string, mime: string) => {
      const blob = new Blob([content], { type: mime })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }
    const exportReviewCSV = () => {
      const exp = buildReviewExport()
      const lines: string[] = []
      lines.push('复习计划与成绩分析')
      lines.push('')
      lines.push('基本信息')
      exp.meta.forEach(function (kv) { lines.push(kv[0] + ',' + kv[1]) })
      lines.push('')
      lines.push('逐题型正确率')
      lines.push('题型,题数,正确,正确率')
      exp.typeRows.forEach(function (r) { lines.push(r.join(',')) })
      lines.push('')
      lines.push('薄弱题型,' + (exp.weakTypes.join('、') || '无'))
      lines.push('')
      lines.push('复习计划')
      lines.push('阶段,内容')
      exp.planRows.forEach(function (r) { lines.push(r[0] + ',' + '"' + String(r[1]).split('"').join('""') + '"') })
      const csv = String.fromCharCode(0xFEFF) + lines.join(String.fromCharCode(10))
      downloadFile('复习计划_' + rg.subject.name + '.csv', csv, 'text/csv;charset=utf-8')
    }
    const exportReviewJSON = () => {
      const exp = buildReviewExport()
      const obj = {
        subject: rg.subject.name,
        score: subjectResult ? subjectResult.score : null,
        summary: Object.fromEntries(exp.meta),
        by_type: exp.typeRows.map(function (r) { return { type: r[0], total: Number(r[1]), correct: Number(r[2]), accuracy: r[3] } }),
        weak_types: exp.weakTypes,
        plan: exp.planRows.map(function (r) { return { phase: r[0], content: r[1] } }),
      }
      downloadFile('复习计划_' + rg.subject.name + '.json', JSON.stringify(obj, null, 2), 'application/json')
    }

    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5', py: 4 }}>
        <Container maxWidth="md">
          <Paper sx={{ p: 4 }}>
            <Typography variant="h4" fontWeight="bold" color="primary.main" sx={{ mb: 1 }}>
              ✅ {rg.subject.name} · 本科已完成
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              作答 {rAnswered}/{rTotal} 题（未答 {rBlank} 题）。系统已根据你的作答情况生成分析与复习计划。
            </Typography>

            {/* 真实成绩（来自后端按科判分） */}
            <Paper
              elevation={0}
              sx={{ p: 2, mb: 3, borderRadius: 2, background: 'linear-gradient(135deg,#e3f2fd 0%,#f3e5f5 100%)' }}
            >
              {resultLoading ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CircularProgress size={20} />
                  <Typography variant="body2">正在统计成绩…</Typography>
                </Box>
              ) : subjectResult ? (
                <Grid container spacing={2} alignItems="center">
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">本次得分</Typography>
                    <Typography variant="h3" fontWeight="bold" color="primary.main">
                      {subjectResult.score}<Box component="span" sx={{ fontSize: '1rem' }}> / 100</Box>
                    </Typography>
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <Typography variant="caption" color="text.secondary">正确</Typography>
                    <Typography variant="h6">{subjectResult.correct}</Typography>
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <Typography variant="caption" color="text.secondary">错误</Typography>
                    <Typography variant="h6" color="error.main">{subjectResult.wrong}</Typography>
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <Typography variant="caption" color="text.secondary">未答</Typography>
                    <Typography variant="h6" color="warning.main">{subjectResult.blank}</Typography>
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <Typography variant="caption" color="text.secondary">总题数</Typography>
                    <Typography variant="h6">{subjectResult.total}</Typography>
                  </Grid>
                </Grid>
              ) : (
                <Alert severity="info">暂无可统计的判分数据。</Alert>
              )}
            </Paper>

            {/* 逐题型正确率 */}
            {subjectResult && subjectResult.by_type && subjectResult.by_type.length > 0 && (
              <>
                <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>🎯 逐题型正确率</Typography>
                <Grid container spacing={1.5} sx={{ mb: 3 }}>
                  {subjectResult.by_type.map((t: any) => (
                    <Grid item xs={6} sm={4} key={t.type}>
                      <Paper variant="outlined" sx={{ p: 1.5 }}>
                        <Typography variant="body2" color="text.secondary">{getQuestionTypeLabel(t.type)}</Typography>
                        <Typography variant="h6" fontWeight="bold" color={t.accuracy >= 60 ? 'success.main' : 'error.main'}>
                          {t.accuracy}%
                        </Typography>
                        <Typography variant="caption" color="text.secondary">正确 {t.correct}/{t.total}</Typography>
                      </Paper>
                    </Grid>
                  ))}
                </Grid>
              </>
            )}


            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>📊 题型作答分布</Typography>
            <Grid container spacing={1.5} sx={{ mb: 3 }}>
              {Object.entries(byType).map(([t, v]) => (
                <Grid item xs={6} sm={4} key={t}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary">{t}</Typography>
                    <Typography variant="h6" fontWeight="bold">{v.answered}/{v.total}</Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>

            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>📈 难度分布</Typography>
            <Grid container spacing={1.5} sx={{ mb: 3 }}>
              {Object.entries(byDiff).map(([d, n]) => (
                <Grid item xs={6} sm={3} key={d}>
                  <Paper
                    variant="outlined"
                    sx={{ p: 1.5, textAlign: 'center', borderLeft: '4px solid', borderLeftColor: `${DIFFICULTY_COLORS[d] || 'divider'}.main` }}
                  >
                    <Typography variant="body2" color="text.secondary">{getDifficultyLabel(d)}</Typography>
                    <Typography variant="h6" fontWeight="bold">{n} 题</Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>

            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>🎯 复习建议</Typography>
            <Alert severity={weakTypes.length ? 'warning' : 'success'} sx={{ mb: 3 }}>
              {weakTypes.length
                ? `以下题型存在未作答/薄弱项，建议优先复习：${weakTypes.join('、')}。`
                : '本科题型均已作答，建议结合错题复盘巩固知识点。'}
            </Alert>

            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>📅 复习学习计划（参考考研节奏）</Typography>
            <Stack spacing={1.5} sx={{ mb: 3 }}>
              <Paper variant="outlined" sx={{ p: 2, borderLeft: '4px solid', borderLeftColor: 'info.main' }}>
                <Typography fontWeight="bold">阶段一 · 基础梳理（约 40%）</Typography>
                <Typography variant="body2" color="text.secondary">
                  通读 {rg.subject.name} 全部题型（{plan.types.map(x => `${x.name}${x.count}`).join('、')}），建立知识框架{weakTypes.length ? `，重点补齐 ${weakTypes.join('、')} 的基础概念` : ''}。
                </Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2, borderLeft: '4px solid', borderLeftColor: 'warning.main' }}>
                <Typography fontWeight="bold">阶段二 · 专项强化（约 35%）</Typography>
                <Typography variant="body2" color="text.secondary">
                  针对{weakTypes.length ? ` ${weakTypes.join('、')} ` : '各题型'}集中刷题，错题归入错题本，总结高频陷阱与解题模板。
                </Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2, borderLeft: '4px solid', borderLeftColor: 'error.main' }}>
                <Typography fontWeight="bold">阶段三 · 冲刺模考（约 25%）</Typography>
                <Typography variant="body2" color="text.secondary">
                  按考研单科 3 小时节奏做全真模考，训练时间分配；本平台「模拟考试」模式可直接复用已选科目组合。
                </Typography>
              </Paper>
            </Stack>

            {/* 待复习题（未答）—— 直接跳转回该题作答，形成错题闭环 */}
            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>
              📝 待复习题（{rUnanswered.length} 道未答）
            </Typography>
            {rUnanswered.length === 0 ? (
              <Alert severity="success" sx={{ mb: 3 }}>本科已全部作答，无待复习题。</Alert>
            ) : (
              <Stack spacing={1} sx={{ mb: 3 }}>
                {rUnanswered.map(({ q, qi }) => (
                  <Paper key={q.id} variant="outlined" sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Chip label={`第 ${qi + 1} 题`} size="small" color="warning" variant="outlined" />
                    <Chip label={getQuestionTypeLabel(q.type)} size="small" variant="outlined" />
                    <Typography
                      variant="body2"
                      sx={{ flex: 1, color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {(q.stem || '').replace(/<[^>]+>/g, '').slice(0, 60)}
                    </Typography>
                    <Chip size="small" label="已锁定" color="default" variant="outlined" />
                  </Paper>
                ))}
              </Stack>
            )}

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button variant="outlined" size="small" startIcon={<DownloadIcon />} onClick={exportReviewCSV}>导出 CSV</Button>
                <Button variant="outlined" size="small" startIcon={<DownloadIcon />} onClick={exportReviewJSON}>导出 JSON</Button>
              </Box>
              <Button
                variant="contained"
                size="large"
                endIcon={!isLastReview ? <ArrowForwardIcon /> : undefined}
                onClick={() => isLastReview ? handleSubmit() : advanceToNextGroup()}
              >
                {isLastReview ? '提交测试' : '继续下一科 →'}
              </Button>
            </Box>
          </Paper>
        </Container>
      </Box>
    )
  }

  if (setupPhase) {
    // 多科目配置
    const MODE_OPTIONS = [
      { value: 'PRACTICE',     label: '专项练习', desc: '针对薄弱知识点强化训练' },
      { value: 'CHAPTER_TEST', label: '章节测试', desc: '按章节检验学习效果' },
      { value: 'MOCK_EXAM',    label: '模拟考试', desc: '全真模拟，感受考试节奏' },
    ]
    const COUNT_OPTIONS = [5, 10, 15, 20, 30]
    const COUNT_SUBJECTS = [3, 5, 10]

    // 公共课（固定显示）
    const polSubject = Object.values(setupSubjectMap).find((s: Subject) => s.category === 'political')
    const engSubject = Object.values(setupSubjectMap).find((s: Subject) => s.category === 'english')
    const mathSubject = Object.values(setupSubjectMap).find((s: Subject) => s.category === 'math')

    // 专业课（按专业类型联动）
    const SPEC_CODES: Record<string, string[]> = {
      engineering: ['computer_408'],
      business:    ['396', '199', '431'],
      liberal:    ['law_base'],
      other:      ['396', '199'],
    }
    const specSubjects = (SPEC_CODES[setupMajorCategory] || [])
      .map(code => Object.values(setupSubjectMap).find((s: Subject) => s.code === code))
      .filter(Boolean) as Subject[]
    const specSubjectsWithCount = specSubjects.filter((s: Subject) => (setupSubjectCountMap[s.id] || 0) > 0)

    const toggleSpec = (id: string) => {
      setSetupSpecializedSelected(prev => prev === id ? '' : id)
    }

    const buildActiveIds = (): string[] => {
      const ids: string[] = []
      if (polSubject) ids.push(polSubject.id)
      if (engSubject && setupEnglishOn) ids.push(engSubject.id)
      if (mathSubject && setupMathOn) ids.push(mathSubject.id)
      // 专业课单选
      if (setupSpecializedSelected) ids.push(setupSpecializedSelected)
      return [...new Set(ids)]
    }

    const totalCount = buildActiveIds().reduce((sum, id) => sum + (setupSubjectCountMap[id] || 0), 0)

    const handleStart = async () => {
      setSetupLoading(true)
      setSetupError(null)
      try {
        const activeIds = buildActiveIds()
        if (activeIds.length === 0) { setSetupError('请至少选择一个科目'); setSetupLoading(false); return }
        // 按科题量参考考研题型结构（受题库可用量约束）
        const perCounts: Record<string, number> = {}
        for (const id of activeIds) {
          const sub = setupSubjectMap[id]
          if (sub) perCounts[id] = planCountForSubject(sub, setupSubjectCountMap[id] || 0)
        }
        const started = await startTest({
          mode: practiceMode,
          subject_ids: activeIds,
          per_subject_question_counts: perCounts,
          shuffle: true,
        })
        const detail = await getSessionDetail(started.id)
        const sMap: Record<string, Subject> = {}
        for (const s of (Object.values(detail.subjects || {}) as any[])) sMap[s.id] = s
        initTestData(detail, started, sMap)
        setSetupPhase(false)
      } catch (e: any) {
        setSetupError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setSetupLoading(false)
      }
    }

    // 插页：单科开始测试（仅测一科）
    const handleStartSingle = async (subjectId: string) => {
      setSetupLoading(true)
      setSetupError(null)
      try {
        const perCounts: Record<string, number> = {}
        const sub = setupSubjectMap[subjectId]
        if (sub) perCounts[subjectId] = planCountForSubject(sub, setupSubjectCountMap[subjectId] || 0)
        const started = await startTest({
          mode: practiceMode,
          subject_ids: [subjectId],
          per_subject_question_counts: perCounts,
          shuffle: true,
        })
        const detail = await getSessionDetail(started.id)
        const sMap: Record<string, Subject> = {}
        for (const s of (Object.values(detail.subjects || {}) as any[])) sMap[s.id] = s
        // 清空插页状态，进入答题流程
        setSetupSessionSubjects([])
        initTestData(detail, started, sMap)
        setSetupPhase(false)
      } catch (e: any) {
        setSetupError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setSetupLoading(false)
      }
    }

    const MAJOR_CATS = [
      { value: 'engineering', label: '理工类' },
      { value: 'business',    label: '经管类' },
      { value: 'liberal',     label: '文科类' },
      { value: 'other',      label: '其他专业' },
    ]

    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5', py: 4 }}>
        <Container maxWidth="md">
          <Typography variant="h4" gutterBottom>配置测试</Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            选择专业类型和科目，开始你的测试
          </Typography>
          {setupError && <Alert severity="error" sx={{ mb: 2 }}>{setupError}</Alert>}
          <Paper sx={{ p: 3, mb: 3 }}>
            {/* 学硕 / 专硕 切换 —— 驱动英语（一）/（二）联动 */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>报考类型</Typography>
              <ToggleButtonGroup
                size="small"
                exclusive
                value={setupDegreeType}
                onChange={(_e, val) => {
                  if (!val) return
                  setSetupDegreeType(val as 'academic' | 'professional')
                  // 学位切换 → 英语联动（学硕→英一 / 专硕→英二），可手动覆盖
                  if (setupEnglishOn) setSetupEnglishType(val === 'academic' ? 'english_1' : 'english_2')
                }}
                aria-label="报考类型（学硕/专硕）"
              >
                <ToggleButton value="academic">学硕（学术学位）</ToggleButton>
                <ToggleButton value="professional">专硕（专业学位）</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            <Divider sx={{ mb: 2 }} />

            {/* 公共课 */}
            <Typography fontWeight="bold" sx={{ mb: 1.5 }}>公共课（已默认勾选）</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2.5 }}>
              {/* 政治：固定，不可取消 */}
              <Paper sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', bgcolor: '#f0f0f0', border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Checkbox checked={true} disabled size="small" />
                  <Typography>{polSubject?.name || '考研政治'}</Typography>
                  <Chip label={`${setupSubjectCountMap[polSubject?.id || ''] || 0} 题`} size="small" />
                </Box>
                <Typography variant="caption" color="text.secondary">必考</Typography>
              </Paper>

              {/* 英语 */}
              <Paper sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: setupEnglishOn ? '1px solid' : '1px solid', borderColor: setupEnglishOn ? 'primary.main' : 'divider', bgcolor: setupEnglishOn ? '#e3f2fd' : 'transparent' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Checkbox
                    checked={setupEnglishOn}
                    onChange={e => { setSetupEnglishOn(e.target.checked); if (e.target.checked && !engSubject) {} }}
                    size="small"
                  />
                  <Typography sx={{ color: setupEnglishOn ? 'text.primary' : 'text.disabled' }}>{engSubject?.name || '考研英语'}</Typography>
                  <Chip label={`${setupSubjectCountMap[engSubject?.id || ''] || 0} 题`} size="small" />
                </Box>
                {setupEnglishOn && (
                  <FormControl size="small" sx={{ minWidth: 100 }}>
                    <Select
                      value={setupEnglishType}
                      onChange={e => setSetupEnglishType(e.target.value as 'english_1' | 'english_2')}
                    >
                      <MenuItem value="english_1">英语（一）</MenuItem>
                      <MenuItem value="english_2">英语（二）</MenuItem>
                    </Select>
                    <FormHelperText sx={{ mt: 0, fontSize: '0.7rem', ml: 0 }}>学硕多考英语（一），专硕多考英语（二），以招生单位为准</FormHelperText>
                  </FormControl>
                )}
              </Paper>

              {/* 数学 */}
              <Paper sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid', borderColor: setupMathOn ? 'primary.main' : 'divider', bgcolor: setupMathOn ? '#e3f2fd' : 'transparent' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Checkbox
                    checked={setupMathOn}
                    onChange={e => { setSetupMathOn(e.target.checked) }}
                    size="small"
                  />
                  <Typography sx={{ color: setupMathOn ? 'text.primary' : 'text.disabled' }}>
                    {mathSubject?.name || '考研数学'}
                    {setupMajorCategory === 'liberal' && <Typography component="span" variant="caption" color="text.secondary">（文科类不考）</Typography>}
                    {setupMajorCategory === 'other' && <Typography component="span" variant="caption" color="text.secondary">（该类专业不考）</Typography>}
                  </Typography>
                  <Chip label={`${setupSubjectCountMap[mathSubject?.id || ''] || 0} 题`} size="small" />
                </Box>
                {setupMathOn && (
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <Select
                      value={setupMathType}
                      onChange={e => setSetupMathType(e.target.value as 'math_1' | 'math_2' | 'math_3')}
                    >
                      <MenuItem value="math_1" disabled={setupMajorCategory !== 'engineering'}>
                        数学（一）{setupMajorCategory !== 'engineering' ? '(本专业不考)' : ''}
                      </MenuItem>
                      <MenuItem value="math_2" disabled={setupMajorCategory !== 'engineering'}>
                        数学（二）{setupMajorCategory !== 'engineering' ? '(本专业不考)' : ''}
                      </MenuItem>
                      <MenuItem value="math_3" disabled={setupMajorCategory === 'engineering'}>
                        数学（三）{setupMajorCategory === 'engineering' ? '(本专业不考)' : ''}
                      </MenuItem>
                    </Select>
                  </FormControl>
                )}
              </Paper>
            </Box>

            {/* 专业课（专业类型下拉 + 专业课下拉列表） */}
            <Typography fontWeight="bold" sx={{ mb: 1.5 }}>专业课</Typography>

            {/* 专业类型：原“请选择你的专业类型”移入此处，改为下拉列表 */}
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>专业类型</InputLabel>
              <Select
                value={setupMajorCategory}
                label="专业类型"
                onChange={e => {
                  const v = e.target.value
                  setSetupMajorCategory(v)
                  setSetupSpecializedSelected('')
                  setSetupMathOn(v !== 'liberal' && v !== 'other')
                  setSetupMathType(v === 'business' ? 'math_3' : 'math_1')
                  setSetupEnglishOn(true)
                  setSetupEnglishType(setupDegreeType === 'academic' ? 'english_1' : 'english_2')
                }}
              >
                {MAJOR_CATS.map(cat => <MenuItem key={cat.value} value={cat.value}>{cat.label}</MenuItem>)}
              </Select>
            </FormControl>

            {/* 专业课：下拉列表选择要测试的专业（可多选） */}
            {specSubjectsWithCount.length > 0 ? (
              <FormControl fullWidth sx={{ mb: 3 }}>
                <InputLabel>选择专业课（可多选）</InputLabel>
                <Select
                  value={setupSpecializedSelected}
                  label="选择专业课"
                  onChange={e => setSetupSpecializedSelected(e.target.value as string)}
                >
                  {specSubjectsWithCount.map((s: Subject) => (
                    <MenuItem key={s.id} value={s.id}>
                      <Checkbox checked={setupSpecializedSelected.includes(s.id)} size="small" />
                      <ListItemText primary={s.name} secondary={`${setupSubjectCountMap[s.id] || 0} 题可用`} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : (
              <Alert severity="info" sx={{ mb: 3 }}>当前专业类型暂无可选专业课（不影响公共课测试）</Alert>
            )}

            <Divider sx={{ mb: 2 }} />

            {/* 模式与题量 */}
            <FormControl component="fieldset" sx={{ mb: 2 }}>
              <FormLabel component="legend" sx={{ fontWeight: 'bold', mb: 1 }}>练习模式</FormLabel>
              <RadioGroup value={practiceMode} onChange={e => setPracticeMode(e.target.value as any)}>
                {MODE_OPTIONS.map(opt => (
                  <Paper key={opt.value} sx={{ p: 1.5, mb: 1, border: '1px solid', borderColor: practiceMode === opt.value ? 'primary.main' : 'divider' }}>
                    <FormControlLabel value={opt.value} control={<Radio />} label={<Box><Typography fontWeight="bold">{opt.label}</Typography><Typography variant="caption" color="text.secondary">{opt.desc}</Typography></Box>} />
                  </Paper>
                ))}
              </RadioGroup>
            </FormControl>

            <Typography fontWeight="bold" sx={{ mb: 1 }}>每科题量（参考考研题型结构）</Typography>
            <Alert severity="info" sx={{ mb: 2 }}>
              各科目将按下列考研真实题型与题量抽取（受题库可用量约束，不足时以实际可用题量为准）。
            </Alert>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 3 }}>
              {buildActiveIds().map(id => {
                const sub = setupSubjectMap[id]
                if (!sub) return null
                const plan = getKaoyanPlan(sub)
                const avail = setupSubjectCountMap[id] || 0
                const cnt = planCountForSubject(sub, avail)
                return (
                  <Paper key={id} variant="outlined" sx={{ p: 1.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography fontWeight="bold">{sub.name}</Typography>
                      <Chip
                        label={`约 ${cnt} 题${avail < cnt ? `（可用${avail}）` : ''}`}
                        size="small"
                        color={avail >= cnt ? 'success' : 'warning'}
                        variant="outlined"
                      />
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                      {plan.types.map(t => `${t.name} ${t.count}`).join(' · ')}
                    </Typography>
                  </Paper>
                )
              })}
            </Box>

            {/* 摘要 + 插页：每科独立开始按钮 */}
            {totalCount > 0 && setupSessionSubjects.length === 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                已选 {buildActiveIds().length} 个科目，共约 <strong>{totalCount}</strong> 题
              </Alert>
            )}

            {/* ── 插页：按科独立开始（setupSessionSubjects 非空时渲染）────────── */}
            {setupSessionSubjects.length > 0 ? (
              <Box>
                <Alert severity="success" sx={{ mb: 2 }}>
                  已选择 <strong>{setupSessionSubjects.length}</strong> 个科目，依次点击各科「开始测试」进行测试
                </Alert>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 3 }}>
                  {setupSessionSubjects.map((subj, i) => (
                    <Paper
                      key={subj.id}
                      variant="outlined"
                      sx={{
                        p: 2,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderColor: subj.done ? 'success.main' : 'divider',
                        bgcolor: subj.done ? 'rgba(46,125,50,0.04)' : 'transparent',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Typography
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            bgcolor: subj.done ? 'success.main' : 'primary.main',
                            color: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.8rem',
                            fontWeight: 'bold',
                            flexShrink: 0,
                          }}
                        >
                          {subj.done ? '✓' : i + 1}
                        </Typography>
                        <Box>
                          <Typography fontWeight="bold" color={subj.done ? 'text.disabled' : 'text.primary'}>
                            {subj.name}
                          </Typography>
                          {subj.done && (
                            <Typography variant="caption" color="success.main">测试完毕</Typography>
                          )}
                        </Box>
                      </Box>
                      {subj.done ? (
                        <Chip label="测试完毕" color="success" size="small" />
                      ) : (
                        <Button
                          variant="contained"
                          size="small"
                          onClick={() => handleStartSingle(subj.id)}
                          disabled={setupLoading}
                          startIcon={setupLoading ? <CircularProgress size={14} /> : null}
                        >
                          {setupLoading ? '启动中…' : '开始测试'}
                        </Button>
                      )}
                    </Paper>
                  ))}
                </Box>
                {/* 全部完成 → 查看总结果 */}
                {setupSessionSubjects.length > 0 && setupSessionSubjects.every(s => s.done) && (
                  <Alert severity="success" sx={{ mt: 1 }}>
                    <Typography variant="body2" fontWeight="bold" sx={{ mb: 0.5 }}>
                      全部科目测试完毕！
                    </Typography>
                    <Button
                      variant="contained"
                      color="success"
                      size="large"
                      fullWidth
                      onClick={() => navigate(`/test-result/${session?.id}`, { state: { sessionId: session?.id } })}
                      sx={{ mt: 1 }}
                    >
                      查看复习学习计划和分析
                    </Button>
                  </Alert>
                )}
              </Box>
            ) : (
              /* 未进入插页 → 显示摘要并点击后进入插页 */
              totalCount > 0 && (
                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  onClick={() => {
                    const subs = buildActiveIds().map(id => {
                      const s = setupSubjectMap[id]
                      return s ? { id: s.id, name: s.name, done: false } : null
                    }).filter(Boolean) as {id: string; name: string; done: boolean}[]
                    setSetupSessionSubjects(subs)
                  }}
                  disabled={setupLoading || buildActiveIds().length === 0}
                >
                  下一步：选择测试顺序
                </Button>
              )
            )}
          </Paper>
          <Button variant="text" onClick={() => navigate('/')} sx={{ mt: 1 }}>← 返回首页</Button>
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
        </Toolbar>
        {/* 全局进度 */}
        <LinearProgress
          variant="determinate"
          value={totalProgress}
          sx={{ height: 4 }}
        />
      </AppBar>

      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, px: { xs: 1, md: 2 } }}>
        <Container maxWidth="md" sx={{ flex: 1, minWidth: 0, py: 3 }}>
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

        {/* ── 题目内容（含超星式答题栏）─────────────────── */}
        <Paper ref={questionCardRef} sx={{ p: 3, mb: 3 }}>
          <RichText
            content={currentQuestion.stem}
            className="rich-text-stem"
          />

          {/* ── 填空题答题栏：超星式下划线输入 ── */}
          {isFillBlank && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block', fontSize: '0.75rem' }}>
                请在此作答（点击填写）
              </Typography>
              <RichTextEditor
                value={currentAnswer ?? ''}
                onChange={val => handleSelectAnswer(currentQuestion.id, val)}
                placeholder="请在此填写答案（点击填写）"
                minHeight={48}
                variant="underline"
              />
            </Box>
          )}

          {/* ── 简答/论述题答题栏：超星式可伸缩 textarea ── */}
          {isEssay && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block', fontSize: '0.75rem' }}>
                请在下方输入答案（支持 Markdown + LaTeX 公式）
              </Typography>
              <RichTextEditor
                value={currentAnswer ?? ''}
                onChange={val => handleSelectAnswer(currentQuestion.id, val)}
                placeholder="请在此填写答案（点击填写）"
                minHeight={160}
                variant="outlined"
              />
              <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: 'block', textAlign: 'right' }}>
                {currentAnswer ? `已输入 ${currentAnswer.length} 字` : '编辑器中输入内容'}
              </Typography>
            </Box>
          )}
        </Paper>

        {/* ── 选项区（单选 / 多选 / 判断）───────────────── */}
        {isMulti && (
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
                      label={<RichText content={`${opt.key}. ${opt.text}`} />}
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
        )}

        {isJudge && (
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
        )}

        {/* default 单选题 */}
        {!isMulti && !isJudge && !isFillBlank && !isEssay && (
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
                    label={<RichText content={`${opt.key}. ${opt.text}`} />}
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
          {/* 我的解答按钮 */}
          <Button
            variant="outlined"
            color="secondary"
            startIcon={<EditIcon />}
            onClick={() => setShowSolution(true)}
            size="small"
          >
            我的解答
          </Button>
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
                {isLastGroup ? (
                  /* 最后一科 → 交卷 */
                  <Button
                    variant="contained"
                    color="warning"
                    startIcon={<SendIcon />}
                    onClick={() => setShowConfirm(true)}
                  >
                    提交测试
                  </Button>
                ) : (
                  /* 非最后科 → 提交本科并展示成绩分析 / 复习计划，提交后不可重新进入 */
                  <Button
                    variant={isGroupAnswered ? 'contained' : 'outlined'}
                    color="secondary"
                    startIcon={<SendIcon />}
                    endIcon={<ArrowForwardIcon />}
                    onClick={() => void handleSubmitSubject()}
                    disabled={submitting}
                  >
                    提交测试
                  </Button>
                )}
              </>
            )}
          </Box>
        </Box>

      </Container>

      {/* ── 答题卡（桌面端为右侧栏 sticky；移动端改为底部抽屉，避免遮挡题目）── */}
      {showAnswerSheet && (
        <Paper
          elevation={3}
          sx={{
            position: { xs: 'fixed', md: 'sticky' },
            // 移动端：底部抽屉，仅占底部 60%，顶部题目可见；选中题号后自动收起
            top: { xs: 'auto', md: 72 },
            bottom: { xs: 0, md: 'auto' },
            left: { xs: 0, md: 'auto' },
            right: { xs: 0, md: 16 },
            width: { xs: '100%', md: 300 },
            flexShrink: 0,
            alignSelf: { xs: 'auto', md: 'flex-start' },
            maxHeight: { xs: '60vh', md: 'calc(100vh - 96px)' },
            overflowY: 'auto',
            zIndex: 1200,
            p: 2,
            borderTopLeftRadius: { xs: 12, md: 0 },
            borderTopRightRadius: { xs: 12, md: 0 },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="subtitle2" sx={{ color: 'text.secondary' }}>📋 答题卡</Typography>
            <Button size="small" sx={{ minWidth: 0, p: 0.5 }} onClick={() => setShowAnswerSheet(false)}>收起</Button>
          </Box>
          {currentGroup && (
            <Box sx={{ mb: 2 }}>
              <Divider sx={{ mb: 1 }}>
                <Chip
                  label={`${currentGroupIdx + 1}. ${currentGroup.subject.name}（本科）`}
                  size="small"
                  color="primary"
                  variant="outlined"
                />
              </Divider>
              {(() => {
                if (!currentGroup) return null
                const byType = new Map<string, Question[]>()
                currentGroup.questions.forEach(q => {
                  if (!byType.has(q.type)) byType.set(q.type, [])
                  byType.get(q.type)!.push(q)
                })
                const types = [...byType.keys()].sort(
                  (a, b) => (QUESTION_TYPE_ORDER[a] ?? 99) - (QUESTION_TYPE_ORDER[b] ?? 99),
                )
                return types.map(type => {
                  const qs = byType.get(type)!
                  // 构建 type 内 index → 全局 index 映射（题型内顺序保持）
                  const typeIndices = qs.map(q => currentGroup.questions.indexOf(q))
                  return (
                    <Box key={type} sx={{ mb: 0.75 }}>
                      <Typography variant="caption" color="primary" sx={{ fontWeight: 'bold' }}>
                        {getQuestionTypeLabel(type)}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.25 }}>
                        {qs.map((q, localIdx) => {
                          const globalIdx = typeIndices[localIdx]
                          const answered = answers[q.id] != null && String(answers[q.id]).trim() !== ''
                          const isCurrent = globalIdx === currentIdxInGroup
                          const qType = getQuestionTypeLabel(q.type)
                          return (
                            <Tooltip key={q.id} title={`第 ${localIdx + 1} 题 · ${qType}`} arrow>
                              <Chip
                                label={localIdx + 1}
                                size="small"
                                onClick={() => goToGroupQuestion(currentGroupIdx, globalIdx)}
                                sx={{
                                  cursor: 'pointer',
                                  bgcolor: isCurrent ? 'primary.main' : answered ? 'success.light' : 'grey.200',
                                  color: isCurrent || answered ? 'white' : 'text.primary',
                                  '&:hover': { bgcolor: isCurrent ? 'primary.dark' : 'success.main', color: 'white' },
                                }}
                              />
                            </Tooltip>
                          )
                        })}
                      </Box>
                    </Box>
                  )
                })
              })()}
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                {(() => {
                  const order = [...new Set(currentGroup.questions.map(q => q.type))]
                    .sort((a, b) => (QUESTION_TYPE_ORDER[a] ?? 99) - (QUESTION_TYPE_ORDER[b] ?? 99))
                  return `题型：${order.map(t => `${getQuestionTypeLabel(t)}${currentGroup.questions.filter(q => q.type === t).length}`).join(' · ')}`
                })()}
              </Typography>
            </Box>
          )}
        </Paper>
      )}
      </Box>

      {!showAnswerSheet && (
        <Button
          variant="contained"
          size="small"
          onClick={() => setShowAnswerSheet(true)}
          sx={{ position: 'fixed', top: 72, right: 16, zIndex: 1200 }}
        >
          📋 答题卡
        </Button>
      )}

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

      {/* ── 我的解答对话框 ─────────────────────────── */}
      <SolutionDialog
        open={showSolution}
        questionId={currentQuestion.id}
        questionStem={currentQuestion.stem}
        onClose={() => setShowSolution(false)}
      />
    </Box>
  )
}

