import api from '../services/api'

export type PlanPhase = 'foundation' | 'reinforce' | 'sprint'
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'skipped'
export type TaskType = 'review' | 'practice' | 'error_review' | 'mock_test'

export interface WeakPoint {
  kp_id: string
  kp_name: string
  accuracy: number
  priority_score: number
  diagnosis: string
}

export interface PlanMilestone {
  day: number
  name: string
  description: string
  completed: boolean
}

export interface DailyTask {
  id: string
  day_index: number
  type: TaskType
  description: string
  hours: number
  knowledge_point_name?: string
  status: TaskStatus
}

export interface StudyPlan {
  id: string
  phase: PlanPhase
  phase_name: string
  total_days: number
  completed_days: number
  target_score: number
  weak_points: WeakPoint[]
  daily_tasks: DailyTask[]
  milestones: PlanMilestone[]
  progress: number
  started_at: string
  ended_at: string | null
}

export interface GeneratePlanParams {
  target_score: number
  daily_hours?: number
  focus_areas?: string[]
  exclude_areas?: string[]
}

// 生成学习计划
export async function generatePlan(params: GeneratePlanParams): Promise<StudyPlan> {
  const response = await api.post('/study-plans/generate', params)
  return response.data.data
}

// 获取当前学习计划
export async function getActivePlan(): Promise<StudyPlan | null> {
  try {
    const response = await api.get('/study-plans/active')
    return response.data.data
  } catch (error: any) {
    if (error.response?.status === 404) {
      return null
    }
    throw error
  }
}

// 获取学习计划列表
export async function getPlanList(params?: {
  page?: number
  page_size?: number
}): Promise<{ data: StudyPlan[]; total: number }> {
  const response = await api.get('/study-plans', { params })
  return response.data.data || { data: [], total: 0 }
}

// 获取学习计划详情
export async function getPlanDetail(planId: string): Promise<StudyPlan> {
  const response = await api.get(`/study-plans/${planId}`)
  return response.data.data
}

// 更新任务状态
export async function updateTaskStatus(
  planId: string,
  taskId: string,
  status: TaskStatus
): Promise<DailyTask> {
  const response = await api.patch(`/study-plans/${planId}/tasks/${taskId}`, { status })
  return response.data.data
}

// 完成单个任务
export async function completeTask(
  planId: string,
  taskId: string
): Promise<DailyTask> {
  const response = await api.post(`/study-plans/${planId}/tasks/${taskId}/complete`)
  return response.data.data
}

// 获取薄弱点分析
export async function getWeakPoints(): Promise<WeakPoint[]> {
  const response = await api.get('/study-plans/weak-points')
  return response.data.data || []
}

// 删除学习计划
export async function deletePlan(planId: string): Promise<void> {
  await api.delete(`/study-plans/${planId}`)
}

// 阶段配置
export const PHASE_CONFIG: Record<PlanPhase, { name: string; days: number; color: string }> = {
  foundation: { name: '基础阶段', days: 30, color: '#4CAF50' },
  reinforce: { name: '强化阶段', days: 40, color: '#2196F3' },
  sprint: { name: '冲刺阶段', days: 20, color: '#FF9800' },
}

// 任务类型配置
export const TASK_TYPE_CONFIG: Record<TaskType, { label: string; icon: string; color: string }> = {
  review: { label: '知识点复习', icon: '📚', color: '#4CAF50' },
  practice: { label: '习题练习', icon: '✏️', color: '#2196F3' },
  error_review: { label: '错题回顾', icon: '🔄', color: '#FF9800' },
  mock_test: { label: '模拟测试', icon: '📝', color: '#9C27B0' },
}
