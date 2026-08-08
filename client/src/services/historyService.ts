/**
 * 历史记录服务
 */
import api from '../services/api'

export interface TestRecord {
  id: string
  mode: 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'
  subject: string
  question_count: number
  score: number
  total_score: number
  correct_count: number
  total_questions: number
  time_spent: number
  accuracy: number
  created_at: string
  weak_points: string[]
}

export interface HistoryStats {
  total_tests: number
  total_questions: number
  avg_accuracy: number
  total_time: number
  best_score: number
  improvement: number
}

export interface MonthlyStat {
  month: string
  tests: number
  questions: number
  accuracy: number
  time_spent: number
}

export interface KnowledgeMastery {
  subject: string
  score: number
  fullMark: number
}

export interface TypeDistribution {
  name: string
  value: number
  color: string
}

// 获取测试历史
export async function getTestHistory(params?: {
  page?: number
  page_size?: number
  mode?: string
  start_date?: string
  end_date?: string
}): Promise<{ data: TestRecord[]; total: number }> {
  try {
    const response = await api.get('/tests/sessions/history', { params })
    // 响应体是 {items:[], total} 或 {data:[], total}
    const payload = response.data
    const items = Array.isArray(payload?.items) ? payload.items
             : Array.isArray(payload?.data) ? payload.data
             : []
    const total = typeof payload?.total === 'number' ? payload.total : items.length
    return { data: items, total }
  } catch (error) {
    return { data: [], total: 0 }
  }
}

// 获取历史记录详情
export async function getTestRecordDetail(id: string): Promise<TestRecord | null> {
  try {
    const response = await api.get(`/tests/sessions/${id}`)
    return response.data || null
  } catch (error) {
    return null
  }
}

// 获取历史统计
export async function getHistoryStats(): Promise<HistoryStats> {
  try {
    const response = await api.get('/tests/sessions/stats')
    // raw: {data: {total_tests, avg_accuracy, ...}} → 取内层
    const payload = response.data
    return (payload?.data && typeof payload.data === 'object') ? payload.data : (payload || {})
  } catch (error) {
    return {
      total_tests: 0,
      total_questions: 0,
      avg_accuracy: 0,
      total_time: 0,
      best_score: 0,
      improvement: 0,
    }
  }
}

// 获取月度统计数据
export async function getMonthlyStats(): Promise<MonthlyStat[]> {
  try {
    const response = await api.get('/tests/sessions/monthly-stats')
    const payload = response.data
    // {data:[{month,...}]} 或 {items:[...]} 或直接是数组
    return Array.isArray(payload?.data) ? payload.data
         : Array.isArray(payload?.items) ? payload.items
         : Array.isArray(payload) ? payload
         : []
  } catch (error) {
    return []
  }
}

// 获取知识点掌握度
export async function getKnowledgeMastery(): Promise<KnowledgeMastery[]> {
  try {
    const response = await api.get('/dashboard/knowledge-mastery')
    return Array.isArray(response.data) ? response.data : []
  } catch (error) {
    return []
  }
}

// 获取题型分布
export async function getTypeDistribution(): Promise<TypeDistribution[]> {
  try {
    const response = await api.get('/tests/sessions/type-distribution')
    const payload = response.data
    return Array.isArray(payload?.data) ? payload.data
         : Array.isArray(payload?.items) ? payload.items
         : Array.isArray(payload) ? payload
         : []
  } catch (error) {
    return []
  }
}

// 删除历史记录
export async function deleteTestRecord(id: string): Promise<void> {
  try {
    await api.delete(`/tests/sessions/${id}`)
  } catch (error) {
    console.error('Failed to delete record:', error)
    throw error
  }
}

// 批量删除历史记录
export async function batchDeleteRecords(ids: string[]): Promise<void> {
  try {
    await api.post('/tests/sessions/batch-delete', { ids })
  } catch (error) {
    console.error('Failed to batch delete:', error)
    throw error
  }
}

// 导出历史记录
export async function exportHistory(format: 'csv' | 'excel' = 'csv'): Promise<Blob> {
  try {
    const response = await api.get('/tests/sessions/export', {
      params: { format },
      responseType: 'blob',
    })
    return response.data
  } catch (error) {
    throw error
  }
}

// 模拟数据
function getMockRecords(): TestRecord[] {
  return [
    {
      id: '1',
      mode: 'MOCK_EXAM',
      subject: '高等数学-极限与连续',
      question_count: 20,
      score: 88,
      total_score: 100,
      correct_count: 17,
      total_questions: 20,
      time_spent: 2700,
      accuracy: 85,
      created_at: '2026-08-03T10:00:00',
      weak_points: ['微分方程'],
    },
    {
      id: '2',
      mode: 'PRACTICE',
      subject: '线性代数-矩阵',
      question_count: 10,
      score: 90,
      total_score: 100,
      correct_count: 9,
      total_questions: 10,
      time_spent: 1200,
      accuracy: 90,
      created_at: '2026-08-02T15:00:00',
      weak_points: [],
    },
    {
      id: '3',
      mode: 'CHAPTER_TEST',
      subject: '概率论-随机变量',
      question_count: 15,
      score: 78,
      total_score: 100,
      correct_count: 12,
      total_questions: 15,
      time_spent: 1800,
      accuracy: 80,
      created_at: '2026-08-01T09:00:00',
      weak_points: ['正态分布'],
    },
    {
      id: '4',
      mode: 'PRACTICE',
      subject: '数据结构-树',
      question_count: 12,
      score: 96,
      total_score: 100,
      correct_count: 11,
      total_questions: 12,
      time_spent: 1500,
      accuracy: 92,
      created_at: '2026-07-31T14:00:00',
      weak_points: [],
    },
    {
      id: '5',
      mode: 'MOCK_EXAM',
      subject: '计算机组成原理',
      question_count: 25,
      score: 82,
      total_score: 100,
      correct_count: 20,
      total_questions: 25,
      time_spent: 3000,
      accuracy: 80,
      created_at: '2026-07-30T09:00:00',
      weak_points: ['Cache', '虚拟存储器'],
    },
  ]
}
