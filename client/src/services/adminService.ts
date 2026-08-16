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
  knowledge_point_id?: string | null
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

export interface KnowledgePoint {
  id: string
  subject_id: string
  name: string
  code?: string | null
  level: number
  importance: number
  frequency: number
  question_count: number
  is_active: boolean
}

export interface ImportResult {
  created: number
  updated: number
  skipped: number
  errors: Array<{ row: number; message: string }>
}

export interface GeneratedQuestion {
  id: string
  type: string
  content: string
  options?: Array<{ key: string; text: string }>
  answer: string
  analysis?: string
  difficulty?: string
}

export interface AIGenerateResult {
  generated: number
  questions: GeneratedQuestion[]
}

export interface ImportPreviewRow {
  row_num: number
  parsed: Record<string, string>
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
  return res.data
}

/** 导入题目 */
export async function importQuestions(source: string, limit?: number): Promise<any> {
  const res = await api.post('/admin/import-questions', { source, limit })
  return res.data.data || res.data
}

/** 获取知识点列表（含每 KP 题量），可按 subject_id 过滤 */
export async function getKnowledgePoints(subject_id?: string): Promise<KnowledgePoint[]> {
  const params: Record<string, any> = {}
  if (subject_id) params.subject_id = subject_id
  const res = await api.get('/knowledge-points', { params })
  return res.data.data || res.data
}

/** 管理员修改题目所属知识点（知识点复核） */
export async function updateQuestionKnowledgePoint(
  question_id: string,
  knowledge_point_id: string | null,
): Promise<{ id: string; knowledge_point_id: string | null }> {
  const res = await api.patch(`/admin/questions/${question_id}/knowledge-point`, {
    knowledge_point_id,
  })
  return res.data.data || res.data
}

/** Excel/CSV 批量导入题目 */
export async function importQuestionsFile(file: File): Promise<ImportResult> {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post('/admin/questions/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data.data || response.data
}

/** 预览导入文件（前10行） */
export async function previewImport(
  file: File,
): Promise<{ rows: ImportPreviewRow[]; total_rows: number }> {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post('/admin/questions/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data.data || response.data
}

/** 下载导入模板 */
export async function downloadImportTemplate(): Promise<void> {
  const response = await api.get('/admin/questions/template', { responseType: 'blob' })
  const url = URL.createObjectURL(new Blob([response.data]))
  const a = document.createElement('a')
  a.href = url
  a.download = 'import_template.xlsx'
  a.click()
  URL.revokeObjectURL(url)
}

/** AI 从内容生成题目 */
export async function generateQuestionsFromContent(data: {
  content: string
  subject_id: string
  count: number
  types: string[]
  difficulty: string
}): Promise<AIGenerateResult> {
  const response = await api.post('/admin/questions/generate', data)
  return response.data.data || response.data
}

/** 批量入库生成的题目 */
export async function batchImportGenerated(
  questions: GeneratedQuestion[],
  subject_id: string,
): Promise<{ created: number }> {
  const response = await api.post('/admin/questions/batch-import', {
    questions,
    subject_id,
  })
  return response.data.data || response.data
}
