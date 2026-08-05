/**
 * 考研测试平台 - 错题本页面
 * 收集用户做错的题目，支持复习和重新练习
 */
import React, { useState, useEffect } from 'react'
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
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Checkbox,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Pagination,
  Tabs,
  Tab,
  Divider,
  Alert,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Badge,
  Tooltip,
} from '@mui/material'
import {
  Error as ErrorIcon,
  CheckCircle as CheckIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  ExpandMore as ExpandMoreIcon,
  Book as BookIcon,
  School as SchoolIcon,
  FilterList as FilterIcon,
  Replay as ReplayIcon,
  Timer as TimerIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'

interface ErrorQuestion {
  id: string
  question_id: string
  question_type: string
  stem: string
  options: { key: string; text: string }[]
  correct_answer: string
  user_answer: string
  analysis: string | null
  difficulty: string
  knowledge_points: string[]
  wrong_count: number
  last_wrong_at: string
  mastered: boolean
}

export default function ErrorBookPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [errorQuestions, setErrorQuestions] = useState<ErrorQuestion[]>([])
  const [selectedQuestion, setSelectedQuestion] = useState<ErrorQuestion | null>(null)
  const [detailDialog, setDetailDialog] = useState(false)
  const [tab, setTab] = useState(0) // 0: 全部, 1: 未掌握, 2: 已掌握
  const [filterDifficulty, setFilterDifficulty] = useState<string>('all')
  const [filterType, setFilterType] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [stats, setStats] = useState({
    total: 0,
    mastered: 0,
    not_mastered: 0,
    review_count: 0,
  })

  useEffect(() => {
    loadErrorQuestions()
  }, [tab, filterDifficulty, filterType, page])

  const loadErrorQuestions = async () => {
    setLoading(true)
    try {
      // TODO: 调用真实 API
      // const response = await api.get('/error-questions', {
      //   params: { page, difficulty: filterDifficulty, type: filterType, mastered: tab === 1 ? false : tab === 2 ? true : undefined }
      // })
      
      // 模拟数据
      await new Promise(resolve => setTimeout(resolve, 500))
      setErrorQuestions(mockErrorQuestions)
      setStats({
        total: 25,
        mastered: 8,
        not_mastered: 17,
        review_count: 3,
      })
      setTotalPages(3)
    } catch (error) {
      console.error('加载错题失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleQuestionClick = (question: ErrorQuestion) => {
    setSelectedQuestion(question)
    setDetailDialog(true)
  }

  const handleMarkMastered = async (questionId: string, mastered: boolean) => {
    // TODO: 调用 API 更新状态
    setErrorQuestions(prev =>
      prev.map(q => q.id === questionId ? { ...q, mastered } : q)
    )
    // 更新统计数据
    setStats(prev => ({
      ...prev,
      mastered: mastered ? prev.mastered + 1 : prev.mastered - 1,
      not_mastered: mastered ? prev.not_mastered - 1 : prev.not_mastered + 1,
    }))
  }

  const handleDeleteQuestion = async (questionId: string) => {
    // TODO: 调用 API 删除
    setErrorQuestions(prev => prev.filter(q => q.id !== questionId))
    setStats(prev => ({ ...prev, total: prev.total - 1 }))
    if (detailDialog) {
      setDetailDialog(false)
      setSelectedQuestion(null)
    }
  }

  const handlePracticeAgain = (question: ErrorQuestion) => {
    navigate(`/practice?relearn=${question.question_id}`)
    setDetailDialog(false)
  }

  // 过滤题目
  const filteredQuestions = errorQuestions.filter(q => {
    if (tab === 1 && q.mastered) return false
    if (tab === 2 && !q.mastered) return false
    if (filterDifficulty !== 'all' && q.difficulty !== filterDifficulty) return false
    if (filterType !== 'all' && q.question_type !== filterType) return false
    return true
  })

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          错题本
        </Typography>
        <Button
          variant="contained"
          startIcon={<RefreshIcon />}
          onClick={loadErrorQuestions}
        >
          刷新
        </Button>
      </Box>

      {/* 统计卡片 */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <ErrorIcon color="error" sx={{ fontSize: 40 }} />
              <Typography variant="h4" sx={{ mt: 1 }}>{stats.total}</Typography>
              <Typography variant="body2" color="text.secondary">错题总数</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <SchoolIcon color="warning" sx={{ fontSize: 40 }} />
              <Typography variant="h4" sx={{ mt: 1 }}>{stats.not_mastered}</Typography>
              <Typography variant="body2" color="text.secondary">未掌握</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <CheckIcon color="success" sx={{ fontSize: 40 }} />
              <Typography variant="h4" sx={{ mt: 1 }}>{stats.mastered}</Typography>
              <Typography variant="body2" color="text.secondary">已掌握</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <TimerIcon color="primary" sx={{ fontSize: 40 }} />
              <Typography variant="h4" sx={{ mt: 1 }}>{stats.review_count}</Typography>
              <Typography variant="body2" color="text.secondary">待复习</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* 筛选和标签 */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => { setTab(v); setPage(1) }}>
          <Tab label={`全部 (${stats.total})`} />
          <Tab label={`未掌握 (${stats.not_mastered})`} />
          <Tab label={`已掌握 (${stats.mastered})`} />
        </Tabs>
        <Divider />
        <Box sx={{ p: 2, display: 'flex', gap: 2 }}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>难度</InputLabel>
            <Select
              value={filterDifficulty}
              label="难度"
              onChange={(e) => { setFilterDifficulty(e.target.value); setPage(1) }}
            >
              <MenuItem value="all">全部</MenuItem>
              <MenuItem value="easy">简单</MenuItem>
              <MenuItem value="medium">中等</MenuItem>
              <MenuItem value="hard">困难</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>题型</InputLabel>
            <Select
              value={filterType}
              label="题型"
              onChange={(e) => { setFilterType(e.target.value); setPage(1) }}
            >
              <MenuItem value="all">全部</MenuItem>
              <MenuItem value="choice">单选题</MenuItem>
              <MenuItem value="multi_choice">多选题</MenuItem>
              <MenuItem value="true_false">判断题</MenuItem>
              <MenuItem value="fill_blank">填空题</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Paper>

      {/* 错题列表 */}
      {loading ? (
        <LinearProgress />
      ) : (
        <>
          <List>
            {filteredQuestions.map((question) => (
              <Paper key={question.id} sx={{ mb: 2 }}>
                <ListItem
                  secondaryAction={
                    <Box>
                      <Tooltip title={question.mastered ? "标记为未掌握" : "标记为已掌握"}>
                        <IconButton onClick={() => handleMarkMastered(question.id, !question.mastered)}>
                          {question.mastered ? <ErrorIcon color="disabled" /> : <CheckIcon color="success" />}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="删除">
                        <IconButton onClick={() => handleDeleteQuestion(question.id)}>
                          <DeleteIcon color="error" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  }
                >
                  <ListItemIcon>
                    <Chip
                      label={question.mastered ? '已掌握' : '未掌握'}
                      size="small"
                      color={question.mastered ? 'success' : 'error'}
                    />
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography
                          variant="body1"
                          sx={{ cursor: 'pointer', flex: 1 }}
                          onClick={() => handleQuestionClick(question)}
                        >
                          {question.stem.length > 80 ? question.stem.slice(0, 80) + '...' : question.stem}
                        </Typography>
                      </Box>
                    }
                    secondary={
                      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                        <Chip label={getTypeLabel(question.question_type)} size="small" />
                        <Chip
                          label={getDifficultyLabel(question.difficulty)}
                          size="small"
                          color={getDifficultyColor(question.difficulty)}
                        />
                        <Typography variant="caption" color="text.secondary">
                          错误 {question.wrong_count} 次
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          最近 {formatTime(question.last_wrong_at)}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItem>
              </Paper>
            ))}
          </List>

          {filteredQuestions.length === 0 && (
            <Alert severity="info">
              {tab === 0 ? '暂无错题记录，继续保持！' : tab === 1 ? '所有错题都已掌握！' : '没有已掌握的题目'}
            </Alert>
          )}

          {/* 分页 */}
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <Pagination
                count={totalPages}
                page={page}
                onChange={(_, p) => setPage(p)}
                color="primary"
              />
            </Box>
          )}
        </>
      )}

      {/* 题目详情对话框 */}
      <Dialog open={detailDialog} onClose={() => setDetailDialog(false)} maxWidth="md" fullWidth>
        {selectedQuestion && (
          <>
            <DialogTitle>
              错题详情
              <Chip
                label={selectedQuestion.mastered ? '已掌握' : '未掌握'}
                size="small"
                color={selectedQuestion.mastered ? 'success' : 'error'}
                sx={{ ml: 2 }}
              />
            </DialogTitle>
            <DialogContent dividers>
              {/* 题干 */}
              <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 'bold' }}>
                {selectedQuestion.stem}
              </Typography>

              {/* 选项 */}
              {selectedQuestion.options.length > 0 && (
                <Box sx={{ mb: 2 }}>
                  {selectedQuestion.options.map((opt) => (
                    <Paper
                      key={opt.key}
                      variant="outlined"
                      sx={{
                        p: 1,
                        mb: 1,
                        bgcolor: opt.key === selectedQuestion.correct_answer ? 'success.light' :
                                 opt.key === selectedQuestion.user_answer ? 'error.light' : 'background.paper',
                      }}
                    >
                      <strong>{opt.key}.</strong> {opt.text}
                      {opt.key === selectedQuestion.correct_answer && ' ✓ 正确答案'}
                      {opt.key === selectedQuestion.user_answer && opt.key !== selectedQuestion.correct_answer && ' ✗ 你的答案'}
                    </Paper>
                  ))}
                </Box>
              )}

              <Divider sx={{ my: 2 }} />

              {/* 答案对比 */}
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">你的答案</Typography>
                  <Chip label={selectedQuestion.user_answer || '未作答'} color="error" />
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">正确答案</Typography>
                  <Chip label={selectedQuestion.correct_answer} color="success" />
                </Grid>
              </Grid>

              {/* 解析 */}
              {selectedQuestion.analysis && (
                <Accordion>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography>查看解析</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography variant="body2" color="text.secondary">
                      {selectedQuestion.analysis}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              )}

              {/* 知识点 */}
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" color="text.secondary" gutterBottom>涉及知识点</Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {selectedQuestion.knowledge_points.map((kp, i) => (
                    <Chip key={i} label={kp} size="small" variant="outlined" />
                  ))}
                </Box>
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetailDialog(false)}>关闭</Button>
              <Button onClick={() => handleMarkMastered(selectedQuestion.id, !selectedQuestion.mastered)}>
                {selectedQuestion.mastered ? '标记为未掌握' : '标记为已掌握'}
              </Button>
              <Button variant="contained" startIcon={<ReplayIcon />} onClick={() => handlePracticeAgain(selectedQuestion)}>
                重新练习
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Container>
  )
}

// 辅助函数
function getTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    choice: '单选',
    multi_choice: '多选',
    true_false: '判断',
    fill_blank: '填空',
  }
  return labels[type] || type
}

function getDifficultyLabel(difficulty: string): string {
  const labels: Record<string, string> = {
    easy: '简单',
    medium: '中等',
    hard: '困难',
  }
  return labels[difficulty] || difficulty
}

function getDifficultyColor(difficulty: string): "success" | "warning" | "error" {
  const colors: Record<string, "success" | "warning" | "error"> = {
    easy: 'success',
    medium: 'warning',
    hard: 'error',
  }
  return colors[difficulty] || 'warning'
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 7) return `${days}天前`
  return date.toLocaleDateString()
}

// 模拟数据
const mockErrorQuestions: ErrorQuestion[] = [
  {
    id: '1',
    question_id: 'q1',
    question_type: 'choice',
    stem: '设函数 f(x) 在 x=0 处连续，且 lim(x→0) f(x)/x 存在，则 f(0) = ?',
    options: [
      { key: 'A', text: '0' },
      { key: 'B', text: '1' },
      { key: 'C', text: 'f(0)' },
      { key: 'D', text: '不存在' },
    ],
    correct_answer: 'A',
    user_answer: 'B',
    analysis: '由于 lim(x→0) f(x)/x 存在，设该极限为 L，则 f(x) ~ Lx (x→0)，因此 f(0) = lim(x→0) f(x) = lim(x→0) Lx = 0',
    difficulty: 'medium',
    knowledge_points: ['极限', '连续'],
    wrong_count: 3,
    last_wrong_at: '2026-08-02',
    mastered: false,
  },
  {
    id: '2',
    question_id: 'q2',
    question_type: 'choice',
    stem: 'CPU 中程序计数器 PC 的作用是？',
    options: [
      { key: 'A', text: '存储指令' },
      { key: 'B', text: '存储数据' },
      { key: 'C', text: '存储下一条指令地址' },
      { key: 'D', text: '存储指令地址' },
    ],
    correct_answer: 'C',
    user_answer: 'D',
    analysis: '程序计数器 PC 用于存储下一条要执行的指令的地址，而不是当前指令的地址',
    difficulty: 'easy',
    knowledge_points: ['计算机组成原理', 'CPU'],
    wrong_count: 1,
    last_wrong_at: '2026-08-01',
    mastered: true,
  },
]
