import { useState, useEffect } from 'react'
import {
  Container,
  Box,
  Typography,
  Paper,
  Card,
  CardContent,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  Tab,
  Tabs,
  Alert,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  InputLabel,
  FormControl,
  IconButton,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useSnackbar } from 'notistack'
import {
  getAdminStats,
  getAdminUsers,
  getAdminQuestions,
  getAdminSubjects,
  seedQuestions,
  AdminStats,
  AdminUser,
  AdminQuestion,
  AdminSubject,
} from '../services/adminService'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props
  return (
    <div hidden={value !== index} {...other}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  )
}

export default function AdminPage() {
  const navigate = useNavigate()
  const { enqueueSnackbar } = useSnackbar()
  const [tab, setTab] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Stats
  const [stats, setStats] = useState<AdminStats | null>(null)

  // Users
  const [users, setUsers] = useState<AdminUser[]>([])

  // Questions
  const [questions, setQuestions] = useState<AdminQuestion[]>([])
  const [subjects, setSubjects] = useState<AdminSubject[]>([])

  // Seed dialog
  const [seedOpen, setSeedOpen] = useState(false)
  const [seeding, setSeeding] = useState(false)

  // Check admin role
  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null
  const isAdmin = user?.role === 'ADMIN'

  useEffect(() => {
    if (!isAdmin) {
      navigate('/')
      return
    }
    loadData()
  }, [isAdmin])

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [statsData, usersData, questionsData, subjectsData] = await Promise.all([
        getAdminStats(),
        getAdminUsers(),
        getAdminQuestions(0, 1000),
        getAdminSubjects(),
      ])
      setStats(statsData)
      setUsers(usersData)
      setQuestions(questionsData)
      setSubjects(subjectsData)
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSeed = async () => {
    setSeeding(true)
    try {
      const result = await seedQuestions()
      enqueueSnackbar(`已创建 ${result.created} 道种子题目`, { variant: 'success' })
      setSeedOpen(false)
      loadData()
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '种子数据失败', { variant: 'error' })
    } finally {
      setSeeding(false)
    }
  }

  const getDifficultyColor = (d: string) => {
    const diff = d?.toLowerCase()
    if (diff === 'easy') return 'success'
    if (diff === 'medium') return 'warning'
    if (diff === 'hard') return 'error'
    return 'default'
  }

  const getTypeLabel = (t: string) => {
    const m = t?.toUpperCase()
    if (m === 'SINGLE_CHOICE') return '单选题'
    if (m === 'MULTIPLE_CHOICE') return '多选题'
    if (m === 'TRUE_FALSE') return '判断题'
    if (m === 'BLANK_FILL') return '填空题'
    return t || '未知'
  }

  if (!isAdmin) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">需要管理员权限</Alert>
      </Container>
    )
  }

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography align="center" sx={{ mt: 2 }}>
          加载管理数据中...
        </Typography>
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
          后台管理
        </Typography>
        <Button variant="outlined" onClick={loadData}>
          刷新
        </Button>
      </Box>

      {/* 统计卡片 */}
      {stats && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={2}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h4" color="primary">
                  {stats.total_users}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  用户
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} md={2}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h4" color="secondary">
                  {stats.total_questions}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  题目
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} md={2}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h4" color="success.main">
                  {stats.total_subjects}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  科目
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} md={2}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h4" color="warning.main">
                  {stats.total_sessions}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  测试
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} md={2}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h4" color="info.main">
                  {stats.total_plans}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  计划
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} md={2}>
            <Card sx={{ height: '100%', display: 'flex', alignItems: 'center' }}>
              <CardContent sx={{ textAlign: 'center', width: '100%' }}>
                <Button variant="contained" size="small" onClick={() => setSeedOpen(true)}>
                  种子数据
                </Button>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Tabs */}
      <Paper sx={{ width: '100%' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="用户管理" />
          <Tab label="题目管理" />
          <Tab label="科目管理" />
        </Tabs>

        {/* 用户管理 */}
        <TabPanel value={tab} index={0}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>邮箱</TableCell>
                  <TableCell>昵称</TableCell>
                  <TableCell>角色</TableCell>
                  <TableCell>注册时间</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell sx={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.id.slice(0, 8)}...
                    </TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell>{u.nickname || '-'}</TableCell>
                    <TableCell>
                      <Chip
                        label={u.role}
                        size="small"
                        color={u.role === 'ADMIN' ? 'primary' : 'default'}
                      />
                    </TableCell>
                    <TableCell>{new Date(u.created_at).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* 题目管理 */}
        <TabPanel value={tab} index={1}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>类型</TableCell>
                  <TableCell>难度</TableCell>
                  <TableCell>内容</TableCell>
                  <TableCell>答案</TableCell>
                  <TableCell>来源</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {questions.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell>
                      <Chip label={getTypeLabel(q.type)} size="small" />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={q.difficulty}
                        size="small"
                        color={getDifficultyColor(q.difficulty) as any}
                      />
                    </TableCell>
                    <TableCell sx={{ maxWidth: 400 }}>
                      {q.content.length > 60 ? q.content.slice(0, 60) + '...' : q.content}
                    </TableCell>
                    <TableCell>{q.answer}</TableCell>
                    <TableCell>{q.source || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* 科目管理 */}
        <TabPanel value={tab} index={2}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>代码</TableCell>
                  <TableCell>名称</TableCell>
                  <TableCell>分类</TableCell>
                  <TableCell>年份</TableCell>
                  <TableCell>总分</TableCell>
                  <TableCell>状态</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {subjects.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.code}</TableCell>
                    <TableCell>{s.name}</TableCell>
                    <TableCell>
                      <Chip label={s.category} size="small" />
                    </TableCell>
                    <TableCell>{s.year}</TableCell>
                    <TableCell>{s.total_score}</TableCell>
                    <TableCell>
                      <Chip
                        label={s.is_active ? '启用' : '禁用'}
                        size="small"
                        color={s.is_active ? 'success' : 'default'}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </Paper>

      {/* 种子数据对话框 */}
      <Dialog open={seedOpen} onClose={() => setSeedOpen(false)}>
        <DialogTitle>生成种子数据</DialogTitle>
        <DialogContent>
          <Typography>
            将创建 3-5 道测试题目，用于开发验证。题目将添加到第一个科目中。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSeedOpen(false)}>取消</Button>
          <Button onClick={handleSeed} disabled={seeding} variant="contained">
            {seeding ? '生成中...' : '确认生成'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  )
}
