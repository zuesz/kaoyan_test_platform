import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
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
  ListItemSecondaryAction,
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

interface StudyPlan {
  id: string
  phase: string
  phase_name: string
  total_days: number
  completed_days: number
  target_score: number
  weak_points: WeakPoint[]
  daily_tasks: Task[]
  milestones: Milestone[]
  progress: number
}

interface WeakPoint {
  kp_id: string
  kp_name: string
  accuracy: number
  priority_score: number
  diagnosis: string
}

interface Task {
  id: string
  day_index: number
  type: string
  description: string
  hours: number
  knowledge_point_name?: string
  status: string
}

interface Milestone {
  day: number
  name: string
  description: string
  completed: boolean
}

const PHASES = [
  { key: 'foundation', label: '基础阶段', days: 30, color: '#4CAF50' },
  { key: 'reinforce', label: '强化阶段', days: 40, color: '#2196F3' },
  { key: 'sprint', label: '冲刺阶段', days: 20, color: '#FF9800' },
]

const TASK_TYPES: Record<string, { label: string; icon: string }> = {
  'review': { label: '知识点复习', icon: '📚' },
  'practice': { label: '习题练习', icon: '✏️' },
  'error_review': { label: '错题回顾', icon: '🔄' },
  'mock_test': { label: '模拟测试', icon: '📝' },
}

export default function StudyPlanPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [plan, setPlan] = useState<StudyPlan | null>(null)
  const [selectedPhase, setSelectedPhase] = useState('foundation')
  const [generateDialog, setGenerateDialog] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    loadPlan()
  }, [])

  const loadPlan = async () => {
    setLoading(true)
    await new Promise(resolve => setTimeout(resolve, 800))
    
    // 模拟学习计划数据
    setPlan({
      id: 'plan-1',
      phase: 'foundation',
      phase_name: '基础阶段',
      total_days: 30,
      completed_days: 5,
      target_score: 120,
      progress: 16.7,
      weak_points: [
        { kp_id: '1', kp_name: '极限', accuracy: 0.5, priority_score: 85, diagnosis: '基础薄弱，需要加强练习' },
        { kp_id: '2', kp_name: '微分方程', accuracy: 0.6, priority_score: 75, diagnosis: '部分掌握，需要巩固' },
        { kp_id: '3', kp_name: '线性代数', accuracy: 0.75, priority_score: 60, diagnosis: '基础较好' },
      ],
      milestones: [
        { day: 7, name: '第一周完成', description: '完成基础知识梳理', completed: false },
        { day: 15, name: '第二周完成', description: '完成第一轮全面复习', completed: false },
        { day: 30, name: '基础阶段结束', description: '进行阶段性测试', completed: false },
      ],
      daily_tasks: Array.from({ length: 30 }, (_, i) => ({
        id: `task-${i + 1}`,
        day_index: i + 1,
        type: ['review', 'practice', 'error_review'][i % 3],
        description: `第 ${i + 1} 天学习任务`,
        hours: 3,
        status: i < 5 ? 'completed' : i === 5 ? 'in_progress' : 'pending',
      })),
    })
    
    setLoading(false)
  }

  const handleGeneratePlan = async () => {
    setGenerating(true)
    await new Promise(resolve => setTimeout(resolve, 2000))
    
    await loadPlan()
    setGenerateDialog(false)
    setGenerating(false)
  }

  const toggleTask = async (taskId: string) => {
    // TODO: 调用 API 更新任务状态
    setPlan(prev => {
      if (!prev) return prev
      const tasks = prev.daily_tasks.map(t => {
        if (t.id === taskId) {
          return { ...t, status: t.status === 'completed' ? 'pending' : 'completed' }
        }
        return t
      })
      const completedCount = tasks.filter(t => t.status === 'completed').length
      return {
        ...prev,
        daily_tasks: tasks,
        completed_days: completedCount,
        progress: (completedCount / prev.total_days) * 100,
      }
    })
  }

  // 进度数据
  const progressData = [
    { day: '第1天', 进度: 3 },
    { day: '第5天', 进度: 16 },
    { day: '第10天', 进度: 33 },
    { day: '第15天', 进度: 50 },
    { day: '第20天', 进度: 66 },
    { day: '第25天', 进度: 83 },
    { day: '第30天', 进度: 100 },
  ]

  // 薄弱点数据
  const weakPointData = plan?.weak_points.map(wp => ({
    name: wp.kp_name,
    正确率: Math.round(wp.accuracy * 100),
    优先级: wp.priority_score,
  })) || []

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
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          学习计划
        </Typography>
        <Button 
          variant="contained" 
          onClick={() => setGenerateDialog(true)}
        >
          重新生成计划
        </Button>
      </Box>

      <Grid container spacing={3}>
        {/* 计划概览 */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <TimelineIcon color="primary" />
                <Typography variant="h6">
                  {plan?.phase_name}
                </Typography>
              </Box>
              
              <Typography variant="h3" color="primary" sx={{ fontWeight: 'bold' }}>
                {plan?.completed_days} / {plan?.total_days}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                天已完成
              </Typography>
              
              <LinearProgress 
                variant="determinate" 
                value={plan?.progress || 0} 
                sx={{ mt: 2, height: 10, borderRadius: 1 }} 
              />
              <Typography variant="body2" sx={{ mt: 1 }}>
                总体进度：{(plan?.progress || 0).toFixed(1)}%
              </Typography>
              
              <Divider sx={{ my: 2 }} />
              
              <Typography variant="body2" color="text.secondary">
                目标分数：{plan?.target_score} 分
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* 薄弱点分析 */}
        <Grid item xs={12} md={8}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <TrendingUpIcon color="primary" />
                <Typography variant="h6">
                  薄弱知识点
                </Typography>
              </Box>
              
              <Grid container spacing={2}>
                {plan?.weak_points.map((wp, index) => (
                  <Grid item xs={12} sm={4} key={wp.kp_id}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Chip 
                        label={`#${index + 1}`} 
                        size="small" 
                        color="error"
                        sx={{ mb: 1 }}
                      />
                      <Typography variant="subtitle1" fontWeight="bold">
                        {wp.kp_name}
                      </Typography>
                      <Typography variant="h6" color="error.main">
                        {(wp.accuracy * 100).toFixed(0)}%
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        正确率
                      </Typography>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* 进度图表 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                学习进度趋势
              </Typography>
              <Box sx={{ height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={progressData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="day" />
                    <YAxis />
                    <Tooltip />
                    <Line 
                      type="monotone" 
                      dataKey="进度" 
                      stroke="#1976d2" 
                      strokeWidth={2}
                      dot={{ fill: '#1976d2' }}
                    />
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
              <Typography variant="h6" gutterBottom>
                薄弱点优先级
              </Typography>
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
                <Typography variant="h6">
                  里程碑节点
                </Typography>
              </Box>
              
              <Stepper activeStep={plan?.completed_days || 0} alternativeLabel>
                {plan?.milestones.map((milestone, index) => (
                  <Step key={milestone.day} completed={milestone.completed}>
                    <StepLabel>
                      <Typography variant="body2" fontWeight="bold">
                        {milestone.name}
                      </Typography>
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
                  <Typography variant="h6">
                    每日任务
                  </Typography>
                </Box>
                
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>阶段筛选</InputLabel>
                  <Select
                    value={selectedPhase}
                    label="阶段筛选"
                    onChange={(e) => setSelectedPhase(e.target.value)}
                  >
                    {PHASES.map(phase => (
                      <MenuItem key={phase.key} value={phase.key}>
                        {phase.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
              
              <List>
                {plan?.daily_tasks.slice(0, 10).map((task) => (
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
                            label={TASK_TYPES[task.type]?.label || task.type} 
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
              
              {plan && plan.daily_tasks.length > 10 && (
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
            <Button
              variant="contained"
              size="large"
              onClick={() => navigate('/practice')}
            >
              开始今日练习
            </Button>
            <Button
              variant="outlined"
              size="large"
              onClick={() => navigate('/')}
            >
              返回首页
            </Button>
          </Box>
        </Grid>
      </Grid>

      {/* 生成计划对话框 */}
      <Dialog open={generateDialog} onClose={() => setGenerateDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>生成新的学习计划</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            基于您的最新测试结果，重新生成个性化学习计划
          </Typography>
          
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>复习阶段</InputLabel>
            <Select defaultValue="foundation" label="复习阶段">
              {PHASES.map(phase => (
                <MenuItem key={phase.key} value={phase.key}>
                  {phase.label}（{phase.days}天）
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          
          <TextField
            fullWidth
            label="每日学习时长（小时）"
            type="number"
            defaultValue={3}
            inputProps={{ min: 1, max: 8 }}
            sx={{ mb: 2 }}
          />
          
          <TextField
            fullWidth
            label="目标分数"
            type="number"
            defaultValue={120}
            inputProps={{ min: 60, max: 150 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGenerateDialog(false)}>取消</Button>
          <Button 
            onClick={handleGeneratePlan} 
            variant="contained"
            disabled={generating}
          >
            {generating ? '生成中...' : '生成计划'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  )
}
