import api from '../services/api'

export type PlanPhase = 'preparation' | 'basic' | 'intensive' | 'advanced' | 'mock_exam' | 'review'
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'skipped'
export type TaskType = 'review' | 'practice' | 'error_review' | 'mock_test'

export interface WeakPoint {
  kp_id: string
  kp_name: string
  accuracy: number
  priority_score: number
  diagnosis: string
  action_label?: string
  recommendation?: string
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
  action_label?: string
  status: TaskStatus
}

export interface StudyPlan {
  id: string
  subject_id?: string
  phase: PlanPhase
  phase_name: string
  total_days: number
  completed_days: number
  target_score: number
  weak_points: WeakPoint[]
  daily_tasks: DailyTask[]
  milestones: PlanMilestone[]
  progress: number
  started_at: string | null
  ended_at: string | null
}

export interface GeneratePlanParams {
  subject_id?: string
  subject_ids?: string[]
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  phase: PlanPhase
  daily_hours?: number
  target_score?: number
}

// 将后端响应适配为本服务的 StudyPlan 结构
function adaptPlan(res: any): StudyPlan {
  return {
    id: res.id,
    subject_id: res.subject_id,
    phase: res.phase,
    phase_name: res.phase_name || res.phase,
    total_days: res.total_days || 0,
    completed_days: res.completed_tasks || 0,
    target_score: res.target_score || 0,
    weak_points: (res.weak_points || []).map((w: any) => ({
      kp_id: w.kp_id,
      kp_name: w.kp_name || w.name || w.kp_id,
      accuracy: w.accuracy,
      priority_score: w.priority_score ?? w.priority ?? 0,
      diagnosis: w.diagnosis || '',
      action_label: w.action_label || '',
      recommendation: w.recommendation || '',
    })),
    daily_tasks: (res.tasks || []).map((t: any) => ({
      id: t.id,
      day_index: t.day_index,
      type: t.type,
      description: t.description || t.title || `第${t.day_index}天任务`,
      hours: t.hours || 0,
      knowledge_point_name: t.knowledge_point_name,
      action_label: t.action_label,
      status: t.status,
    })),
    milestones: (res.milestones || []).map((m: any) => ({
      day: m.day,
      name: m.name,
      description: m.description,
      completed: false,
    })),
    progress: res.progress || 0,
    started_at: res.start_date || null,
    ended_at: res.end_date || null,
  }
}

// 生成学习计划（基于测试结果，由后端规则引擎驱动）
export async function generatePlan(params: GeneratePlanParams): Promise<StudyPlan> {
  const response = await api.post('/study-plans/generate', params)
  return adaptPlan(response.data)
}

// 获取当前学习计划
export async function getActivePlan(): Promise<StudyPlan | null> {
  try {
    const response = await api.get('/study-plans/active')
    return response.data ? adaptPlan(response.data) : null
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
  const list = response.data || []
  return { data: list.map(adaptPlan), total: list.length }
}

// 获取学习计划详情
export async function getPlanDetail(planId: string): Promise<StudyPlan> {
  const response = await api.get(`/study-plans/${planId}`)
  return adaptPlan(response.data)
}

// 更新任务状态
export async function updateTaskStatus(
  planId: string,
  taskId: string,
  status: TaskStatus
): Promise<DailyTask> {
  const response = await api.patch(`/study-plans/${planId}/tasks/${taskId}?status=${status}`)
  return response.data
}

// 完成单个任务
export async function completeTask(
  planId: string,
  taskId: string
): Promise<DailyTask> {
  const response = await api.post(`/study-plans/${planId}/tasks/${taskId}/complete`)
  return response.data
}

// 获取薄弱点分析
export async function getWeakPoints(): Promise<WeakPoint[]> {
  const response = await api.get('/study-plans/weak-points')
  return response.data || []
}

// 删除学习计划
export async function deletePlan(planId: string): Promise<void> {
  await api.delete(`/study-plans/${planId}`)
}

// 阶段配置
export const PHASE_CONFIG: Record<PlanPhase, { name: string; days: number; color: string }> = {
  preparation: { name: '准备阶段', days: 14, color: '#9E9E9E' },
  basic: { name: '基础阶段', days: 30, color: '#4CAF50' },
  intensive: { name: '强化阶段', days: 40, color: '#2196F3' },
  advanced: { name: '冲刺阶段', days: 20, color: '#FF9800' },
  mock_exam: { name: '模拟考试', days: 14, color: '#9C27B0' },
  review: { name: '复习回顾', days: 14, color: '#607D8B' },
}

// 任务类型配置
export const TASK_TYPE_CONFIG: Record<TaskType, { label: string; icon: string; color: string }> = {
  review: { label: '知识点复习', icon: 'book', color: '#4CAF50' },
  practice: { label: '习题练习', icon: 'edit', color: '#2196F3' },
  error_review: { label: '错题回顾', icon: 'refresh', color: '#FF9800' },
  mock_test: { label: '模拟测试', icon: 'assignment', color: '#9C27B0' },
}
