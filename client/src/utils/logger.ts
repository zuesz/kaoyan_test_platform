/**
 * 考研测试平台 - 前端日志工具
 * 支持分级日志、持久化存储、导出功能
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  id: string
  timestamp: number
  level: LogLevel
  tag: string
  message: string
  data?: any
  error?: Error
}

const MAX_LOGS = 1000
const STORAGE_KEY = 'kaoyan_logs'

class Logger {
  private logs: LogEntry[] = []
  private listeners: Set<(logs: LogEntry[]) => void> = new Set()
  private enabled: boolean = true

  constructor() {
    this.loadFromStorage()
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        this.logs = JSON.parse(stored)
      }
    } catch {
      this.logs = []
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.logs.slice(-MAX_LOGS)))
    } catch {
      // 存储失败时静默处理
    }
  }

  private notify() {
    this.listeners.forEach(cb => cb([...this.logs]))
  }

  private add(level: LogLevel, tag: string, message: string, data?: any, error?: Error) {
    if (!this.enabled) return

    const entry: LogEntry = {
      id: this.generateId(),
      timestamp: Date.now(),
      level,
      tag,
      message,
      data: data ? this.sanitizeData(data) : undefined,
      error: error ? { name: error.name, message: error.message, stack: error.stack } : undefined,
    }

    this.logs.push(entry)
    
    // 限制日志数量
    if (this.logs.length > MAX_LOGS) {
      this.logs = this.logs.slice(-MAX_LOGS)
    }

    this.saveToStorage()
    this.notify()

    // 同时输出到控制台
    const consoleMethod = level === 'error' ? console.error : 
                          level === 'warn' ? console.warn :
                          level === 'debug' ? console.debug : console.log
    consoleMethod(`[${tag}] ${message}`, data || '', error || '')
  }

  private sanitizeData(data: any): any {
    // 移除敏感信息
    if (typeof data === 'string') {
      return data.replace(/password|token|secret/gi, '***')
    }
    if (data && typeof data === 'object') {
      const sanitized = { ...data }
      ;['password', 'token', 'secret', 'authorization'].forEach(key => {
        if (key in sanitized) sanitized[key] = '***'
      })
      return sanitized
    }
    return data
  }

  // 公共方法
  debug(tag: string, message: string, data?: any) {
    this.add('debug', tag, message, data)
  }

  info(tag: string, message: string, data?: any) {
    this.add('info', tag, message, data)
  }

  warn(tag: string, message: string, data?: any) {
    this.add('warn', tag, message, data)
  }

  error(tag: string, message: string, error?: Error, data?: any) {
    this.add('error', tag, message, data, error)
  }

  // 获取日志
  getLogs(level?: LogLevel, tag?: string, since?: number): LogEntry[] {
    return this.logs.filter(log => {
      if (level && log.level !== level) return false
      if (tag && !log.tag.includes(tag)) return false
      if (since && log.timestamp < since) return false
      return true
    })
  }

  // 订阅日志更新
  subscribe(callback: (logs: LogEntry[]) => void): () => void {
    this.listeners.add(callback)
    callback([...this.logs]) // 立即发送当前日志
    return () => this.listeners.delete(callback)
  }

  // 清空日志
  clear() {
    this.logs = []
    this.saveToStorage()
    this.notify()
  }

  // 导出日志
  export(): string {
    return JSON.stringify(this.logs, null, 2)
  }

  // 下载日志文件
  download(filename?: string) {
    const blob = new Blob([this.export()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename || `kaoyan-logs-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  // 启用/禁用日志
  setEnabled(enabled: boolean) {
    this.enabled = enabled
  }
}

// 单例导出
export const logger = new Logger()

// React Hook
export function useLogger() {
  return logger
}
