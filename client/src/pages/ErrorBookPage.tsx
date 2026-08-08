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
import {
  getQuestionTypeLabel,
  getDifficultyLabel,
  normalizeDifficulty,
  optionsToArray,
} from '../services/testService'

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

// 后端 error-question item -> 页面模型
function mapErrorItem(it: any): ErrorQuestion {
  const q = it.question || {}
  return {
    id: it.id,
    question_id: it.question_id,
    question_type: q.type || '',
    stem: q.content || '',
    options: optionsToArray(q.options),
    correct_answer: q.answer || '',
    user_answer: it.user_answer || '',
    analysis: q.analysis || null,
    difficulty: normalizeDifficulty(q.difficulty),
    knowledge_points: (q.knowledge_point_name ? [q.knowledge_point_name] : []).filter(Boolean),
    wrong_count: it.review_count || 0,
    last_wrong_at: it.last_reviewed_at || it.created_at || '',
    mastered: it.is_mastered === 2,
  }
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
  const PAGE_SIZE = 10
  const [stats, setStats] = useState({
    total: 0,
    mastered: 0,
    not_mastered: 0,
    review_count: 0,
  })

  useEffect(() => {
    loadErrorQuestions()
    // 只挂载时拉取一次，筛选/分页均在客户端完成
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadErrorQuestions = async () => {
    setLoading(true)
    try {
      // 一次拉取全部错题（上限 1000），分页/筛选在客户端完成
      const response = await api.get('/error-questions', {
        params: { limit: 1000 },
      })
      const items: ErrorQuestion[] = (response.data?.items || []).map(mapErrorItem)
      setErrorQuestions(items)
      setStats({
        total: items.length,
        mastered: items.filter(q => q.mastered).length,
        not_mastered: items.filter(q => !q.mastered).length,
        review_count: items.reduce((sum, q) => sum + q.wrong_count, 0),
      })
      setTotalPages(Math.max(1, Math.ceil(items.length / PAGE_SIZE)))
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
    try {
      // 更新后端掌握状态（2=已掌握, 0=未掌握）
      await api.patch(`/error-questions/${questionId}`, {
        is_mastered: mastered ? 2 : 0,
        mastery_level: mastered ? 2 : 0,
      })
    } catch (error) {
      console.error('更新掌握状态失败:', error)
      return
    }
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
    try {
      await api.delete(`/error-questions/${questionId}`)
    } catch (error) {
      console.error('删除错题失败:', error)
      return
    }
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

  // 过滤题目（客户端筛选 + 分页）
  const filteredQuestions = errorQuestions.filter(q => {
    if (tab === 1 && q.mastered) return false
    if (tab === 2 && !q.mastered) return false
    if (filterDifficulty !== 'all' && q.difficulty !== normalizeDifficulty(filterDifficulty)) return false
    if (filterType !== 'all' && normalizeQuestionTypeForFilter(q.question_type) !== filterType) return false
    return true
  })
  const pagedQuestions = filteredQuestions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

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
            {pagedQuestions.map((question) => (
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
                        <Chip label={getQuestionTypeLabel(question.question_type)} size="small" />
                        <Chip
                          label={getDifficultyLabel(question.difficulty)}
                          size="small"
                          color={getDifficultyColor(question.difficulty)}
                        />
                        <Typography variant="caption" color="text.secondary">
                          复习 {question.wrong_count} 次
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
// 题型过滤值归一化（后端大小写混用）
function normalizeQuestionTypeForFilter(type: string): string {
  const t = (type || '').toUpperCase()
  if (t === 'SINGLE_CHOICE' || t === 'CHOICE') return 'choice'
  if (t === 'MULTI_CHOICE') return 'multi_choice'
  if (t === 'TRUE_FALSE' || t === 'JUDGE') return 'true_false'
  if (t === 'FILL_BLANK' || t === 'BLANK') return 'fill_blank'
  return t.toLowerCase()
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
  if (isNaN(diff)) return ''
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 7) return `${days}天前`
  return date.toLocaleDateString()
}

// 模拟数据已移除：页面现从 /error-questions 拉取真实数据
