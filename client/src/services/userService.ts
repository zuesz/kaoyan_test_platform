/**
 * 用户服务
 */
import api from '../services/api'

export interface User {
  id: string
  email: string
  nickname: string
  phone?: string
  bio?: string
  role: string
  created_at: string
}

export interface UserSettings {
  notifications: {
    daily_reminder: boolean
    weak_point_alert: boolean
    exam_reminder: boolean
    weekly_report: boolean
  }
  privacy: {
    show_profile: boolean
    show_stats: boolean
  }
  appearance: {
    theme: 'light' | 'dark'
    font_size: 'small' | 'medium' | 'large'
  }
  practice: {
    default_question_count: number
    show_timer: boolean
    auto_save: boolean
    confirm_submit: boolean
    shuffle_options: boolean
  }
}

export interface StudyStats {
  total_days: number
  practice_count: number
  total_questions: number
  correct_rate: number
  total_time: number
  streak_days: number
}

// 获取当前用户信息
export async function getCurrentUser(): Promise<User> {
  const response = await api.get('/users/me')
  return response.data.data
}

// 更新用户资料
export async function updateProfile(data: {
  nickname?: string
  phone?: string
  bio?: string
}): Promise<User> {
  const response = await api.patch('/users/me', data)
  return response.data.data
}

// 获取用户设置
export async function getUserSettings(): Promise<UserSettings> {
  const response = await api.get('/users/me/settings')
  return response.data.data
}

// 更新用户设置
export async function updateUserSettings(settings: Partial<UserSettings>): Promise<UserSettings> {
  const response = await api.patch('/users/me/settings', settings)
  return response.data.data
}

// 获取学习统计
export async function getStudyStats(): Promise<StudyStats> {
  const response = await api.get('/users/me/stats')
  return response.data.data
}

// 修改密码
export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await api.post('/users/change-password', null, {
    params: { old_password: oldPassword, new_password: newPassword }
  })
}

// 更新头像
export async function updateAvatar(avatarUrl: string): Promise<void> {
  await api.post('/users/me/avatar', null, {
    params: { avatar_url: avatarUrl }
  })
}

// 绑定邮箱
export async function bindEmail(email: string, code: string): Promise<void> {
  await api.post('/users/bind-email', null, {
    params: { email, code }
  })
}

// 发送绑定邮箱验证码
export async function sendBindCode(email: string): Promise<void> {
  await api.post('/users/send-bind-code', null, {
    params: { email }
  })
}

// 注销账号
export async function deleteAccount(password: string): Promise<void> {
  await api.delete('/users/account', {
    params: { password, confirm: true }
  })
}
