import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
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
  LinearProgress,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemText,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Alert,
  RadarChart,
  PieChart,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CancelIcon from '@mui/icons-material/Cancel'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import PsychologyIcon from '@mui/icons-material/Psychology'
import SchoolIcon from '@mui/icons-material/School'
import BarChartIcon from '@mui/icons-material/BarChart'

interface TestResult {
  id: string
  total_score: number
  max_score: number
  accuracy: number
  duration: number
  mode: string
  weak_points: WeakPoint[]
  score_by_type: Record<string, { score: number; total: number }>
  score_by_kp: Record<string, { score: number; total: number }>
  answers: Answer[]
}

interface WeakPoint {
  kp_id: string
  kp_name: string
  accuracy: number
  diagnosis: string
  recommendations: string[]
}

interface Answer {
  question_id: string
  stem: string
  type: string
  is_correct: boolean
  your_answer: string
  correct_answer: string
  score: number
  max_score: number
}

export default function TestResultPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<TestResult | null>(null)

  useEffect(() => {
    // 模拟加载结果
    const loadResult = async () => {
      await new Promise(resolve => setTimeout(resolve, 1000))
      
      // 模拟测试结果数据
      setResult({
        id: sessionId || 'test-1',
        total_score: 85,
        max_score: 100,
        accuracy: 0.85,
        duration: 1800,
        mode: 'practice',
        weak_points: [
          {
            kp_id: 'kp_1',
            kp_name: '极限',
            accuracy: 0.5,
            diagnosis: '极限概念理解不清，需要加强基础训练',
            recommendations: ['多做基础极限题', '理解夹逼定理', '掌握重要极限公式'],
          },
          {
            kp_id: 'kp_2',
            kp_name: '微分方程',
            accuracy: 0.6,
            diagnosis: '部分掌握，需要针对性强化',
            recommendations: ['复习一阶微分方程', '练习二阶常系数方程'],
          },
          {
            kp_id: 'kp_3',
            kp_name: '线性代数',
            accuracy: 0.75,
            diagnosis: '基础较好，可适当挑战难题',
            recommendations: ['巩固特征值计算', '练习矩阵运算'],
          },
        ],
        score_by_type: {
          'choice': { score: 35, total: 40 },
          'multi_choice': { score: 15, total: 20 },
          'fill_blank': { score: 15, total: 20 },
          'calculation': { score: 20, total: 20 },
        },
        score_by_kp: {
          '极限': { score: 5, total: 10 },
          '导数': { score: 9, total: 10 },
          '积分': { score: 8, total: 10 },
          '线性代数': { score: 15, total: 20 },
          '概率论': { score: 8, total: 10 },
        },
        answers: [
          {
            question_id: '1',
            stem: '设函数 f(x) 在 x=0 处连续，则下列结论正确的是',
            type: 'choice',
            is_correct: false,
            your_answer: 'B',
            correct_answer: 'C',
            score: 0,
            max_score: 5,
          },
          {
            question_id: '2',
            stem: '下列关于极限的说法正确的是（多选）',
            type: 'multi_choice',
            is_correct: true,
            your_answer: 'A,C,D',
            correct_answer: 'A,C,D',
            score: 5,
            max_score: 5,
          },
          {
            question_id: '3',
            stem: '极限 lim(x→0) sin(x)/x = ______',
            type: 'fill_blank',
            is_correct: true,
            your_answer: '1',
            correct_answer: '1',
            score: 5,
            max_score: 5,
          },
        ],
      })
      
      setLoading(false)
    }
    
    loadResult()
  }, [sessionId])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}分${secs}秒`
  }

  const getGrade = (accuracy: number) => {
    if (accuracy >= 0.9) return { label: '优秀', color: 'success' }
    if (accuracy >= 0.8) return { label: '良好', color: 'primary' }
    if (accuracy >= 0.6) return { label: '及格', color: 'warning' }
    return { label: '需努力', color: 'error' }
  }

  if (loading || !result) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography align="center" sx={{ mt: 2 }}>加载结果中...</Typography>
      </Container>
    )
  }

  const grade = getGrade(result.accuracy)

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        测试结果分析
      </Typography>

      <Grid container spacing={3}>
        {/* 成绩总览 */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                成绩总览
              </Typography>
              
              <Box sx={{ textAlign: 'center', py: 3 }}>
                <Typography variant="h2" color="primary" sx={{ fontWeight: 'bold' }}>
                  {result.total_score}
                </Typography>
                <Typography variant="body1" color="text.secondary">
                  / {result.max_score} 分
                </Typography>
                <Chip 
                  label={grade.label} 
                  color={grade.color as any} 
                  sx={{ mt: 2 }} 
                />
              </Box>
              
              <Divider sx={{ my: 2 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    正确率
                  </Typography>
                  <Typography variant="h6">
                    {(result.accuracy * 100).toFixed(1)}%
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    用时
                  </Typography>
                  <Typography variant="h6">
                    {formatTime(result.duration)}
                  </Typography>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* 薄弱点诊断 */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <PsychologyIcon color="primary" />
                <Typography variant="h6">
                  薄弱点诊断
                </Typography>
              </Box>
              
              {result.weak_points.length === 0 ? (
                <Alert severity="success">
                  太棒了！您没有发现明显的薄弱点，继续保持！
                </Alert>
              ) : (
                <List>
                  {result.weak_points.map((wp, index) => (
                    <React.Fragment key={wp.kp_id}>
                      <ListItem
                        sx={{
                          bgcolor: 'background.default',
                          borderRadius: 1,
                          mb: 1,
                        }}
                      >
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Chip 
                                label={`#${index + 1}`} 
                                size="small" 
                                color="error"
                              />
                              <Typography variant="subtitle1" fontWeight="bold">
                                {wp.kp_name}
                              </Typography>
                              <Chip 
                                label={`正确率 ${(wp.accuracy * 100).toFixed(0)}%`}
                                size="small"
                                color="error"
                              />
                            </Box>
                          }
                          secondary={
                            <Box sx={{ mt: 1 }}>
                              <Typography variant="body2" color="text.secondary">
                                {wp.diagnosis}
                              </Typography>
                              <Box sx={{ mt: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                {wp.recommendations.map((rec, i) => (
                                  <Chip 
                                    key={i}
                                    label={rec}
                                    size="small"
                                    variant="outlined"
                                  />
                                ))}
                              </Box>
                            </Box>
                          }
                        />
                      </ListItem>
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* 题型得分明细 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <BarChartIcon color="primary" />
                <Typography variant="h6">
                  题型得分明细
                </Typography>
              </Box>
              
              <List>
                {Object.entries(result.score_by_type).map(([type, data]) => {
                  const typeNames: Record<string, string> = {
                    'choice': '单选题',
                    'multi_choice': '多选题',
                    'fill_blank': '填空题',
                    'calculation': '计算题',
                  }
                  const percentage = (data.score / data.total) * 100
                  
                  return (
                    <ListItem key={type} sx={{ px: 0 }}>
                      <ListItemText
                        primary={typeNames[type] || type}
                        secondary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <LinearProgress
                              variant="determinate"
                              value={percentage}
                              sx={{ flex: 1, height: 8, borderRadius: 1 }}
                            />
                            <Typography variant="body2" sx={{ minWidth: 60 }}>
                              {data.score} / {data.total}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                  )
                })}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 知识点得分 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <SchoolIcon color="primary" />
                <Typography variant="h6">
                  知识点掌握情况
                </Typography>
              </Box>
              
              <List>
                {Object.entries(result.score_by_kp).map(([kp, data]) => {
                  const percentage = (data.score / data.total) * 100
                  const color = percentage >= 80 ? 'success' : percentage >= 60 ? 'warning' : 'error'
                  
                  return (
                    <ListItem key={kp} sx={{ px: 0 }}>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body1">{kp}</Typography>
                            <Chip 
                              label={`${percentage.toFixed(0)}%`}
                              size="small"
                              color={color as any}
                            />
                          </Box>
                        }
                        secondary={
                          <LinearProgress
                            variant="determinate"
                            value={percentage}
                            color={color}
                            sx={{ mt: 0.5, height: 6, borderRadius: 1 }}
                          />
                        }
                      />
                    </ListItem>
                  )
                })}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 逐题解析 */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                逐题解析
              </Typography>
              
              {result.answers.map((answer, index) => (
                <Accordion key={answer.question_id} disableGutters>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
                      <Typography variant="body2" color="text.secondary">
                        第{index + 1}题
                      </Typography>
                      {answer.is_correct ? (
                        <CheckCircleIcon color="success" fontSize="small" />
                      ) : (
                        <CancelIcon color="error" fontSize="small" />
                      )}
                      <Typography variant="body2" sx={{ flex: 1 }} noWrap>
                        {answer.stem}
                      </Typography>
                      <Chip 
                        label={`${answer.score}/${answer.max_score}`}
                        size="small"
                        color={answer.is_correct ? 'success' : 'error'}
                      />
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="body2" color="text.secondary">
                          您的答案：{answer.your_answer || '(未作答)'}
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="body2" color="success.main">
                          正确答案：{answer.correct_answer}
                        </Typography>
                      </Grid>
                      {!answer.is_correct && (
                        <Grid item xs={12}>
                          <Alert severity="info" sx={{ mt: 1 }}>
                            解析：本题考察知识点为极限的概念。函数在x=0处连续只能推出极限存在，不能推出导数存在。
                          </Alert>
                        </Grid>
                      )}
                    </Grid>
                  </AccordionDetails>
                </Accordion>
              ))}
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
              再练一次
            </Button>
            <Button
              variant="outlined"
              size="large"
              onClick={() => navigate('/study-plan')}
            >
              查看复习方案
            </Button>
            <Button
              variant="text"
              size="large"
              onClick={() => navigate('/')}
            >
              返回首页
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Container>
  )
}
