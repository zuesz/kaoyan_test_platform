import api from '../services/api'

export type QuestionType = 'choice' | 'multi_choice' | 'true_false' | 'fill_blank' | 'short_answer' | 'calculation' | 'case_analysis'
export type Difficulty = 'easy' | 'medium' | 'hard'

export interface Option {
  key: string
  text: string
}

export interface Question {
  id: string
  type: QuestionType
  stem: string
  options: Option[]
  analysis: string | null
  difficulty: Difficulty
  score: number
  knowledge_points: string[]
  source: string | null
  year: number | null
  subject_id: string
}

export interface QuestionFilter {
  type?: QuestionType
  difficulty?: Difficulty
  subject_id?: string
  knowledge_point_id?: string
  source?: string
  year?: number
  page?: number
  page_size?: number
}

export interface RandomQuestionParams {
  subject_id?: string
  type?: QuestionType
  difficulty?: Difficulty
  count?: number
  exclude_ids?: string[]
}

// 获取题目列表
export async function getQuestions(filter?: QuestionFilter): Promise<{ data: Question[]; total: number }> {
  const response = await api.get('/questions', { params: filter })
  return response.data.data || { data: [], total: 0 }
}

// 获取题目详情
export async function getQuestion(id: string): Promise<Question> {
  const response = await api.get(`/questions/${id}`)
  return response.data.data
}

// 随机获取题目
export async function getRandomQuestions(params: RandomQuestionParams): Promise<Question[]> {
  const response = await api.post('/questions/random', params)
  return response.data.data || []
}

// 题目统计
export async function getQuestionStats(): Promise<{
  total: number
  by_type: Record<QuestionType, number>
  by_difficulty: Record<Difficulty, number>
  by_subject: Record<string, number>
}> {
  const response = await api.get('/questions/stats')
  return response.data.data
}

// 知识点统计
export async function getKnowledgePointStats(): Promise<{
  knowledge_points: {
    id: string
    name: string
    question_count: number
    correct_rate: number
  }[]
}> {
  const response = await api.get('/questions/knowledge-points/stats')
  return response.data.data
}

// 题目类型中文映射
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  choice: '单选题',
  multi_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '简答题',
  calculation: '计算题',
  case_analysis: '案例分析题',
}

// 难度中文映射
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
}

// 难度颜色
export const DIFFICULTY_COLORS: Record<Difficulty, 'success' | 'warning' | 'error'> = {
  easy: 'success',
  medium: 'warning',
  hard: 'error',
}
