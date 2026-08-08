/**
 * 考研测试平台 - 历史记录页面
 * 展示用户的测试历史、练习记录、学习轨迹
 */
import React, { useState, useEffect } from 'react'
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Paper,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  List,
  ListItem,
  ListItemText,
  Divider,
  Tooltip,
  Tabs,
  Tab,
} from '@mui/material'
import {
  History as HistoryIcon,
  Search as SearchIcon,
  FilterList as FilterIcon,
  Download as DownloadIcon,
  Visibility as ViewIcon,
  Delete as DeleteIcon,
  ExpandMore as ExpandMoreIcon,
  Assessment as AssessmentIcon,
  Timeline as TimelineIcon,
  TrendingUp as TrendingUpIcon,
  ShowChart as ChartIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts'
import {
  getTestHistory,
  getHistoryStats,
  getMonthlyStats,
  getKnowledgeMastery,
  getTypeDistribution,
  deleteTestRecord,
  exportHistory,
  TestRecord as ApiTestRecord,
  HistoryStats,
  MonthlyStat as ApiMonthlyStat,
  KnowledgeMastery,
  TypeDistribution,
} from '../services/historyService'

interface TestRecord {
  id: string
  mode: 'PRACTICE' | 'MOCK_EXAM' | 'CHAPTER_TEST'
  subject: string
  question_count: number
  score: number
  total_score: number
  correct_count: number
  total_questions: number
  time_spent: number
  accuracy: number
  created_at: string
  weak_points: string[]
}

interface MonthlyStat {
  month: string
  tests: number
  questions: number
  accuracy: number
  time_spent: number
}

const COLORS = ['#1976d2', '#4caf50', '#ff9800', '#f44336', '#9c27b0', '#00bcd4']

export default function HistoryPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<ApiTestRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterMode, setFilterMode] = useState<string>('all')
  const [tab, setTab] = useState(0)
  const [detailDialog, setDetailDialog] = useState<ApiTestRecord | null>(null)
  const [stats, setStats] = useState<HistoryStats>({
    total_tests: 0,
    total_questions: 0,
    avg_accuracy: 0,
    total_time: 0,
    best_score: 0,
    improvement: 0,
  })
  const [monthlyData, setMonthlyData] = useState<ApiMonthlyStat[]>([])
  const [knowledgeData, setKnowledgeData] = useState<KnowledgeMastery[]>([])
  const [typeData, setTypeData] = useState<TypeDistribution[]>([])

  const loadRecords = async () => {
    setLoading(true)
    try {
      const [recResult, statsResult, monthlyResult, masteryResult, typeResult] = await Promise.all([
        getTestHistory({ page: page + 1, page_size: rowsPerPage, mode: filterMode === 'all' ? undefined : filterMode }),
        getHistoryStats(),
        getMonthlyStats(),
        getKnowledgeMastery(),
        getTypeDistribution(),
      ])
      setRecords(recResult.data)
      setTotal(recResult.total)
      setStats(statsResult)
      setMonthlyData(monthlyResult)
      setKnowledgeData(masteryResult)
      setTypeData(typeResult)
    } catch (error) {
      console.error('加载记录失败:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRecords()
  }, [page, rowsPerPage, filterMode])

  const handleViewDetail = (record: ApiTestRecord) => {
    setDetailDialog(record)
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteTestRecord(id)
      setRecords(prev => prev.filter(r => r.id !== id))
      setTotal(prev => prev - 1)
    } catch (error) {
      console.error('删除记录失败:', error)
    }
  }

  const filteredRecords = records.filter((r: any) => {
    if (filterMode !== 'all' && r.mode !== filterMode) return false
    if (searchKeyword) {
      const sub = (r.subject || r.title || '').toLowerCase()
      if (!sub.includes(searchKeyword.toLowerCase())) return false
    }
    return true
  })

  // 真实数据由 loadRecords 从后端加载

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          <HistoryIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
          学习历史
        </Typography>
        <Button variant="outlined" startIcon={<DownloadIcon />}>
          导出记录
        </Button>
      </Box>

      {/* 标签页 */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab icon={<AssessmentIcon />} label="测试记录" />
          <Tab icon={<ChartIcon />} label="数据分析" />
          <Tab icon={<TimelineIcon />} label="学习轨迹" />
        </Tabs>
      </Paper>

      {/* 测试记录 */}
      {tab === 0 && (
        <>
          {/* 统计卡片 */}
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="primary">{stats.total_tests}</Typography>
                  <Typography variant="body2" color="text.secondary">总测试数</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="primary">{stats.total_questions}</Typography>
                  <Typography variant="body2" color="text.secondary">总题目数</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="success.main">{stats.avg_accuracy}%</Typography>
                  <Typography variant="body2" color="text.secondary">平均正确率</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="warning.main">{Math.floor(stats.total_time / 60)}h</Typography>
                  <Typography variant="body2" color="text.secondary">累计学习</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="info.main">{stats.best_score}</Typography>
                  <Typography variant="body2" color="text.secondary">最高得分</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={2}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Typography variant="h4" color="secondary">+{stats.improvement}%</Typography>
                  <Typography variant="body2" color="text.secondary">本周提升</Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* 筛选 */}
          <Paper sx={{ p: 2, mb: 3 }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="搜索科目..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
                sx={{ width: 250 }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>测试类型</InputLabel>
                <Select
                  value={filterMode}
                  label="测试类型"
                  onChange={(e) => setFilterMode(e.target.value)}
                >
                  <MenuItem value="all">全部</MenuItem>
                  <MenuItem value="PRACTICE">练习</MenuItem>
                  <MenuItem value="MOCK_EXAM">模拟考试</MenuItem>
                  <MenuItem value="CHAPTER_TEST">章节测试</MenuItem>
                </Select>
              </FormControl>
            </Box>
          </Paper>

          {/* 记录列表 */}
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>时间</TableCell>
                  <TableCell>类型</TableCell>
                  <TableCell>科目</TableCell>
                  <TableCell align="center">正确率</TableCell>
                  <TableCell align="center">用时</TableCell>
                  <TableCell align="center">得分</TableCell>
                  <TableCell align="center">操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRecords
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((record) => (
                    <TableRow key={record.id} hover>
                      <TableCell>{new Date(record.created_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <Chip
                          label={getModeLabel(record.mode)}
                          size="small"
                          color={getModeColor(record.mode)}
                        />
                      </TableCell>
                      <TableCell>{record.subject}</TableCell>
                      <TableCell align="center">
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <LinearProgress
                            variant="determinate"
                            value={record.accuracy}
                            sx={{ width: 60, height: 6, borderRadius: 1 }}
                            color={record.accuracy >= 80 ? 'success' : record.accuracy >= 60 ? 'warning' : 'error'}
                          />
                          <Typography variant="body2">{record.accuracy}%</Typography>
                        </Box>
                      </TableCell>
                      <TableCell align="center">{formatTime(record.time_spent)}</TableCell>
                      <TableCell align="center">
                        <Chip
                          label={`${record.score}/${record.total_score}`}
                          size="small"
                          color={record.score / record.total_score >= 0.8 ? 'success' : record.score / record.total_score >= 0.6 ? 'warning' : 'error'}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip title="查看详情">
                          <IconButton size="small" onClick={() => handleViewDetail(record)}>
                            <ViewIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除">
                          <IconButton size="small" color="error" onClick={() => handleDelete(record.id)}>
                            <DeleteIcon />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
            <TablePagination
              rowsPerPageOptions={[10, 25, 50]}
              component="div"
              count={total}
              rowsPerPage={rowsPerPage}
              page={page}
              onPageChange={(_, p) => setPage(p)}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10))
                setPage(0)
              }}
            />
          </TableContainer>
        </>
      )}

      {/* 数据分析 */}
      {tab === 1 && (
        <Grid container spacing={3}>
          {/* 正确率趋势 */}
          <Grid item xs={12} md={8}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>正确率趋势</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis domain={[0, 100]} />
                    <RechartsTooltip />
                    <Legend />
                    <Line type="monotone" dataKey="accuracy" stroke="#1976d2" name="正确率 (%)" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>

          {/* 题型分布 */}
          <Grid item xs={12} md={4}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>题型分布</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={typeData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {typeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>

          {/* 知识点雷达图 */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>知识点掌握度</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart data={knowledgeData}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="subject" />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} />
                    <Radar name="掌握度" dataKey="score" stroke="#1976d2" fill="#1976d2" fillOpacity={0.6} />
                  </RadarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>

          {/* 月度测试数量 */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>月度测试数量</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <RechartsTooltip />
                    <Legend />
                    <Bar dataKey="tests" fill="#4caf50" name="测试次数" />
                    <Bar dataKey="questions" fill="#ff9800" name="题目数量" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* 学习轨迹 */}
      {tab === 2 && (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>学习轨迹</Typography>
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography>2026年8月 (本周)</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <List>
                <ListItem>
                  <ListItemText primary="完成 3 次模拟考试" secondary="平均正确率 82%" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="复习微分方程知识点" secondary="从 55% 提升到 62%" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="新增错题 5 道" secondary="已掌握 2 道" />
                </ListItem>
              </List>
            </AccordionDetails>
          </Accordion>
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography>2026年7月</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <List>
                <ListItem>
                  <ListItemText primary="完成 18 次测试" secondary="平均正确率 75%" />
                </ListItem>
                <ListItem>
                  <ListItemText primary="学习线性代数" secondary="掌握度达到 80%" />
                </ListItem>
              </List>
            </AccordionDetails>
          </Accordion>
        </Paper>
      )}

      {/* 详情对话框 */}
      <Dialog open={!!detailDialog} onClose={() => setDetailDialog(null)} maxWidth="md" fullWidth>
        {detailDialog && (
          <>
            <DialogTitle>
              测试详情
              <Chip
                label={getModeLabel(detailDialog.mode)}
                size="small"
                color={getModeColor(detailDialog.mode)}
                sx={{ ml: 2 }}
              />
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" color="text.secondary">科目</Typography>
                  <Typography variant="body1">{detailDialog.subject}</Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography variant="subtitle2" color="text.secondary">得分</Typography>
                  <Typography variant="h4" color={detailDialog.score / detailDialog.total_score >= 0.8 ? 'success.main' : 'warning.main'}>
                    {detailDialog.score}/{detailDialog.total_score}
                  </Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography variant="subtitle2" color="text.secondary">正确率</Typography>
                  <Typography variant="h4" color={detailDialog.accuracy >= 80 ? 'success.main' : detailDialog.accuracy >= 60 ? 'warning.main' : 'error.main'}>
                    {detailDialog.accuracy}%
                  </Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography variant="subtitle2" color="text.secondary">正确/总题</Typography>
                  <Typography variant="body1">{detailDialog.correct_count}/{detailDialog.total_questions}</Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography variant="subtitle2" color="text.secondary">用时</Typography>
                  <Typography variant="body1">{formatTime(detailDialog.time_spent)}</Typography>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Typography variant="subtitle2" color="text.secondary">时间</Typography>
                  <Typography variant="body1">{new Date(detailDialog.created_at).toLocaleString()}</Typography>
                </Grid>
              </Grid>

              {detailDialog.weak_points.length > 0 && (
                <Box sx={{ mt: 3 }}>
                  <Typography variant="subtitle2" color="text.secondary" gutterBottom>薄弱知识点</Typography>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {detailDialog.weak_points.map((wp, i) => (
                      <Chip key={i} label={wp} color="error" variant="outlined" />
                    ))}
                  </Box>
                </Box>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetailDialog(null)}>关闭</Button>
              <Button variant="contained" onClick={() => navigate(`/test-result/${detailDialog.id}`)}>
                查看完整分析
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Container>
  )
}

// 辅助函数
function getModeLabel(mode: string): string {
  const labels: Record<string, string> = {
    PRACTICE: '练习',
    MOCK_EXAM: '模拟考试',
    CHAPTER_TEST: '章节测试',
  }
  return labels[mode] || mode
}

function getModeColor(mode: string): "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info" {
  const colors: Record<string, "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info"> = {
    PRACTICE: 'primary',
    MOCK_EXAM: 'warning',
    CHAPTER_TEST: 'info',
  }
  return colors[mode] || 'default'
}

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${secs}s`
  return `${secs}s`
}
