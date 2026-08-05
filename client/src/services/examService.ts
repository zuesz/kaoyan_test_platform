/**
 * 考试科目服务
 */
import api from '../services/api'

export interface ExamSubject {
  id: string
  name: string
  code: string
  category: 'public' | 'major'
  score: number
  required: boolean
}

export interface ExamSelection {
  politics: boolean
  english_type: 'english_1' | 'english_2'
  math_type: 'math_1' | 'math_2' | 'math_3' | 'no_math'
  major_category: string
  unified_exam_code: string | null
  subjects: ExamSubject[]
  total_score: number
}

// 获取所有可选科目
export async function getAllSubjects(): Promise<ExamSubject[]> {
  try {
    const response = await api.get('/subjects')
    return response.data.data || []
  } catch (error) {
    // 返回默认科目
    return getDefaultSubjects()
  }
}

// 获取公共课（必考）
export function getPublicSubjects(): ExamSubject[] {
  return [
    { id: 'politics', name: '思想政治理论', code: 'politics', category: 'public', score: 100, required: true },
    { id: 'english_1', name: '英语（一）', code: 'english_1', category: 'public', score: 100, required: false },
    { id: 'english_2', name: '英语（二）', code: 'english_2', category: 'public', score: 100, required: false },
    { id: 'math_1', name: '数学（一）', code: 'math_1', category: 'public', score: 150, required: false },
    { id: 'math_2', name: '数学（二）', code: 'math_2', category: 'public', score: 150, required: false },
    { id: 'math_3', name: '数学（三）', code: 'math_3', category: 'public', score: 150, required: false },
  ]
}

// 获取专业课
export async function getMajorSubjects(majorCategory: string): Promise<ExamSubject[]> {
  try {
    const response = await api.get('/subjects/major', { params: { category: majorCategory } })
    return response.data.data || []
  } catch (error) {
    return []
  }
}

// 获取统考科目
export function getUnifiedExams(): { code: string; name: string; score: number; subjects: ExamSubject[] }[] {
  return [
    {
      code: '408',
      name: '计算机学科专业基础（408）',
      score: 150,
      subjects: [
        { id: 'ds', name: '数据结构', code: 'ds', category: 'major', score: 45, required: true },
        { id: 'co', name: '计算机组成原理', code: 'co', category: 'major', score: 45, required: true },
        { id: 'os', name: '操作系统', code: 'os', category: 'major', score: 35, required: true },
        { id: 'cn', name: '计算机网络', code: 'cn', category: 'major', score: 25, required: true },
      ],
    },
    {
      code: '312',
      name: '心理学专业基础（312）',
      score: 300,
      subjects: [
        { id: 'psy-general', name: '普通心理学', code: 'psy-general', category: 'major', score: 100, required: true },
        { id: 'psy-dev', name: '发展与教育心理学', code: 'psy-dev', category: 'major', score: 70, required: true },
        { id: 'psy-exp', name: '实验心理学', code: 'psy-exp', category: 'major', score: 60, required: true },
        { id: 'psy-stat', name: '心理统计与测量', code: 'psy-stat', category: 'major', score: 70, required: true },
      ],
    },
    {
      code: '306',
      name: '临床医学综合能力（西医306）',
      score: 300,
      subjects: [
        { id: 'med-phys', name: '生理学', code: 'med-phys', category: 'major', score: 42, required: true },
        { id: 'med-bio', name: '生物化学', code: 'med-bio', category: 'major', score: 36, required: true },
        { id: 'med-path', name: '病理学', code: 'med-path', category: 'major', score: 36, required: true },
        { id: 'med-im', name: '内科学', code: 'med-im', category: 'major', score: 99, required: true },
        { id: 'med-surg', name: '外科学', code: 'med-surg', category: 'major', score: 69, required: true },
        { id: 'med-humanity', name: '临床医学人文精神', code: 'med-humanity', category: 'major', score: 18, required: true },
      ],
    },
    {
      code: '313',
      name: '历史学基础（313）',
      score: 300,
      subjects: [
        { id: 'hist-ancient', name: '中国古代史', code: 'hist-ancient', category: 'major', score: 90, required: true },
        { id: 'hist-modern', name: '中国近现代史', code: 'hist-modern', category: 'major', score: 60, required: true },
        { id: 'hist-world', name: '世界史', code: 'hist-world', category: 'major', score: 150, required: true },
      ],
    },
  ]
}

// 获取专业门类
export function getMajorCategories(): { code: string; name: string; hasUnified: boolean }[] {
  return [
    { code: '01', name: '哲学', hasUnified: false },
    { code: '02', name: '经济学', hasUnified: false },
    { code: '03', name: '法学', hasUnified: false },
    { code: '04', name: '教育学', hasUnified: true },
    { code: '05', name: '文学', hasUnified: false },
    { code: '06', name: '历史学', hasUnified: true },
    { code: '07', name: '理学', hasUnified: false },
    { code: '08', name: '工学', hasUnified: true },
    { code: '09', name: '农学', hasUnified: false },
    { code: '10', name: '医学', hasUnified: true },
    { code: '11', name: '军事学', hasUnified: false },
    { code: '12', name: '管理学', hasUnified: false },
    { code: '13', name: '艺术学', hasUnified: false },
  ]
}

// 保存考试科目选择
export async function saveExamSelection(selection: Partial<ExamSelection>): Promise<ExamSelection> {
  try {
    const response = await api.post('/subjects/selection', selection)
    return response.data.data
  } catch (error) {
    throw error
  }
}

// 获取考试科目选择
export async function getExamSelection(): Promise<ExamSelection | null> {
  try {
    const response = await api.get('/subjects/selection')
    return response.data.data
  } catch (error: any) {
    if (error.response?.status === 404) {
      return null
    }
    throw error
  }
}

// 默认科目
function getDefaultSubjects(): ExamSubject[] {
  return [
    ...getPublicSubjects(),
    { id: 'ds', name: '数据结构', code: 'ds', category: 'major', score: 45, required: true },
    { id: 'co', name: '计算机组成原理', code: 'co', category: 'major', score: 45, required: true },
    { id: 'os', name: '操作系统', code: 'os', category: 'major', score: 35, required: true },
    { id: 'cn', name: '计算机网络', code: 'cn', category: 'major', score: 25, required: true },
  ]
}
