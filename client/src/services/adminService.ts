import api from './api'

export interface AdminUser {
  id: string
  email: string
  nickname?: string
  role: 'STUDENT' | 'ADMIN' | 'TEACHER'
  created_at: string
}

export interface AdminStats {
  total_users: number
  total_subjects: number
  total_questions: number
  total_sessions: number
  total_plans: number
}

export interface AdminQuestion {
  id: string
  subject_id: string
  type: string
  difficulty: string
  content: string
  answer: string
  analysis?: string
  source?: string
  year?: number
  created_at: string
}

export interface AdminSubject {
  id: string
  code: string
  name: string
  category: string
  year: number
  total_score: number
  is_active: boolean
}

/** 获取平台统计 */
export async function getAdminStats(): Promise<AdminStats> {
  const res = await api.get('/admin/stats')
  return res.data.data || res.data
}

/** 获取用户列表 */
export async function getAdminUsers(skip = 0, limit = 50): Promise<AdminUser[]> {
  const res = await api.get('/admin/users', { params: { skip, limit } })
  return res.data.data || res.data
}

/** 获取题目列表 */
export async function getAdminQuestions(
  skip = 0,
  limit = 50,
  subject_id?: string
): Promise<AdminQuestion[]> {
  const params: Record<string, any> = { skip, limit }
  if (subject_id) params.subject_id = subject_id
  const res = await api.get('/admin/questions', { params })
  return res.data.data || res.data
}

/** 创建题目 */
export async function createQuestion(data: {
  subject_id: string
  type: string
  difficulty: string
  content: string
  options?: any
  answer: string
  analysis?: string
  source?: string
  year?: number
}): Promise<AdminQuestion> {
  const res = await api.post('/admin/questions', data)
  return res.data.data || res.data
}

/** 获取科目列表 */
export async function getAdminSubjects(): Promise<AdminSubject[]> {
  const res = await api.get('/admin/subjects')
  return res.data.data || res.data
}

/** 创建科目 */
export async function createSubject(data: {
  name: string
  code: string
  category: string
  year: number
  total_score?: number
  pass_score?: number
}): Promise<AdminSubject> {
  const res = await api.post('/admin/subjects', data)
  return res.data.data || res.data
}

/** 种子题目 */
export async function seedQuestions(): Promise<{ created: number; message?: string }> {
  const res = await api.post('/admin/seed-questions')
  return res.data.data || res.data
}

/** 导入题目 */
export async function importQuestions(source: string, limit?: number): Promise<any> {
  const res = await api.post('/admin/import-questions', { source, limit })
  return res.data.data || res.data
}
