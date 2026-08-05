import api from '../services/api'

export type TestMode = 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'
export type TestStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED'

export interface TestSession {
  id: string
  mode: TestMode
  subject_id: string | null
  question_count: number
  total_score: number
  score: number | null
  correct_count: number | null
  status: TestStatus
  started_at: string
  ended_at: string | null
  time_limit: number | null
  time_spent: number | null
}

export interface TestAnswer {
  id: string
  question_id: string
  user_answer: string | string[]
  correct_answer: string | string[]
  is_correct: boolean | null
  score: number | null
  answered_at: string
}

export interface TestResult {
  session: TestSession
  answers: TestAnswer[]
  weak_points: WeakPoint[]
  type_breakdown: TypeBreakdown[]
}

export interface WeakPoint {
  kp_id: string
  kp_name: string
  accuracy: number
  priority_score: number
  diagnosis: string
}

export interface TypeBreakdown {
  type: string
  total: number
  correct: number
  rate: number
  score: number
  max_score: number
}

// 开始测试
export async function startTest(params: {
  mode: TestMode
  subject_id?: string
  question_count?: number
  difficulty?: string
  time_limit?: number
  shuffle?: boolean
  seed?: string
}): Promise<TestSession> {
  const response = await api.post('/tests/sessions/start', params)
  return response.data.data
}

// 获取当前测试会话
export async function getCurrentSession(): Promise<TestSession | null> {
  try {
    const response = await api.get('/tests/sessions/current')
    return response.data.data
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
  return response.data.data || { data: [], total: 0 }
}

// 提交答案
export async function submitAnswer(
  sessionId: string,
  questionId: string,
  answer: string | string[]
): Promise<TestAnswer> {
  const response = await api.post(`/tests/sessions/${sessionId}/answer`, {
    question_id: questionId,
    answer,
  })
  return response.data.data
}

// 提交测试
export async function submitTest(sessionId: string): Promise<TestResult> {
  const response = await api.post(`/tests/sessions/${sessionId}/submit`)
  return response.data.data
}

// 获取测试结果
export async function getTestResult(sessionId: string): Promise<TestResult> {
  const response = await api.get(`/tests/sessions/${sessionId}/result`)
  return response.data.data
}

// 获取会话详情
export async function getSessionDetail(sessionId: string): Promise<{
  session: TestSession
  questions: any[]
  answers: TestAnswer[]
}> {
  const response = await api.get(`/tests/sessions/${sessionId}`)
  return response.data.data
}

// 测试模式中文
export const TEST_MODE_LABELS: Record<TestMode, string> = {
  PRACTICE: '练习模式',
  MOCK_EXAM: '模拟考试',
  CHAPTER_TEST: '章节测试',
}

// 测试状态中文
export const TEST_STATUS_LABELS: Record<TestStatus, string> = {
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  ABANDONED: '已放弃',
}
