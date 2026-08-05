import React from 'react'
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

export default function DashboardPage() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()

  const todayTasks = [
    { id: 1, title: '复习极限知识点', type: 'review', completed: true },
    { id: 2, title: '完成 10 道导数练习题', type: 'practice', completed: true },
    { id: 3, title: '回顾错题本', type: 'error_review', completed: false },
    { id: 4, title: '模拟测试一套', type: 'mock_test', completed: false },
  ]

  const recentTests = [
    { id: 1, title: '高等数学-极限单元测试', date: '2026-08-02', score: 85, total: 100 },
    { id: 2, title: '线性代数-矩阵测试', date: '2026-08-01', score: 72, total: 100 },
    { id: 3, title: '概率论-随机变量', date: '2026-07-31', score: 90, total: 100 },
  ]

  const weakPoints = [
    { name: '极限', accuracy: 55, priority: 85 },
    { name: '微分方程', accuracy: 62, priority: 75 },
    { name: '线性代数', accuracy: 78, priority: 45 },
  ]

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
                    onClick={() => navigate('/practice?mode=MOCK_EXAM')}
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
                    <Chip label="25" size="small" color="error" sx={{ mt: 0.5 }} />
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
                <Chip label={`${todayTasks.filter(t => t.completed).length}/${todayTasks.length}`} color="primary" size="small" />
              </Box>
              <LinearProgress
                variant="determinate"
                value={(todayTasks.filter(t => t.completed).length / todayTasks.length) * 100}
                sx={{ mb: 2 }}
              />
              <List dense>
                {todayTasks.map((task) => (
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
                {recentTests.map((test) => (
                  <ListItem key={test.id} divider>
                    <ListItemIcon>
                      <Avatar sx={{ bgcolor: test.score >= 80 ? 'success.main' : test.score >= 60 ? 'warning.main' : 'error.main' }}>
                        {test.score}
                      </Avatar>
                    </ListItemIcon>
                    <ListItemText
                      primary={test.title}
                      secondary={test.date}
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
                  <Typography variant="h4" color="primary">156</Typography>
                  <Typography variant="caption" color="text.secondary">总题目数</Typography>
                </Box>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="success.main">128</Typography>
                  <Typography variant="caption" color="text.secondary">已掌握</Typography>
                </Box>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="error.main">25</Typography>
                  <Typography variant="caption" color="text.secondary">错题数</Typography>
                </Box>
              </Box>
              <Divider sx={{ my: 2 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">整体正确率</Typography>
                <Typography variant="body2" fontWeight="bold">82%</Typography>
              </Box>
              <LinearProgress variant="determinate" value={82} sx={{ height: 8, borderRadius: 1 }} />
            </CardContent>
          </Card>

          {/* 薄弱知识点 */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <TrendingUpIcon color="warning" sx={{ verticalAlign: 'middle', mr: 1 }} />
                薄弱知识点
              </Typography>
              {weakPoints.map((wp, index) => (
                <Box key={index} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">{wp.name}</Typography>
                    <Typography variant="caption" color={wp.accuracy < 60 ? 'error' : 'text.secondary'}>
                      {wp.accuracy}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={wp.accuracy}
                    color={wp.accuracy < 60 ? 'error' : 'warning'}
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
              <Chip label="政治" sx={{ mr: 1, mb: 1 }} />
              <Chip label="英语（一）" sx={{ mr: 1, mb: 1 }} />
              <Chip label="数学（一）" sx={{ mr: 1, mb: 1 }} />
              <Chip label="408计算机" sx={{ mr: 1, mb: 1 }} />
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
