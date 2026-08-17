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
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CancelIcon from '@mui/icons-material/Cancel'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import PsychologyIcon from '@mui/icons-material/Psychology'
import SchoolIcon from '@mui/icons-material/School'
import BarChartIcon from '@mui/icons-material/BarChart'
import { RichText } from '../components/RichText'
import { HtmlContent } from '../components/HtmlContent'
import {
  getTestResult,
  getQuestionTypeLabel,
  normalizeQuestionType,
  optionsToArray,
  TEST_MODE_LABELS,
} from '../services/testService'
import { markSubjectDone } from '../utils/homeConfig'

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
  wrong_count: number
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
  analysis: string
  options: { key: string; text: string }[]
  /** 主观题专用：踩点得分详情 */
  rubric?: RubricItem[]
  /** 主观题专用：满分 */
  total_points?: number
}

interface RubricItem {
  keyword: string
  points: number
  description?: string
  matched?: boolean
}

export default function TestResultPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const navigate = useNavigate()
  // 返回首页：标记本单科测试完成（若由首页发起），并恢复首页配置页
  const handleBackHome = () => {
    const pending = sessionStorage.getItem('kaoyan_pending_done')
    if (pending) {
      markSubjectDone(pending)
      sessionStorage.removeItem('kaoyan_pending_done')
    }
    navigate('/')
  }
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [result, setResult] = useState<TestResult | null>(null)
  const [kpNames, setKpNames] = useState<Record<string, string>>({})

  useEffect(() => {
    const loadResult = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const res = await getTestResult(sessionId!)
        
        // 题目映射（含正确答案与解析）
        const qmap: Record<string, any> = {}
        res.questions.forEach((q: any) => {
          qmap[String(q.id)] = q
        })
        
        const session = res.session
        const score = session.score ?? 0
        const totalQuestions = session.total_questions ?? res.answers.length
        
        // 逐题解析数据：答案 + 对应题目
        const answers: Answer[] = res.answers.map((a: any) => {
          const q = qmap[String(a.question_id)] || {}
          const qType = q.type || ''
          const isSubjective = ['blank', 'short_answer', 'essay'].includes(qType)
          const earnedScore = isSubjective ? (a.score ?? 0) : (a.is_correct ? 1 : 0)
          const maxScore = isSubjective ? 10 : 1
          // 解析 rubric
          let rubric: RubricItem[] | undefined
          let totalPoints: number | undefined
          try {
            const ansObj = typeof q.answer === 'string' ? JSON.parse(q.answer) : (q.answer || {})
            if (Array.isArray(ansObj?.rubric)) {
              totalPoints = ansObj.total_points || ansObj.points || 10
              rubric = (ansObj.rubric as any[]).map((kw: any) => ({
                keyword: String(kw.keyword || ''),
                points: Number(kw.points || 1),
                description: String(kw.description || ''),
                matched: false,
              }))
            }
          } catch { /* ignore */ }
          return {
            question_id: a.question_id,
            stem: q.content || '',
            type: qType,
            is_correct: a.is_correct,
            your_answer: a.user_answer || '(未作答)',
            correct_answer: q.answer || '',
            score: earnedScore,
            max_score: maxScore,
            analysis: q.analysis || '',
            options: optionsToArray(q.options),
            rubric,
            total_points: totalPoints,
          }
        })
        
        // 薄弱点：{knowledge_point_id, kp_name, wrong_count}
        const weakPoints: WeakPoint[] = (res.weak_points || []).map((wp: any) => ({
          kp_id: wp.knowledge_point_id,
          kp_name: wp.kp_name || '未命名知识点',
          wrong_count: wp.wrong_count || 0,
          diagnosis: `该知识点累计错题 ${wp.wrong_count || 0} 题，建议针对复习。`,
          recommendations: [],
        }))
        
        // 题型得分：后端 type_breakdown -> {score, total}（键统一大写）
        const scoreByType: Record<string, { score: number; total: number }> = {}
        ;(res.type_breakdown || []).forEach((t: any) => {
          scoreByType[normalizeQuestionType(t.type)] = {
            score: t.correct || 0,
            total: t.total || 0,
          }
        })
        
        // 知识点掌握：由题目+答案聚合
        const scoreByKp: Record<string, { score: number; total: number }> = {}
        res.answers.forEach((a: any) => {
          const q = qmap[String(a.question_id)]
          if (!q || !q.knowledge_point_id) return
          const kp = String(q.knowledge_point_id)
          if (!scoreByKp[kp]) scoreByKp[kp] = { score: 0, total: 0 }
          scoreByKp[kp].total += 1
          if (a.is_correct) scoreByKp[kp].score += 1
        })
        
        setKpNames(res.knowledge_points || {})
        setResult({
          id: session.id,
          total_score: score,
          max_score: 100,
          accuracy: totalQuestions > 0 ? score / 100 : 0,
          duration: session.duration ?? 0,
          mode: session.mode || 'PRACTICE',
          weak_points: weakPoints,
          score_by_type: scoreByType,
          score_by_kp: scoreByKp,
          answers,
        })
      } catch (e: any) {
        setLoadError(e?.response?.data?.detail || e?.message || String(e))
      } finally {
        setLoading(false)
      }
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

  if (loadError) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error" sx={{ mb: 2 }}>加载结果失败：{loadError}</Alert>
        <Button variant="contained" onClick={() => window.location.reload()}>重试</Button>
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
                                label={`错题 ${wp.wrong_count} 题`}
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
                              {wp.recommendations.length > 0 && (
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
                              )}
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
                  const percentage = data.total > 0 ? (data.score / data.total) * 100 : 0
                  
                  return (
                    <ListItem key={type} sx={{ px: 0 }}>
                      <ListItemText
                        primary={getQuestionTypeLabel(type)}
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
                  const percentage = data.total > 0 ? (data.score / data.total) * 100 : 0
                  const color = percentage >= 80 ? 'success' : percentage >= 60 ? 'warning' : 'error'
                  const kpLabel = kpNames[kp] || (kp.length > 10 ? kp.slice(0, 10) + '…' : kp)
                  
                  return (
                    <ListItem key={kp} sx={{ px: 0 }}>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body1">{kpLabel}</Typography>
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
                        label={getQuestionTypeLabel(answer.type)}
                        size="small"
                        variant="outlined"
                      />
                      {['blank', 'short_answer', 'essay'].includes(answer.type) ? (
                        <Chip
                          label={`${answer.score}/${answer.total_points || answer.max_score}`}
                          size="small"
                          color={answer.score >= (answer.total_points || answer.max_score) * 0.6 ? 'success' : 'error'}
                        />
                      ) : (
                        <Chip
                          label={answer.is_correct ? '\u6b63\u786e' : '\u9519\u8bef'}
                          size="small"
                          color={answer.is_correct ? 'success' : 'error'}
                        />
                      )}
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails>
                    {answer.options.length > 0 && (
                      <Box sx={{ mb: 2 }}>
                        {answer.options.map((opt) => (
                          <Paper
                            key={opt.key}
                            variant="outlined"
                            sx={{
                              p: 1,
                              mb: 1,
                              bgcolor: opt.key === answer.correct_answer ? 'success.light' :
                                       opt.key === answer.your_answer ? 'error.light' : 'background.paper',
                            }}
                          >
                            <strong>{opt.key}.</strong> {opt.text}
                            {opt.key === answer.correct_answer && ' ✓ 正确答案'}
                            {opt.key === answer.your_answer && opt.key !== answer.correct_answer && ' ✗ 你的答案'}
                          </Paper>
                        ))}
                      </Box>
                    )}
                    {['blank', 'short_answer', 'essay'].includes(answer.type) && answer.rubric && (
                      <Alert
                        severity={answer.score >= (answer.total_points || answer.max_score) * 0.6 ? 'success' : 'warning'}
                        sx={{ mt: 1 }}
                      >
                        <Typography variant="body2" fontWeight="bold" sx={{ mb: 1 }}>
                          \u8e0d\u70b9\u7ed9\u5206\uff1a{" "}
                          <Typography
                            component="span"
                            color={answer.score >= (answer.total_points || answer.max_score) * 0.6 ? 'success.dark' : 'error.dark'}
                            fontWeight="bold"
                            fontSize="1.1em"
                          >
                            {answer.score}
                          </Typography>
                          {" / "}
                          {answer.total_points || answer.max_score}
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {(answer.rubric || []).map((item, ki) => (
                            <Chip
                              key={ki}
                              label={`${item.keyword} (${item.points}\u5206)`}
                              size="small"
                              variant="outlined"
                              sx={{ fontSize: '0.72rem' }}
                            />
                          ))}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                          \u2713 \u8e0d\u70b9\u7ed9\u5206\u00b7\u5f97\u5206\u7387\u2265 60% \u5373\u89c4\u5b8c\u6210\u9898\u6b63\u786e\u3002
                        </Typography>
                      </Alert>
                    )}
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="body2" color="text.secondary">
                          您的答案：
                          {answer.your_answer ? <HtmlContent html={answer.your_answer} /> : '(未作答)'}
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="body2" color="success.main">
                          正确答案：{answer.correct_answer}
                        </Typography>
                      </Grid>
                      {answer.analysis && (
                        <Grid item xs={12}>
                          <Alert severity="info" sx={{ mt: 1 }}>
                            <Typography variant="body2" fontWeight="bold" sx={{ mb: 0.5 }}>解析</Typography>
                            <RichText content={answer.analysis} />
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
              variant="text"
              size="large"
              onClick={handleBackHome}
            >
              返回首页
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Container>
  )
}
