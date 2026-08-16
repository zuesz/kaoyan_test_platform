import api from '../services/api'

export interface Subject {
  id: string
  name: string
  code: string
  category: string
  exam_type: string
  score: number
  is_active?: boolean
}

export interface SubjectSelection {
  politics: boolean
  english_type: 'english_1' | 'english_2'
  math_type: 'math_1' | 'math_2' | 'math_3' | 'no_math'
  major_category: string
  unified_exam_code: string | null
  degree_type?: 'academic' | 'professional'   // 学硕 / 专硕
  subjects: Subject[]
  total_score: number
}

// 获取科目列表
// 后端 GET /subjects 返回裸数组；兼容 {data: [...]} 包裹两种结构
export async function getSubjects(params?: {
  category?: string
  exam_type?: string
}): Promise<Subject[]> {
  const response = await api.get('/subjects', { params })
  const body = response.data
  return Array.isArray(body) ? body : (body?.data ?? [])
}

// 获取题目数量（游客可访问，用于科目卡片“X 题可用”）
export async function getQuestionCount(subjectId?: string): Promise<number> {
  const response = await api.get('/questions/count', {
    params: subjectId ? { subject_id: subjectId } : undefined,
  })
  return response.data?.count ?? 0
}

// 获取科目详情
// 后端 GET /subjects/{id} 返回裸对象；兼容 {data: {...}} 包裹两种结构
export async function getSubject(id: string): Promise<Subject> {
  const response = await api.get(`/subjects/${id}`)
  const body = response.data
  return Array.isArray(body) ? body[0] : (body?.data ?? body)
}

// 获取用户科目选择
export async function getSubjectSelection(): Promise<SubjectSelection | null> {
  try {
    const response = await api.get('/subjects/selection/me')
    return response.data
  } catch (error: any) {
    if (error.response?.status === 404) {
      return null
    }
    throw error
  }
}

// 保存科目选择（POST 创建，PUT 更新）
export async function saveSubjectSelection(selection: SubjectSelection): Promise<SubjectSelection> {
  // 先尝试 PUT 更新，不存在则 POST 创建
  const { subjects: _sub, total_score: _score, ...backendPayload } = selection
  try {
    const response = await api.put('/subjects/selection', backendPayload)
    return response.data
  } catch (error: any) {
    if (error.response?.status === 400) {
      // 已存在但不存在，POST 创建
      const response = await api.post('/subjects/selection', backendPayload)
      return response.data
    }
    throw error
  }
}

// 获取公共课
export async function getPublicSubjects(): Promise<Subject[]> {
  return getSubjects({ category: 'public' })
}

// 获取专业课
export async function getMajorSubjects(majorCategory: string): Promise<Subject[]> {
  return getSubjects({ category: majorCategory })
}

// 获取统考科目
export async function getUnifiedExamSubjects(code: string): Promise<Subject[]> {
  return getSubjects({ exam_type: code })
}

// 统考科目映射
export const UNIFIED_EXAM_MAPPING: Record<string, { name: string; score: number; subjects: { name: string; code: string; score: number }[] }> = {
  '408': {
    name: '计算机学科专业基础（408）',
    score: 150,
    subjects: [
      { name: '数据结构', code: 'ds', score: 45 },
      { name: '计算机组成原理', code: 'co', score: 45 },
      { name: '操作系统', code: 'os', score: 35 },
      { name: '计算机网络', code: 'cn', score: 25 },
    ],
  },
  '312': {
    name: '心理学专业基础（312）',
    score: 300,
    subjects: [
      { name: '普通心理学', code: 'psy-general', score: 100 },
      { name: '发展与教育心理学', code: 'psy-dev', score: 70 },
      { name: '实验心理学', code: 'psy-exp', score: 60 },
      { name: '心理统计与测量', code: 'psy-stat', score: 70 },
    ],
  },
  '306': {
    name: '临床医学综合能力（西医306）',
    score: 300,
    subjects: [
      { name: '生理学', code: 'med-phys', score: 42 },
      { name: '生物化学', code: 'med-bio', score: 36 },
      { name: '病理学', code: 'med-path', score: 36 },
      { name: '内科学', code: 'med-im', score: 99 },
      { name: '外科学', code: 'med-surg', score: 69 },
      { name: '临床医学人文精神', code: 'med-humanity', score: 18 },
    ],
  },
  '313': {
    name: '历史学基础（313）',
    score: 300,
    subjects: [
      { name: '中国古代史', code: 'hist-ancient', score: 90 },
      { name: '中国近现代史', code: 'hist-modern', score: 60 },
      { name: '世界古代史', code: 'hist-world-ancient', score: 60 },
      { name: '世界近现代史', code: 'hist-world-modern', score: 90 },
    ],
  },
}

// 专业门类
export const MAJOR_CATEGORIES = [
  { code: '01', name: '哲学', has_unified: false },
  { code: '02', name: '经济学', has_unified: false },
  { code: '03', name: '法学', has_unified: false },
  { code: '04', name: '教育学', has_unified: true, unified: ['312'] },
  { code: '05', name: '文学', has_unified: false },
  { code: '06', name: '历史学', has_unified: true, unified: ['313'] },
  { code: '07', name: '理学', has_unified: false },
  { code: '08', name: '工学', has_unified: true, unified: ['408'] },
  { code: '09', name: '农学', has_unified: false },
  { code: '10', name: '医学', has_unified: true, unified: ['306'] },
  { code: '11', name: '军事学', has_unified: false },
  { code: '12', name: '管理学', has_unified: false },
  { code: '13', name: '艺术学', has_unified: false },
]
