// 首页（GuestHomePage）测试配置持久化
// 用于在「返回首页」时，能直接恢复到测试配置页（Step 2）并保留科目选择与各科完成状态。

export interface HomeConfig {
  majorCategory: string
  step: number
  degreeType: 'academic' | 'professional'
  englishOn: boolean
  englishType: 'english_1' | 'english_2'
  mathOn: boolean
  mathType: 'math_1' | 'math_2' | 'math_3'
  selectedSpecialized: string
  subjectOrder: string[]
  doneMap: Record<string, boolean>
}

const KEY = 'kaoyan_home_config'

export function loadHomeConfig(): HomeConfig | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const cfg = JSON.parse(raw) as HomeConfig
    if (!cfg || !Array.isArray(cfg.subjectOrder) || cfg.subjectOrder.length === 0) {
      return null
    }
    return cfg
  } catch {
    return null
  }
}

export function saveHomeConfig(cfg: HomeConfig): void {
  try {
    if (!cfg.subjectOrder || cfg.subjectOrder.length === 0) return
    sessionStorage.setItem(KEY, JSON.stringify(cfg))
  } catch {
    /* ignore */
  }
}

export function markSubjectDone(subId: string): void {
  const cfg = loadHomeConfig()
  if (!cfg) return
  cfg.doneMap[subId] = true
  saveHomeConfig(cfg)
}

export function clearHomeConfig(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
