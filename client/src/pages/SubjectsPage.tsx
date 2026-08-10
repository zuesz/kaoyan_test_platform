import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Grid, Card, CardContent,
  Button, FormControl, InputLabel, Select, MenuItem,
  Alert, Divider, List, ListItem, ListItemIcon, ListItemText,
  CircularProgress, Checkbox, FormControlLabel, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, Stack,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import SchoolIcon from '@mui/icons-material/School'
import MenuBookIcon from '@mui/icons-material/MenuBook'
import CodeIcon from '@mui/icons-material/Code'
import BugReportIcon from '@mui/icons-material/BugReport'
import DownloadIcon from '@mui/icons-material/Download'
import DeleteIcon from '@mui/icons-material/Delete'
import api from '../services/api'
import { saveSubjectSelection } from '../services/subjectService'
import { logger, LogEntry, LogLevel } from '../utils/logger'

// ─── 后端科目 ─────────────────────────────────────────────────────
interface BackendSubject {
  id: string; code: string; name: string; category: string; total_score: number
}

// ─── 科目选项 ─────────────────────────────────────────────────────
interface SubjectOption {
  id: string          // 唯一标识
  label: string       // 显示名
  group: 'public' | 'specialized'  // 分组
  required: boolean   // 默认勾选
  score: number
  // 映射到后端保存时的字段
  toPayload: () => { politics?: boolean; english_type?: string; math_type?: string; unified_exam_code?: string }
}

// 英语选项
const ENGLISH_OPTS = [
  { id: 'english_1', label: '英语一', toPayload: () => ({ english_type: 'english_1' }) },
  { id: 'english_2', label: '英语二', toPayload: () => ({ english_type: 'english_2' }) },
]

// 数学选项
const MATH_OPTS = [
  { id: 'math_1', label: '数学一', score: 150, toPayload: () => ({ math_type: 'math_1' }) },
  { id: 'math_2', label: '数学二', score: 150, toPayload: () => ({ math_type: 'math_2' }) },
  { id: 'math_3', label: '数学三', score: 150, toPayload: () => ({ math_type: 'math_3' }) },
  { id: 'no_math', label: '不考数学', score: 0, toPayload: () => ({ math_type: 'no_math' }) },
]

// 专业课（按专业联动）
const SPECIALIZED_OPTIONS: Record<string, SubjectOption[]> = {
  // 08 工学 > 计算机类
  cs: [
    {
      id: 'cs_408', label: '408 计算机学科专业基础', group: 'specialized', required: false, score: 150,
      toPayload: () => ({ unified_exam_code: '408' }),
    },
  ],
  // 07 理学 > 物理学
  physics: [
    {
      id: 'physics_601', label: '601 高等数学（自命题）', group: 'specialized', required: false, score: 150,
      toPayload: () => ({ unified_exam_code: 'physics_601' }),
    },
  ],
  // 02 经济学
  economics: [
    {
      id: 'econ_303', label: '303 数学（三），统考', group: 'specialized', required: false, score: 150,
      toPayload: () => ({ unified_exam_code: 'econ_303' }),
    },
  ],
  // 12 管理学
  management: [
    {
      id: 'mgmt_303', label: '303 数学（三），统考', group: 'specialized', required: false, score: 150,
      toPayload: () => ({ unified_exam_code: 'mgmt_303' }),
    },
  ],
  // 通用（无统考专业课的专业，或显示全部）
  default: [],
}

// ─── 专业门类配置 ─────────────────────────────────────────────────
interface MajorConfig {
  value: string
  label: string
  subLabel: string
  mathDefault: string       // 默认数学选项
  showSpecialized: boolean
}

const MAJOR_CONFIGS: MajorConfig[] = [
  { value: 'cs',          label: '08 工学',        subLabel: '计算机类',          mathDefault: 'math_1', showSpecialized: true },
  { value: 'ee',          label: '08 工学',        subLabel: '电气/电子类',       mathDefault: 'math_1', showSpecialized: false },
  { value: 'me',          label: '08 工学',        subLabel: '机械/土木类',       mathDefault: 'math_1', showSpecialized: false },
  { value: 'physics',     label: '07 理学',        subLabel: '物理学',            mathDefault: 'math_1', showSpecialized: true },
  { value: 'economics',   label: '02 经济学',      subLabel: '',                 mathDefault: 'math_3', showSpecialized: true },
  { value: 'management',  label: '12 管理学',      subLabel: '',                 mathDefault: 'math_3', showSpecialized: true },
  { value: 'law',         label: '03 法学',         subLabel: '',                 mathDefault: 'no_math', showSpecialized: false },
  { value: 'medicine',    label: '10 医学',         subLabel: '',                 mathDefault: 'no_math', showSpecialized: false },
  { value: 'education',   label: '04 教育学',      subLabel: '',                 mathDefault: 'no_math', showSpecialized: false },
  { value: 'literature',  label: '05 文学',         subLabel: '',                 mathDefault: 'no_math', showSpecialized: false },
  { value: 'other',       label: '其他专业',        subLabel: '',                 mathDefault: 'no_math', showSpecialized: false },
]

// ─── 已选科目 ─────────────────────────────────────────────────────
interface SelectedItem {
  id: string; label: string; group: 'public' | 'specialized'; score: number
}

export default function SubjectsPage() {
  const navigate = useNavigate()
  const [backendSubjects, setBackendSubjects] = useState<BackendSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  // 当前选择
  const [majorCategory, setMajorCategory] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(['politics', 'english_1']))
  const [englishType, setEnglishType] = useState('english_1')
  const [mathType, setMathType] = useState('math_1')

  // 日志面板
  const [debugOpen, setDebugOpen] = useState(false)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [logFilter, setLogFilter] = useState<LogLevel | 'all'>('all')

  // 订阅日志
  useEffect(() => {
    return logger.subscribe(newLogs => setLogs(newLogs))
  }, [])

  // ── 加载后端科目 ──────────────────────────────────────────────
  useEffect(() => {
    logger.info('SubjectsPage', '页面初始化开始')
    
    const saved = localStorage.getItem('kaoyan_subject_selection')
    if (saved) {
      try {
        const p = JSON.parse(saved)
        logger.info('SubjectsPage', '从本地存储恢复选择', p)
        setMajorCategory(p.major_category || '')
        setEnglishType(p.english_type || 'english_1')
        setMathType(p.math_type || 'math_1')
        // 重建 selectedIds
        const ids = new Set<string>(['politics'])
        if (p.english_type) ids.add(p.english_type)
        if (p.math_type && p.math_type !== 'no_math') ids.add(p.math_type)
        if (p.unified_exam_code) ids.add(p.unified_exam_code)
        setSelectedIds(ids)
      } catch (e) {
        logger.error('SubjectsPage', '解析本地存储失败', e as Error)
      }
    }

    api.get('/subjects')
      .then(res => {
        const raw: any[] = res.data?.data ?? res.data ?? []
        logger.info('SubjectsPage', '加载后端科目成功', { count: raw.length, subjects: raw.map(s => s.code || s.name) })
        setBackendSubjects(raw)
      })
      .catch(err => {
        logger.error('SubjectsPage', '加载后端科目失败', err)
        setBackendSubjects([])
      })
      .finally(() => {
        logger.info('SubjectsPage', '页面初始化完成', { loading: false })
        setLoading(false)
      })
  }, [])

  // ── 切换专业 → 重置专业课勾选状态 ────────────────────────────
  const handleMajorChange = (val: string) => {
    logger.info('SubjectsPage', '切换专业类型', { from: majorCategory, to: val })
    setMajorCategory(val)
    const mathDefault = MAJOR_CONFIGS.find(m => m.value === val)?.mathDefault ?? 'math_1'
    setMathType(mathDefault)
    const newIds = new Set<string>(['politics', englishType])
    if (mathDefault !== 'no_math') newIds.add(mathDefault)
    setSelectedIds(newIds)
    logger.info('SubjectsPage', '专业切换后重置选择', { major: val, mathDefault, selectedIds: Array.from(newIds) })
  }

  // ── 勾选/取消科目 ─────────────────────────────────────────────
  const toggleSubject = (id: string) => {
    logger.info('SubjectsPage', '切换科目选择', { id, current: Array.from(selectedIds) })
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        // 公共课至少保留政治
        if (id === 'politics') {
          logger.warn('SubjectsPage', '尝试取消政治，已阻止')
          return prev // 不允许取消政治
        }
        next.delete(id)
        if (next.size === 0) next.add('politics') // 至少保留一个
      } else {
        next.add(id)
      }
      logger.info('SubjectsPage', '科目选择变更', { id, action: next.has(id) ? '选中' : '取消', newIds: Array.from(next) })
      return next
    })
  }

  // ── 当前专业的专业课选项 ──────────────────────────────────────
  const majorConfig = MAJOR_CONFIGS.find(m => m.value === majorCategory)
  const specializedOptions = SPECIALIZED_OPTIONS[majorCategory] ?? SPECIALIZED_OPTIONS['default']

  // 后端是否有题库（按 code 匹配）
  const hasBank = (code: string): boolean => {
    return backendSubjects.some(s => s.code === code)
  }

  // ── 已选科目列表 ──────────────────────────────────────────────
  const selectedItems: SelectedItem[] = [
    { id: 'politics', label: '政治', group: 'public' as const, score: 100 },
    { id: englishType, label: englishType === 'english_1' ? '英语一' : '英语二', group: 'public' as const, score: 100 },
    ...(selectedIds.has(mathType) && mathType !== 'no_math'
      ? [{ id: mathType, label: MATH_OPTS.find(m => m.id === mathType)?.label ?? mathType, group: 'public' as const, score: 150 }]
      : []),
    ...specializedOptions
      .filter(o => selectedIds.has(o.id))
      .map(o => ({ id: o.id, label: o.label, group: 'specialized' as SelectedItem['group'], score: o.score })),
  ]

  const totalScore = selectedItems.reduce((s, i) => s + i.score, 0)

  // ── 保存 ─────────────────────────────────────────────────────
  const handleSave = async () => {
    if (selectedItems.length < 1) {
      setError('至少选择 1 个科目')
      return
    }
    setSaving(true)
    setError('')
    setSuccess(false)
    try {
      const payload = {
        politics: true,
        english_type: englishType,
        math_type: mathType,
        major_category: majorCategory,
        major_code: '',
        unified_exam_code: [...specializedOptions.filter(o => selectedIds.has(o.id)).map(o => o.id)].join(','),
        self_defined_exam: '',
      }
      await saveSubjectSelection(payload as any)
      localStorage.setItem('kaoyan_subject_selection', JSON.stringify({
        major_category: majorCategory,
        english_type: englishType,
        math_type: mathType,
        unified_exam_code: payload.unified_exam_code,
      }))
      setSuccess(true)
      setTimeout(() => navigate('/'), 1500)
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAndPractice = () => {
    localStorage.setItem('kaoyan_subject_selection', JSON.stringify({
      major_category: majorCategory,
      english_type: englishType,
      math_type: mathType,
      unified_exam_code: [...specializedOptions.filter(o => selectedIds.has(o.id)).map(o => o.id)].join(','),
    }))
    navigate('/practice')
  }

  // ── 渲染单个科目勾选卡片 ─────────────────────────────────────
  const renderSubjectCard = (option: SubjectOption, checked: boolean) => {
    const inBank = hasBank(option.id)
    const canToggle = option.id !== 'politics'
    return (
      <Card
        key={option.id}
        variant="outlined"
        sx={{
          cursor: canToggle ? 'pointer' : 'default',
          borderColor: checked ? 'primary.main' : 'divider',
          bgcolor: checked ? 'action.selected' : 'background.paper',
          opacity: canToggle || checked ? 1 : 0.7,
          transition: 'all 0.15s',
          '&:hover': canToggle ? { borderColor: 'primary.main', boxShadow: 1 } : {},
        }}
        onClick={() => canToggle && toggleSubject(option.id)}
      >
        <CardContent sx={{ pb: '8px !important', py: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Checkbox
              checked={checked}
              disabled={option.id === 'politics'}
              size="small"
              sx={{ p: 0, mr: 0.5 }}
              onChange={() => canToggle && toggleSubject(option.id)}
            />
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" fontWeight={checked ? 600 : 400}>
                {option.label}
              </Typography>
              {!inBank && (
                <Typography variant="caption" color="warning.main">暂无题库</Typography>
              )}
            </Box>
            <Typography variant="caption" color="text.secondary">{option.score > 0 ? `${option.score}分` : ''}</Typography>
          </Box>
        </CardContent>
      </Card>
    )
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        选择考试科目
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        选择专业类型后，下方将展示可选科目；公共课已默认勾选，支持多选
      </Typography>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>保存成功！</Alert>}
      {loading && <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>}

      <Grid container spacing={3}>
        {/* ── 左侧配置区 ───────────────────────────────────── */}
        <Grid item xs={12} md={8}>

          {/* ① 专业类型 */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              <SchoolIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
              请选择你的专业类型
            </Typography>
            <FormControl fullWidth size="small">
              <InputLabel>专业门类</InputLabel>
              <Select
                value={majorCategory}
                label="专业门类"
                onChange={e => handleMajorChange(e.target.value as string)}
              >
                {MAJOR_CONFIGS.map(m => (
                  <MenuItem key={m.value} value={m.value}>
                    {m.subLabel ? `${m.label} > ${m.subLabel}` : m.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Paper>

          {/* ② 选择要测试的科目（专业选完后显示） */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              <MenuBookIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
              选择要测试的科目
            </Typography>

            {!majorCategory ? (
              <Alert severity="info">请先在上方选择专业类型</Alert>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  至少选择 1 个科目，支持多选（公共课已默认勾选）
                </Typography>

                {/* 公共课 */}
                <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 1 }}>
                  公共课
                </Typography>
                <Grid container spacing={1.5} sx={{ mb: 3 }}>
                  {/* 政治（固定不可取消） */}
                  <Grid item xs={12}>
                    {renderSubjectCard(
                      { id: 'politics', label: '政治（必考）', group: 'public', required: true, score: 100, toPayload: () => ({ politics: true }) },
                      selectedIds.has('politics')
                    )}
                  </Grid>
                  {/* 英语类型 */}
                  <Grid item xs={12}>
                    <Card variant="outlined" sx={{ borderColor: selectedIds.has(englishType) ? 'primary.main' : 'divider', bgcolor: selectedIds.has(englishType) ? 'action.selected' : 'background.paper' }}>
                      <CardContent sx={{ pb: '8px !important', py: 1.25 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Checkbox
                            checked={selectedIds.has(englishType)}
                            size="small"
                            sx={{ p: 0, mr: 0.5 }}
                            onChange={() => toggleSubject(englishType)}
                          />
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="body2" fontWeight={selectedIds.has(englishType) ? 600 : 400}>英语</Typography>
                          </Box>
                          <FormControl size="small" sx={{ minWidth: 120 }}>
                            <Select
                              value={englishType}
                              displayEmpty
                              disabled={!selectedIds.has(englishType)}
                              onChange={e => {
                                const next = e.target.value as string
                                const prev = englishType
                                setEnglishType(next)
                                setSelectedIds(ids => {
                                  const s = new Set(ids)
                                  s.delete(prev)
                                  s.add(next)
                                  return s
                                })
                              }}
                              sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: '0.875rem' } }}
                            >
                              {ENGLISH_OPTS.map(o => (
                                <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          <Typography variant="caption" color="text.secondary">100分</Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                  {/* 数学 */}
                  <Grid item xs={12}>
                    <Card variant="outlined" sx={{ borderColor: selectedIds.has(mathType) ? 'primary.main' : 'divider', bgcolor: selectedIds.has(mathType) ? 'action.selected' : 'background.paper' }}>
                      <CardContent sx={{ pb: '8px !important', py: 1.25 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Checkbox
                            checked={selectedIds.has(mathType)}
                            size="small"
                            sx={{ p: 0, mr: 0.5 }}
                            onChange={() => toggleSubject(mathType)}
                          />
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="body2" fontWeight={selectedIds.has(mathType) ? 600 : 400}>数学</Typography>
                          </Box>
                          <FormControl size="small" sx={{ minWidth: 140 }}>
                            <Select
                              value={mathType}
                              displayEmpty
                              disabled={!selectedIds.has(mathType)}
                              onChange={e => {
                                const next = e.target.value as string
                                const prev = mathType
                                setMathType(next)
                                setSelectedIds(ids => {
                                  const s = new Set(ids)
                                  s.delete(prev)
                                  if (next !== 'no_math') s.add(next)
                                  return s
                                })
                              }}
                              sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: '0.875rem' } }}
                            >
                              {MATH_OPTS.map(o => (
                                <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          <Typography variant="caption" color="text.secondary">
                            {mathType !== 'no_math' ? '150分' : ''}
                          </Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>

                {/* 专业课 */}
                {specializedOptions.length > 0 && (
                  <>
                    <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 1 }}>
                      专业课
                    </Typography>
                    <Grid container spacing={1.5}>
                      {specializedOptions.map(opt =>
                        <Grid item xs={12} sm={6} key={opt.id}>
                          {renderSubjectCard(opt, selectedIds.has(opt.id))}
                        </Grid>
                      )}
                    </Grid>
                  </>
                )}

                {/* 无专业课的专业 */}
                {specializedOptions.length === 0 && majorCategory && (
                  <Alert severity="info" sx={{ mt: 1 }}>
                    该专业暂无统考专业课，或专业课由招生单位自主命题
                  </Alert>
                )}
              </>
            )}
          </Paper>
        </Grid>

        {/* ── 右侧摘要 ─────────────────────────────────────── */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, position: 'sticky', top: 20 }}>
            <Typography variant="h6" gutterBottom>已选科目</Typography>

            {!majorCategory && (
              <Alert severity="info" sx={{ mb: 2 }}>请先选择专业类型</Alert>
            )}

            <List dense disablePadding>
              {selectedItems.map((item, idx) => (
                <ListItem key={item.id} disablePadding sx={{ py: 0.5 }}>
                  <ListItemIcon sx={{ minWidth: 24 }}>
                    <Typography variant="caption" color="text.disabled">{idx + 1}</Typography>
                  </ListItemIcon>
                  <ListItemIcon sx={{ minWidth: 24 }}>
                    {item.group === 'public'
                      ? <CheckCircleIcon color="primary" fontSize="small" />
                      : <CodeIcon color="secondary" fontSize="small" />}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    secondary={item.score > 0 ? `${item.score}分 / 180分钟` : '不计分'}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                </ListItem>
              ))}
            </List>

            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="body2" color="text.secondary">合计总分</Typography>
              <Typography variant="h6" color="primary">{totalScore} 分</Typography>
            </Box>

            <Button
              variant="contained"
              fullWidth
              sx={{ mt: 2 }}
              onClick={handleSave}
              disabled={saving || !majorCategory}
            >
              {saving ? '保存中...' : '保存并继续'}
            </Button>
            <Button
              variant="outlined"
              fullWidth
              sx={{ mt: 1 }}
              onClick={handleSaveAndPractice}
              disabled={!majorCategory}
            >
              保存并开始练习
            </Button>

            {/* 调试按钮 */}
            <Tooltip title="查看日志">
              <IconButton
                size="small"
                sx={{ mt: 2, color: 'text.secondary' }}
                onClick={() => setDebugOpen(true)}
              >
                <BugReportIcon />
              </IconButton>
            </Tooltip>
          </Paper>
        </Grid>
      </Grid>

      {/* ── 日志调试面板 ───────────────────────────────────── */}
      <Dialog open={debugOpen} onClose={() => setDebugOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6">调试日志</Typography>
            <Stack direction="row" spacing={1}>
              <FormControl size="small" sx={{ minWidth: 100 }}>
                <Select
                  value={logFilter}
                  onChange={e => setLogFilter(e.target.value as LogLevel | 'all')}
                  displayEmpty
                >
                  <MenuItem value="all">全部</MenuItem>
                  <MenuItem value="debug">调试</MenuItem>
                  <MenuItem value="info">信息</MenuItem>
                  <MenuItem value="warn">警告</MenuItem>
                  <MenuItem value="error">错误</MenuItem>
                </Select>
              </FormControl>
              <Tooltip title="导出日志">
                <IconButton size="small" onClick={() => logger.download()}>
                  <DownloadIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="清空日志">
                <IconButton size="small" onClick={() => logger.clear()}>
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          </Box>
        </DialogTitle>
        <DialogContent dividers sx={{ maxHeight: 400, overflow: 'auto' }}>
          <Stack spacing={1}>
            {logs
              .filter(log => logFilter === 'all' || log.level === logFilter)
              .slice(-50)
              .map(log => (
                <Paper key={log.id} variant="outlined" sx={{ p: 1.5, bgcolor: 
                  log.level === 'error' ? 'error.light' :
                  log.level === 'warn' ? 'warning.light' :
                  log.level === 'debug' ? 'grey.100' : 'background.paper'
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <Chip 
                      label={log.level.toUpperCase()} 
                      size="small" 
                      color={
                        log.level === 'error' ? 'error' :
                        log.level === 'warn' ? 'warning' :
                        log.level === 'debug' ? 'default' : 'primary'
                      }
                    />
                    <Typography variant="caption" color="text.secondary">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </Typography>
                    <Typography variant="caption" fontWeight={600}>
                      [{log.tag}]
                    </Typography>
                  </Box>
                  <Typography variant="body2">{log.message}</Typography>
                  {log.data && (
                    <Box component="pre" sx={{ 
                      mt: 0.5, p: 1, bgcolor: 'rgba(0,0,0,0.05)', 
                      borderRadius: 1, fontSize: '0.75rem', overflow: 'auto'
                    }}>
                      {JSON.stringify(log.data, null, 2)}
                    </Box>
                  )}
                </Paper>
              ))}
            {logs.length === 0 && (
              <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                暂无日志
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDebugOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>
    </Container>
  )
}
