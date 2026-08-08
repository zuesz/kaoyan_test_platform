/**
 * Dashboard 服务 - 获取仪表盘数据
 */
import api from '../services/api'

export interface TodayTask {
  id: string
  title: string
  type: 'review' | 'practice' | 'error_review' | 'mock_test'
  status: 'pending' | 'in_progress' | 'completed'
  knowledge_point?: string
}

export interface RecentTest {
  id: string
  title: string
  date: string
  score: number
  total_score: number
  mode: string
}

export interface WeakPoint {
  id: string
  name: string
  accuracy: number
  priority: number
}

export interface DashboardStats {
  total_questions: number
  mastered: number
  error_count: number
  accuracy: number
  total_time: number
  streak_days: number
}

export interface DashboardData {
  stats: DashboardStats
  today_tasks: TodayTask[]
  recent_tests: RecentTest[]
  weak_points: WeakPoint[]
  selected_subjects: string[]
}

// 获取仪表盘数据
export async function getDashboardData(): Promise<DashboardData> {
  const response = await api.get('/dashboard')
  // 兼容 {data: {data: {...}}} 双层嵌套
  const payload = response.data
  if (payload?.data?.data) return payload.data
  if (payload?.data) return payload.data
  return payload || { stats: {} as any, today_tasks: [], recent_tests: [], weak_points: [], selected_subjects: [] }
}

// 获取学习概览
export async function getStudyOverview(): Promise<DashboardStats> {
  const response = await api.get('/dashboard/overview')
  const payload = response.data
  if (payload?.data?.data) return payload.data
  if (payload?.data) return payload.data
  return payload || { total_questions: 0, mastered: 0, error_count: 0, accuracy: 0, total_time: 0, streak_days: 0 }
}

// 获取今日任务
export async function getTodayTasks(): Promise<TodayTask[]> {
  const response = await api.get('/dashboard/tasks/today')
  const payload = response.data
  if (payload?.data) return Array.isArray(payload.data) ? payload.data : []
  return Array.isArray(payload) ? payload : []
}

// 获取最近测试
export async function getRecentTests(limit: number = 5): Promise<RecentTest[]> {
  const response = await api.get('/dashboard/tests/recent', { params: { limit } })
  const payload = response.data
  if (payload?.data) return Array.isArray(payload.data) ? payload.data : []
  return Array.isArray(payload) ? payload : []
}

// 获取薄弱知识点
export async function getWeakPoints(): Promise<WeakPoint[]> {
  try {
    const response = await api.get('/study-plans/weak-points')
    return Array.isArray(response.data) ? response.data : []
  } catch (error) {
    return []
  }
}

// 获取已选科目
export async function getSelectedSubjects(): Promise<string[]> {
  try {
    const response = await api.get('/subjects')
    const items = Array.isArray(response.data) ? response.data : []
    return items.map((s: any) => s.name || String(s)).filter(Boolean)
  } catch (error) {
    return []
  }
}

// 更新任务状态
export async function updateTaskStatus(taskId: string, status: string): Promise<void> {
  try {
    await api.patch(`/dashboard/tasks/${taskId}`, { status })
  } catch (error) {
    console.error('Failed to update task:', error)
  }
}

// 模拟数据
function getMockDashboardData(): DashboardData {
  return {
    stats: {
      total_questions: 156,
      mastered: 128,
      error_count: 25,
      accuracy: 82,
      total_time: 360,
      streak_days: 12,
    },
    today_tasks: [
      { id: '1', title: '复习极限知识点', type: 'review', status: 'completed' },
      { id: '2', title: '完成 10 道导数练习题', type: 'practice', status: 'completed' },
      { id: '3', title: '回顾错题本', type: 'error_review', status: 'pending' },
      { id: '4', title: '模拟测试一套', type: 'mock_test', status: 'pending' },
    ],
    recent_tests: [
      { id: '1', title: '高等数学-极限单元测试', date: '2026-08-03', score: 85, total_score: 100, mode: 'MOCK_EXAM' },
      { id: '2', title: '线性代数-矩阵测试', date: '2026-08-02', score: 72, total_score: 100, mode: 'PRACTICE' },
      { id: '3', title: '概率论-随机变量', date: '2026-08-01', score: 90, total_score: 100, mode: 'CHAPTER_TEST' },
    ],
    weak_points: [
      { id: '1', name: '极限', accuracy: 55, priority: 85 },
      { id: '2', name: '微分方程', accuracy: 62, priority: 75 },
      { id: '3', name: '线性代数', accuracy: 78, priority: 45 },
    ],
    selected_subjects: ['政治', '英语（一）', '数学（一）', '408计算机'],
  }
}
