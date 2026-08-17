import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Container,
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Chip,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Checkbox,
  LinearProgress,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  TextField,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import CalendarTodayIcon from '@mui/icons-material/CalendarToday'
import TimelineIcon from '@mui/icons-material/Timeline'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'
import {
  StudyPlan,
  WeakPoint,
  DailyTask,
  PlanPhase,
  TaskType,
  generatePlan,
  getActivePlan,
  getWeakPoints,
  completeTask,
  PHASE_CONFIG,
  TASK_TYPE_CONFIG,
} from '../services/studyPlanService'
import { getSubjects } from '../services/subjectService'

function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

// 根据行动等级标签返回对应的配色（用于薄弱点卡片的「需加强/需熟悉」标识）
function actionColor(label?: string): { bg: string; fg: string } {
  if (label && label.includes('重点加强')) return { bg: '#FFEBEE', fg: '#C62828' }
  if (label && label.includes('系统加强')) return { bg: '#FFF3E0', fg: '#EF6C00' }
  if (label && label.includes('熟悉')) return { bg: '#E3F2FD', fg: '#1565C0' }
  return { bg: '#ECEFF1', fg: '#455A64' }
}

export default function StudyPlanPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading] = useState(true)
  const [plan, setPlan] = useState<StudyPlan | null>(null)
  const [weakPoints, setWeakPoints] = useState<WeakPoint[]>([])
  const [selectedPhase, setSelectedPhase] = useState<PlanPhase>('basic')
  const [dailyHours, setDailyHours] = useState<number>(3)
  const [targetScore, setTargetScore] = useState<number>(120)
  const [generateDialog, setGenerateDialog] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 从测试页/首页进入时，记录的「本次测试科目」，用于限定复习方案范围
  const [scopeIds, setScopeIds] = useState<string[] | null>(null)
  const [scopeNames, setScopeNames] = useState<string[]>([])

  useEffect(() => {
    loadPlan()
  }, [])

  // 解析本次测试科目名称，用于范围提示
  useEffect(() => {
    if (!scopeIds || scopeIds.length === 0) return
    getSubjects()
      .then((subs: any[]) => {
        const m: Record<string, string> = {}
        subs.forEach((s: any) => { m[s.id] = s.name })
        setScopeNames(scopeIds.map(id => m[id] || id))
      })
      .catch(() => setScopeNames(scopeIds.map(id => id)))
  }, [scopeIds])

  const loadPlan = async () => {
    setLoading(true)
    setError(null)
    try {
      // 从测试结果页/首页进入：按本次所测科目生成复学方案（始终按限定科目生成，避免混入其他科目）
      const scopedIds: string[] | undefined = (location.state as any)?.subjectIds
      if (scopedIds && scopedIds.length > 0) {
        setScopeIds(scopedIds)
        const start = new Date().toISOString().slice(0, 10)
        const totalDays = PHASE_CONFIG['basic'].days
        const created = await generatePlan({
          subject_ids: scopedIds,
          start_date: start,
          end_date: addDays(start, totalDays - 1),
          phase: 'basic',
          daily_hours: dailyHours,
          target_score: targetScore,
        })
        setPlan(created)
        setWeakPoints(
          created.weak_points && created.weak_points.length > 0
            ? created.weak_points
            : (await getWeakPoints()),
        )
        return
      }
      const [active, wps] = await Promise.all([getActivePlan(), getWeakPoints()])
      setPlan(active)
      setWeakPoints(wps || [])
    } catch (e: any) {
      setError(e?.response?.data?.detail || '加载学习计划失败')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenGenerate = async () => {
    setGenerateDialog(true)
  }

  const handleGeneratePlan = async () => {
    setGenerating(true)
    setError(null)
    try {
      const start = new Date().toISOString().slice(0, 10)
      const totalDays = PHASE_CONFIG[selectedPhase].days
      const params: any = {
        start_date: start,
        end_date: addDays(start, totalDays - 1),
        phase: selectedPhase,
        daily_hours: dailyHours,
        target_score: targetScore,
      }
      // 若处于「本次测试科目」限定范围，重新生成仍只针对这些科目
      if (scopeIds && scopeIds.length > 0) params.subject_ids = scopeIds
      const created = await generatePlan(params)
      setPlan(created)
      if (created.weak_points && created.weak_points.length > 0) {
        setWeakPoints(created.weak_points)
      } else {
        const wps = await getWeakPoints()
        setWeakPoints(wps || [])
      }
      setGenerateDialog(false)
    } catch (e: any) {
      setError(e?.response?.data?.detail || '生成计划失败')
    } finally {
      setGenerating(false)
    }
  }

  const toggleTask = async (taskId: string) => {
    if (!plan) return
    try {
      await completeTask(plan.id, taskId)
    } catch {
      /* 失败时仍做乐观更新 */
    }
    setPlan((prev) => {
      if (!prev) return prev
      const tasks: DailyTask[] = prev.daily_tasks.map((t) =>
        t.id === taskId ? { ...t, status: 'completed' } : t
      )
      const completedCount = tasks.filter((t) => t.status === 'completed').length
      return {
        ...prev,
        daily_tasks: tasks,
        completed_days: completedCount,
        progress: prev.total_days ? (completedCount / prev.total_days) * 100 : 0,
      }
    })
  }

  // 真实进度趋势：按天累计已完成任务
  const progressData = useMemo(() => {
    if (!plan) return []
    const data: { day: string; 进度: number }[] = []
    let c = 0
    for (let d = 1; d <= plan.total_days; d++) {
      if (plan.daily_tasks.some((t) => t.day_index === d && t.status === 'completed')) c++
      data.push({ day: `第${d}天`, 进度: Math.round((c / plan.total_days) * 100) })
    }
    return data
  }, [plan])

  // 薄弱点图表数据
  const weakPointData = weakPoints.map((wp) => ({
    name: wp.kp_name,
    正确率: Math.round(wp.accuracy * 100),
    优先级: wp.priority_score,
  }))

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography align="center" sx={{ mt: 2 }}>加载学习计划中...</Typography>
      </Container>
    )
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          学习计划
        </Typography>
        <Button variant="contained" onClick={handleOpenGenerate}>
          生成学习计划
        </Button>
      </Box>

      {scopeIds && scopeIds.length > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          📚 仅展示本次测试科目（{scopeNames.length > 0 ? scopeNames.join('、') : `${scopeIds.length} 科`}）的复习方案
        </Alert>
      )}

      {!plan ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <TimelineIcon color="disabled" sx={{ fontSize: 48, mb: 2 }} />
          <Typography variant="h6" gutterBottom>还没有学习计划</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            完成一次测试后，系统会基于你的薄弱点自动生成个性化复习方案；也可以现在直接生成一个。
          </Typography>
          <Button variant="contained" onClick={handleOpenGenerate}>生成我的第一个计划</Button>
        </Paper>
      ) : (
        <Grid container spacing={3}>
          {/* 计划概览 */}
          <Grid item xs={12} md={4}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                  <TimelineIcon color="primary" />
                  <Typography variant="h6">{plan.phase_name}</Typography>
                </Box>

                <Typography variant="h3" color="primary" sx={{ fontWeight: 'bold' }}>
                  {plan.completed_days} / {plan.total_days}
                </Typography>
                <Typography variant="body2" color="text.secondary">天已完成</Typography>

                <LinearProgress
                  variant="determinate"
                  value={plan.progress || 0}
                  sx={{ mt: 2, height: 10, borderRadius: 1 }}
                />
                <Typography variant="body2" sx={{ mt: 1 }}>
                  总体进度：{(plan.progress || 0).toFixed(1)}%
                </Typography>

                <Divider sx={{ my: 2 }} />

                <Typography variant="body2" color="text.secondary">
                  目标分数：{plan.target_score} 分
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* 薄弱知识点 */}
          <Grid item xs={12} md={8}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                  <TrendingUpIcon color="primary" />
                  <Typography variant="h6">薄弱知识点</Typography>
                </Box>

                {weakPoints.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    暂无薄弱点数据，完成测试后将自动识别。
                  </Typography>
                ) : (
                  <Grid container spacing={2}>
                    {weakPoints.map((wp, index) => {
                      const ac = actionColor(wp.action_label)
                      return (
                      <Grid item xs={12} sm={4} key={wp.kp_id || index}>
                        <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                          <Chip label={`#${index + 1}`} size="small" color="error" sx={{ mb: 1 }} />
                          <Typography variant="subtitle1" fontWeight="bold">{wp.kp_name}</Typography>
                          <Chip
                            label={wp.action_label || '需巩固'}
                            size="small"
                            sx={{ mt: 0.5, bgcolor: ac.bg, color: ac.fg, fontWeight: 'bold' }}
                          />
                          <Typography variant="h6" color="error.main" sx={{ mt: 0.5 }}>
                            {(wp.accuracy * 100).toFixed(0)}%
                          </Typography>
                          <Typography variant="caption" color="text.secondary">正确率</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                            {wp.diagnosis}
                          </Typography>
                          {wp.recommendation && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ mt: 1, display: 'block', textAlign: 'left', lineHeight: 1.5 }}
                            >
                              📌 {wp.recommendation}
                            </Typography>
                          )}
                        </Paper>
                      </Grid>
                      )
                    })}
                  </Grid>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* 进度图表 */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>学习进度趋势</Typography>
                <Box sx={{ height: 250 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={progressData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="day" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Line type="monotone" dataKey="进度" stroke="#1976d2" strokeWidth={2} dot={{ fill: '#1976d2' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* 知识点掌握情况 */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>薄弱点优先级</Typography>
                <Box sx={{ height: 250 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weakPointData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" />
                      <YAxis dataKey="name" type="category" width={80} />
                      <Tooltip />
                      <Bar dataKey="优先级" fill="#f44336" />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* 里程碑 */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                  <EmojiEventsIcon color="primary" />
                  <Typography variant="h6">里程碑节点</Typography>
                </Box>

                <Stepper activeStep={plan.completed_days || 0} alternativeLabel>
                  {(plan.milestones && plan.milestones.length > 0
                    ? plan.milestones
                    : [{ day: plan.total_days, name: '计划结束', description: '完成全部复习任务' }]
                  ).map((milestone, index) => (
                    <Step key={milestone.day} completed={milestone.day <= plan.completed_days}>
                      <StepLabel>
                        <Typography variant="body2" fontWeight="bold">{milestone.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          第 {milestone.day} 天
                        </Typography>
                      </StepLabel>
                    </Step>
                  ))}
                </Stepper>
              </CardContent>
            </Card>
          </Grid>

          {/* 每日任务 */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CalendarTodayIcon color="primary" />
                    <Typography variant="h6">每日任务</Typography>
                  </Box>
                </Box>

                <List>
                  {plan.daily_tasks.slice(0, 10).map((task) => (
                    <ListItem
                      key={task.id}
                      sx={{
                        bgcolor: task.status === 'completed' ? 'action.disabledBackground' : 'background.paper',
                        mb: 1,
                        borderRadius: 1,
                      }}
                    >
                      <ListItemIcon>
                        <Checkbox
                          checked={task.status === 'completed'}
                          onChange={() => toggleTask(task.id)}
                          icon={<RadioButtonUncheckedIcon />}
                          checkedIcon={<CheckCircleIcon color="primary" />}
                        />
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Chip
                              label={TASK_TYPE_CONFIG[task.type as TaskType]?.label || task.type}
                              size="small"
                              sx={{
                                bgcolor: task.status === 'completed' ? 'success.light' : 'primary.light',
                                color: task.status === 'completed' ? 'success.dark' : 'primary.dark',
                              }}
                            />
                            <Typography
                              variant="body1"
                              sx={{
                                textDecoration: task.status === 'completed' ? 'line-through' : 'none',
                                color: task.status === 'completed' ? 'text.disabled' : 'text.primary',
                              }}
                            >
                              {task.description}
                            </Typography>
                          </Box>
                        }
                        secondary={`第 ${task.day_index} 天 · ${task.hours} 小时`}
                      />
                    </ListItem>
                  ))}
                </List>

                {plan.daily_tasks.length > 10 && (
                  <Button fullWidth sx={{ mt: 2 }}>
                    查看全部 {plan.daily_tasks.length} 个任务
                  </Button>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* 操作按钮 */}
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center' }}>
              <Button variant="contained" size="large" onClick={() => navigate('/practice')}>
                开始今日练习
              </Button>
              <Button variant="outlined" size="large" onClick={() => navigate('/')}>
                返回首页
              </Button>
            </Box>
          </Grid>
        </Grid>
      )}

      {/* 生成计划对话框 */}
      <Dialog open={generateDialog} onClose={() => setGenerateDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>生成新的学习计划</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            基于你的测试结果，生成个性化复习方案（科目自动确定：优先延续当前计划，否则依据测试最多的科目）。
          </Typography>

          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>复习阶段</InputLabel>
            <Select
              value={selectedPhase}
              label="复习阶段"
              onChange={(e) => setSelectedPhase(e.target.value as PlanPhase)}
            >
              {(Object.keys(PHASE_CONFIG) as PlanPhase[]).map((p) => (
                <MenuItem key={p} value={p}>
                  {PHASE_CONFIG[p].name}（{PHASE_CONFIG[p].days}天）
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            fullWidth
            label="每日学习时长（小时）"
            type="number"
            value={dailyHours}
            onChange={(e) => setDailyHours(Number(e.target.value))}
            inputProps={{ min: 1, max: 8 }}
            sx={{ mb: 2 }}
          />

          <TextField
            fullWidth
            label="目标分数"
            type="number"
            value={targetScore}
            onChange={(e) => setTargetScore(Number(e.target.value))}
            inputProps={{ min: 60, max: 150 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGenerateDialog(false)}>取消</Button>
          <Button onClick={handleGeneratePlan} variant="contained" disabled={generating}>
            {generating ? '生成中...' : '生成计划'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  )
}
