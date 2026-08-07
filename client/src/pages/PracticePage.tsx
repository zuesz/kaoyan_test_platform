import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Container,
  Box,
  Typography,
  Paper,
  Card,
  CardContent,
  CardActions,
  Button,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  FormLabel,
  Checkbox,
  FormGroup,
  LinearProgress,
  Chip,
  Grid,
  Alert,
  TextField,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  AppBar,
  Toolbar,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SendIcon from '@mui/icons-material/Send'

interface Question {
  id: string
  type: string
  stem: string
  options?: { key: string; text: string }[]
  difficulty: string
  score: number
}

interface TestSession {
  id: string
  question_count: number
  started_at: string
  mode: string
}

const QUESTION_TYPES = {
  'choice': '单选题',
  'multi_choice': '多选题',
  'true_false': '判断题',
  'fill_blank': '填空题',
  'short_answer': '简答题',
  'calculation': '计算题',
}

const DIFFICULTY_COLORS = {
  'easy': 'success',
  'medium': 'warning',
  'hard': 'error',
}

export default function PracticePage() {
  const navigate = useNavigate()
  const { subjectId } = useParams<{ subjectId?: string }>()
  
  // 测试状态
  const [session, setSession] = useState<TestSession | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)
  
  // 加载测试
  useEffect(() => {
    const loadTest = async () => {
      setLoading(true)
      
      // 模拟加载测试数据
      await new Promise(resolve => setTimeout(resolve, 800))
      
      // 模拟测试数据
      const mockQuestions: Question[] = [
        {
          id: '1',
          type: 'choice',
          stem: '设函数 f(x) 在 x=0 处连续，则下列结论正确的是',
          options: [
            { key: 'A', text: 'f\'(0) 必存在' },
            { key: 'B', text: 'f(x) 必可导' },
            { key: 'C', text: 'lim f(x) 必存在' },
            { key: 'D', text: '以上都不对' },
          ],
          difficulty: 'medium',
          score: 5,
        },
        {
          id: '2',
          type: 'multi_choice',
          stem: '下列关于极限的说法正确的是（多选）',
          options: [
            { key: 'A', text: '极限是微积分的基础' },
            { key: 'B', text: '极限一定存在' },
            { key: 'C', text: '极限具有唯一性' },
            { key: 'D', text: '无穷小量是一种特殊的极限' },
          ],
          difficulty: 'medium',
          score: 5,
        },
        {
          id: '3',
          type: 'fill_blank',
          stem: '极限 lim(x→0) sin(x)/x = ______',
          difficulty: 'easy',
          score: 5,
        },
        {
          id: '4',
          type: 'choice',
          stem: '计算机系统中，下列哪个不属于 CPU 的组成部件？',
          options: [
            { key: 'A', text: '运算器' },
            { key: 'B', text: '控制器' },
            { key: 'C', text: '存储器' },
            { key: 'D', text: '寄存器组' },
          ],
          difficulty: 'easy',
          score: 5,
        },
        {
          id: '5',
          type: 'true_false',
          stem: '死锁的必要条件包括互斥条件、请求与保持条件、不剥夺条件和循环等待条件。',
          difficulty: 'medium',
          score: 5,
        },
      ]
      
      setQuestions(mockQuestions)
      setSession({
        id: 'test-session-1',
        question_count: mockQuestions.length,
        started_at: new Date().toISOString(),
        mode: 'practice',
      })
      
      setLoading(false)
    }
    
    loadTest()
  }, [subjectId])
  
  // 计时器
  useEffect(() => {
    if (!session) return
    
    const timer = setInterval(() => {
      setElapsedTime(prev => prev + 1)
    }, 1000)
    
    return () => clearInterval(timer)
  }, [session])
  
  // 格式化时间
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  
  // 选择答案
  const handleSelectAnswer = (questionId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }))
  }
  
  // 多选答案
  const handleMultiSelect = (questionId: string, optionKey: string) => {
    const current: string[] = answers[questionId] as string[] || []
    const newValue = current.includes(optionKey)
      ? current.filter(k => k !== optionKey)
      : [...current, optionKey]
    setAnswers(prev => ({ ...prev, [questionId]: newValue }))
  }
  
  // 切换题目
  const goToQuestion = (index: number) => {
    if (index >= 0 && index < questions.length) {
      setCurrentIndex(index)
    }
  }
  
  // 提交测试
  const handleSubmit = async () => {
    setSubmitting(true)
    setShowConfirm(false)
    
    // 模拟提交
    await new Promise(resolve => setTimeout(resolve, 1500))
    
    // 跳转到结果页面
    navigate(`/test-result/${session?.id}`)
  }
  
  const currentQuestion = questions[currentIndex]
  const answeredCount = Object.keys(answers).length
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography align="center" sx={{ mt: 2 }}>加载题目中...</Typography>
      </Container>
    )
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* 顶部导航 */}
      <AppBar position="static" color="primary">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            练习模式
          </Typography>
          <Chip 
            label={formatTime(elapsedTime)} 
            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }} 
          />
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <Grid container spacing={3}>
          {/* 左侧题目区 */}
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3 }}>
              {/* 题目头部 */}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="h6">
                    第 {currentIndex + 1} 题 / 共 {questions.length} 题
                  </Typography>
                  <Chip 
                    label={QUESTION_TYPES[currentQuestion.type as keyof typeof QUESTION_TYPES] || currentQuestion.type}
                    size="small"
                    variant="outlined"
                  />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip 
                    label={currentQuestion.difficulty === 'easy' ? '简单' : currentQuestion.difficulty === 'medium' ? '中等' : '困难'}
                    size="small"
                    color={DIFFICULTY_COLORS[currentQuestion.difficulty as keyof typeof DIFFICULTY_COLORS] as any}
                  />
                  <Chip label={`${currentQuestion.score} 分`} size="small" variant="outlined" />
                </Box>
              </Box>

              <LinearProgress variant="determinate" value={progress} sx={{ mb: 3 }} />

              {/* 题目内容 */}
              <Typography variant="body1" sx={{ mb: 3, fontSize: '1.1rem', lineHeight: 1.8 }}>
                {currentQuestion.stem}
              </Typography>

              {/* 选项区 */}
              <FormControl component="fieldset" fullWidth>
                {currentQuestion.type === 'choice' && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQuestion.id, e.target.value)}
                  >
                    {currentQuestion.options?.map(opt => (
                      <Paper
                        key={opt.key}
                        sx={{
                          p: 2,
                          mb: 1,
                          border: '1px solid',
                          borderColor: answers[currentQuestion.id] === opt.key ? 'primary.main' : 'divider',
                          bgcolor: answers[currentQuestion.id] === opt.key ? 'action.selected' : 'transparent',
                          cursor: 'pointer',
                          '&:hover': { bgcolor: 'action.hover' },
                        }}
                        onClick={() => handleSelectAnswer(currentQuestion.id, opt.key)}
                      >
                        <FormControlLabel
                          value={opt.key}
                          control={<Radio />}
                          label={`${opt.key}. ${opt.text}`}
                          sx={{ width: '100%', m: 0 }}
                        />
                      </Paper>
                    ))}
                  </RadioGroup>
                )}

                {currentQuestion.type === 'multi_choice' && (
                  <FormGroup>
                    <FormLabel sx={{ mb: 1 }}>（多选）</FormLabel>
                    {currentQuestion.options?.map(opt => (
                      <Paper
                        key={opt.key}
                        sx={{
                          p: 2,
                          mb: 1,
                          border: '1px solid',
                          borderColor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'primary.main' : 'divider',
                          bgcolor: (answers[currentQuestion.id] || []).includes(opt.key) ? 'action.selected' : 'transparent',
                          cursor: 'pointer',
                        }}
                        onClick={() => handleMultiSelect(currentQuestion.id, opt.key)}
                      >
                        <FormControlLabel
                          control={<Checkbox checked={(answers[currentQuestion.id] || []).includes(opt.key)} />}
                          label={`${opt.key}. ${opt.text}`}
                        />
                      </Paper>
                    ))}
                  </FormGroup>
                )}

                {currentQuestion.type === 'true_false' && (
                  <RadioGroup
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQuestion.id, e.target.value)}
                  >
                    <Paper sx={{ p: 2, mb: 1, cursor: 'pointer', borderColor: answers[currentQuestion.id] === 'true' ? 'primary.main' : 'divider' }}>
                      <FormControlLabel value="true" control={<Radio />} label="正确" />
                    </Paper>
                    <Paper sx={{ p: 2, cursor: 'pointer', borderColor: answers[currentQuestion.id] === 'false' ? 'primary.main' : 'divider' }}>
                      <FormControlLabel value="false" control={<Radio />} label="错误" />
                    </Paper>
                  </RadioGroup>
                )}

                {currentQuestion.type === 'fill_blank' && (
                  <TextField
                    fullWidth
                    placeholder="请输入答案"
                    value={answers[currentQuestion.id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQuestion.id, e.target.value)}
                    sx={{ mt: 2 }}
                  />
                )}
              </FormControl>

              {/* 导航按钮 */}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
                <Button
                  variant="outlined"
                  startIcon={<ArrowBackIcon />}
                  onClick={() => goToQuestion(currentIndex - 1)}
                  disabled={currentIndex === 0}
                >
                  上一题
                </Button>
                <Button
                  variant="outlined"
                  endIcon={<ArrowForwardIcon />}
                  onClick={() => goToQuestion(currentIndex + 1)}
                  disabled={currentIndex === questions.length - 1}
                >
                  下一题
                </Button>
              </Box>
            </Paper>
          </Grid>

          {/* 右侧答题卡 */}
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, position: 'sticky', top: 20 }}>
              <Typography variant="h6" gutterBottom>
                答题卡
              </Typography>
              
              <Alert severity="info" sx={{ mb: 2 }}>
                已答 {answeredCount} / {questions.length} 题
              </Alert>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
                {questions.map((q, idx) => (
                  <Chip
                    key={q.id}
                    label={idx + 1}
                    clickable
                    onClick={() => goToQuestion(idx)}
                    color={answers[q.id] ? 'primary' : 'default'}
                    variant={currentIndex === idx ? 'filled' : 'outlined'}
                    sx={{ minWidth: 40 }}
                  />
                ))}
              </Box>

              <Divider sx={{ my: 2 }} />

              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                图例：
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 20, height: 20, bgcolor: 'primary.main', borderRadius: 1 }} />
                  <Typography variant="caption">已答</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 20, height: 20, border: '1px solid', borderColor: 'divider', borderRadius: 1 }} />
                  <Typography variant="caption">未答</Typography>
                </Box>
              </Box>

              <Button
                variant="contained"
                color="success"
                fullWidth
                startIcon={<SendIcon />}
                onClick={() => setShowConfirm(true)}
                disabled={submitting}
              >
                {submitting ? '提交中...' : '提交测试'}
              </Button>
            </Paper>
          </Grid>
        </Grid>
      </Container>

      {/* 提交确认对话框 */}
      <Dialog open={showConfirm} onClose={() => setShowConfirm(false)}>
        <DialogTitle>确认提交</DialogTitle>
        <DialogContent>
          <Typography>
            您已回答 {answeredCount} / {questions.length} 题，
            {answeredCount < questions.length && `还有 ${questions.length - answeredCount} 题未作答，`}
            确认提交测试吗？
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowConfirm(false)}>取消</Button>
          <Button onClick={handleSubmit} variant="contained" color="success">
            确认提交
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
