import api from '../services/api'

export type TestMode = 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'
// Backend stores lowercase statuses (in_progress/completed/abandoned)
export type TestStatus = 'in_progress' | 'completed' | 'abandoned'

export interface TestSession {
  id: string
  mode: TestMode
  subject_id: string | null
  question_count: number
  total_questions: number
  score: number | null
  correct_count: number | null
  wrong_count: number | null
  blank_count: number | null
  status: TestStatus
  started_at: string
  submitted_at: string | null
  time_limit: number | null
  duration: number | null
}

export interface TestAnswer {
  id: string
  question_id: string
  user_answer: string | null
  is_correct: boolean
  is_blank: boolean
  score: number | null
  time_spent: number | null
  created_at: string
}

export interface TestResult {
  session: TestSession
  answers: TestAnswer[]
  questions: any[]
  weak_points: WeakPoint[]
  type_breakdown: TypeBreakdown[]
  knowledge_points: Record<string, string>
}

export interface WeakPoint {
  knowledge_point_id: string
  kp_name?: string
  wrong_count: number
}

export interface TypeBreakdown {
  type: string
  total: number
  correct: number
  accuracy: number
}

// 开始测试
export async function startTest(params: {
  mode: TestMode
  subject_id?: string
  subject_ids?: string[]        // 多科目模式
  subject_order?: string[]
  question_count?: number
  per_subject_question_counts?: Record<string, number>  // 按科目指定题量（参考考研题型结构）
  difficulty?: string
  time_limit?: number
  shuffle?: boolean
  seed?: string
}): Promise<TestSession> {
  const response = await api.post('/tests/sessions/start', params)
  return response.data
}

// 获取当前测试会话
export async function getCurrentSession(): Promise<TestSession | null> {
  try {
    const response = await api.get('/tests/sessions/current')
    return response.data
  } catch (error: any) {
    if (error.response?.status === 404) {
      return null
    }
    throw error
  }
}

// 获取测试历史
export async function getTestHistory(params?: {
  page?: number
  page_size?: number
}): Promise<{ data: TestSession[]; total: number }> {
  const response = await api.get('/tests/sessions/history', { params })
  return response.data || { data: [], total: 0 }
}

// 提交单题答案（多选请传逗号拼接字符串，如 "A,C,D"）
export async function submitAnswer(
  sessionId: string,
  questionId: string,
  answer: string
): Promise<TestAnswer> {
  const response = await api.post(`/tests/sessions/${sessionId}/answer`, {
    question_id: questionId,
    answer,
  })
  return response.data
}

// 提交测试
export async function submitTest(sessionId: string): Promise<TestSession> {
  const response = await api.post(`/tests/sessions/${sessionId}/submit`)
  return response.data
}

// 获取测试结果
export async function getTestResult(sessionId: string): Promise<TestResult> {
  const response = await api.get(`/tests/sessions/${sessionId}/result`)
  return response.data
}

// 获取某科目在会话中的判分结果（逐科提交后的成绩分析）
export async function getSubjectResult(sessionId: string, subjectId: string): Promise<{
  subject_id: string
  total: number
  answered: number
  correct: number
  wrong: number
  blank: number
  score: number
  by_type: { type: string; total: number; correct: number; wrong: number; blank: number; accuracy: number }[]
}> {
  const response = await api.get(`/tests/sessions/${sessionId}/subject-result`, {
    params: { subject_id: subjectId },
  })
  return response.data
}

// 获取会话详情
export async function getSessionDetail(sessionId: string): Promise<{
  session: TestSession
  questions: any[]
  answers: TestAnswer[]
  subjects?: Record<string, { id: string; name: string; code: string }>
}> {
  const response = await api.get(`/tests/sessions/${sessionId}`)
  return response.data
}

// ---- 类型/难度归一化工具（后端数据大小写混用：SINGLE_CHOICE / single_choice）----

export function normalizeQuestionType(type: string): string {
  return (type || '').toUpperCase()
}

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: '单选题',
  CHOICE: '单选题',
  MULTI_CHOICE: '多选题',
  MULTIPLE_CHOICE: '多选题',
  TRUE_FALSE: '判断题',
  JUDGE: '判断题',
  FILL_BLANK: '填空题',
  BLANK: '填空题',
  SHORT_ANSWER: '简答题',
  ESSAY: '简答题',
  CALCULATION: '计算题',
  COMPREHENSIVE: '综合题',
}

export function getQuestionTypeLabel(type: string): string {
  return QUESTION_TYPE_LABELS[normalizeQuestionType(type)] || type || '未知题型'
}

export function normalizeDifficulty(d: string): string {
  return (d || '').toLowerCase()
}

export const DIFFICULTY_LABELS: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
}

export function getDifficultyLabel(d: string): string {
  return DIFFICULTY_LABELS[normalizeDifficulty(d)] || d || '未知'
}

// 后端 options 是 {"A": "text"} 字典；转成 [{key, text}]
export function optionsToArray(options: any): { key: string; text: string }[] {
  if (!options) return []
  if (Array.isArray(options)) {
    return options.map((o) => {
      if (typeof o === 'string') return { key: o, text: o }
      return { key: String(o.key ?? ''), text: String(o.text ?? '') }
    })
  }
  if (typeof options === 'object') {
    return Object.entries(options).map(([key, text]) => ({
      key,
      text: String(text ?? ''),
    }))
  }
  return []
}

// 测试模式中文
export const TEST_MODE_LABELS: Record<TestMode, string> = {
  PRACTICE: '练习模式',
  MOCK_EXAM: '模拟考试',
  CHAPTER_TEST: '章节测试',
}

// 测试状态中文
export const TEST_STATUS_LABELS: Record<TestStatus, string> = {
  in_progress: '进行中',
  completed: '已完成',
  abandoned: '已放弃',
}
