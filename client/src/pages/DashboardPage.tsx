import React, { useEffect, useState } from 'react'
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Paper,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Chip,
  LinearProgress,
  Avatar,
  Divider,
} from '@mui/material'
import {
  School as SchoolIcon,
  MenuBook as MenuBookIcon,
  Assessment as AssessmentIcon,
  Error as ErrorIcon,
  CalendarToday as CalendarIcon,
  TrendingUp as TrendingUpIcon,
  PlayArrow as PlayIcon,
  Schedule as ScheduleIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import {
  getTodayTasks,
  getRecentTests,
  getWeakPoints,
  getSelectedSubjects,
  getStudyOverview,
  TodayTask,
  RecentTest,
  WeakPoint,
} from '../services/dashboardService'

export default function DashboardPage() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const [loading, setLoading] = useState(false)
  const [todayTasks, setTodayTasks] = useState<TodayTask[]>([])
  const [recentTests, setRecentTests] = useState<RecentTest[]>([])
  const [weakPoints, setWeakPoints] = useState<WeakPoint[]>([])
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([])
  const [dashStats, setDashStats] = useState<any>({})

  useEffect(() => {
    setLoading(true)
    Promise.all([
      getTodayTasks(),
      getRecentTests(5),
      getWeakPoints(),
      getSelectedSubjects(),
      getStudyOverview(),
    ]).then(([tasks, tests, weak, subjects, overview]) => {
      setTodayTasks(tasks)
      setRecentTests(tests)
      setWeakPoints(weak)
      setSelectedSubjects(subjects)
      setDashStats(overview)
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const errCount = (dashStats as any)?.error_count ?? 0
  const accPct = typeof (dashStats as any)?.accuracy === 'number' ? Math.round((dashStats as any).accuracy) : 0
  const totalQs = (dashStats as any)?.total_questions ?? 0
  const mastered = (dashStats as any)?.mastered ?? 0

  // 兼容后端 TodayTask.status='completed'/'pending' 与前端 completed 字段
  const todayTasksFiltered = todayTasks.map(t => ({
    ...t,
    completed: (t as any).status === 'completed' || (t as any).completed === true,
  }))

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {/* 头部 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>
            欢迎回来，{user?.nickname || user?.email?.split('@')[0] || '同学'}！
          </Typography>
          <Typography variant="body1" color="text.secondary">
            距离考研还有 <Chip label="136 天" color="primary" size="small" />，加油！
          </Typography>
        </Box>
        <Button variant="outlined" onClick={logout}>退出登录</Button>
      </Box>

      <Grid container spacing={3}>
        {/* 左侧 - 主要功能 */}
        <Grid item xs={12} md={8}>
          {/* 快速开始 */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <PlayIcon color="primary" sx={{ verticalAlign: 'middle', mr: 1 }} />
                快速开始
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <Button
                    fullWidth
                    variant="contained"
                    size="large"
                    startIcon={<MenuBookIcon />}
                    onClick={() => navigate('/practice')}
                    sx={{ py: 2, flexDirection: 'column', height: '100%' }}
                  >
                    开始练习
                  </Button>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Button
                    fullWidth
                    variant="outlined"
                    size="large"
                    startIcon={<AssessmentIcon />}
                    onClick={() => navigate('/practice', { state: { mode: 'MOCK_EXAM' } })}
                    sx={{ py: 2, flexDirection: 'column', height: '100%' }}
                  >
                    模拟考试
                  </Button>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Button
                    fullWidth
                    variant="outlined"
                    size="large"
                    startIcon={<ErrorIcon color="error" />}
                    onClick={() => navigate('/error-book')}
                    sx={{ py: 2, flexDirection: 'column', height: '100%' }}
                  >
                    错题本
                    <Chip label={String(errCount)} size="small" color="error" sx={{ mt: 0.5 }} />
                  </Button>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Button
                    fullWidth
                    variant="outlined"
                    size="large"
                    startIcon={<CalendarIcon />}
                    onClick={() => navigate('/study-plan')}
                    sx={{ py: 2, flexDirection: 'column', height: '100%' }}
                  >
                    学习计划
                  </Button>
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* 今日任务 */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">
                  <ScheduleIcon color="primary" sx={{ verticalAlign: 'middle', mr: 1 }} />
                  今日任务
                </Typography>
                <Chip label={`${todayTasksFiltered.filter(t => t.completed).length}/${todayTasksFiltered.length}`} color="primary" size="small" />
              </Box>
              <LinearProgress
                variant="determinate"
                value={todayTasksFiltered.length > 0 ? (todayTasksFiltered.filter(t => t.completed).length / todayTasksFiltered.length) * 100 : 0}
                sx={{ mb: 2 }}
              />
              <List dense>
                {todayTasksFiltered.map((task) => (
                  <ListItem key={task.id} divider>
                    <ListItemIcon>
                      <Chip
                        label={task.type === 'review' ? '复习' : task.type === 'practice' ? '练习' : task.type === 'error_review' ? '错题' : '测试'}
                        size="small"
                        color={task.type === 'review' ? 'success' : task.type === 'practice' ? 'primary' : task.type === 'error_review' ? 'error' : 'warning'}
                        variant="outlined"
                      />
                    </ListItemIcon>
                    <ListItemText primary={task.title} />
                    <Chip
                      label={task.completed ? '已完成' : '待完成'}
                      size="small"
                      color={task.completed ? 'success' : 'default'}
                    />
                  </ListItem>
                ))}
              </List>
            </CardContent>
            <CardActions>
              <Button size="small" onClick={() => navigate('/study-plan')}>查看完整计划</Button>
            </CardActions>
          </Card>

          {/* 最近测试 */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <AssessmentIcon color="primary" sx={{ verticalAlign: 'middle', mr: 1 }} />
                最近测试
              </Typography>
              <List dense>
                {recentTests.length === 0 && !loading && (
                  <ListItem><ListItemText primary="暂无测试记录" /></ListItem>
                )}
                {recentTests.map((test: any) => (
                  <ListItem key={test.id} divider>
                    <ListItemIcon>
                      <Avatar sx={{ bgcolor: (test.score || 0) >= 80 ? 'success.main' : (test.score || 0) >= 60 ? 'warning.main' : 'error.main' }}>
                        {test.score ?? '?'}
                      </Avatar>
                    </ListItemIcon>
                    <ListItemText
                      primary={test.title || test.subject || '练习'}
                      secondary={test.date || test.created_at || ''}
                    />
                    <Button size="small" onClick={() => navigate(`/test-result/${test.id}`)}>
                      查看详情
                    </Button>
                  </ListItem>
                ))}
              </List>
            </CardContent>
            <CardActions>
              <Button size="small" onClick={() => navigate('/')}>查看全部历史</Button>
            </CardActions>
          </Card>
        </Grid>

        {/* 右侧 - 统计信息 */}
        <Grid item xs={12} md={4}>
          {/* 学习概览 */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                学习概览
              </Typography>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="primary">{totalQs}</Typography>
                  <Typography variant="caption" color="text.secondary">总题目数</Typography>
                </Box>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="success.main">{mastered}</Typography>
                  <Typography variant="caption" color="text.secondary">已掌握</Typography>
                </Box>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="error.main">{errCount}</Typography>
                  <Typography variant="caption" color="text.secondary">错题数</Typography>
                </Box>
              </Box>
              <Divider sx={{ my: 2 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">整体正确率</Typography>
                <Typography variant="body2" fontWeight="bold">82%</Typography>
              </Box>
              <LinearProgress variant="determinate" value={accPct} sx={{ height: 8, borderRadius: 1 }} />
            </CardContent>
          </Card>

          {/* 薄弱知识点 */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <TrendingUpIcon color="warning" sx={{ verticalAlign: 'middle', mr: 1 }} />
                薄弱知识点
              </Typography>
              {weakPoints.length === 0 && !loading && (
                <Typography variant="body2" color="text.secondary">暂无薄弱知识点</Typography>
              )}
              {weakPoints.map((wp: any, index: number) => (
                <Box key={wp.id || index} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">{wp.name}</Typography>
                    <Typography variant="caption" color={(wp.accuracy || 0) < 60 ? 'error' : 'text.secondary'}>
                      {wp.accuracy ?? 0}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={wp.accuracy || 0}
                    color={(wp.accuracy || 0) < 60 ? 'error' : 'warning'}
                    sx={{ height: 6, borderRadius: 1 }}
                  />
                </Box>
              ))}
            </CardContent>
            <CardActions>
              <Button size="small" onClick={() => navigate('/study-plan')}>查看学习计划</Button>
            </CardActions>
          </Card>

          {/* 科目选择 */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <SchoolIcon color="primary" sx={{ verticalAlign: 'middle', mr: 1 }} />
                考试科目
              </Typography>
              {selectedSubjects.map((s, i) => (
                <Chip key={i} label={s} sx={{ mr: 1, mb: 1 }} />
              ))}
              {selectedSubjects.length === 0 && !loading && (
                <Typography variant="body2" color="text.secondary">未选择科目</Typography>
              )}
            </CardContent>
            <CardActions>
              <Button size="small" onClick={() => navigate('/subjects')}>修改科目</Button>
            </CardActions>
          </Card>
        </Grid>
      </Grid>
    </Container>
  )
}
