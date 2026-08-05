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
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import SchoolIcon from '@mui/icons-material/School'
import MenuBookIcon from '@mui/icons-material/MenuBook'
import CodeIcon from '@mui/icons-material/Code'

interface Subject {
  id: string
  code: string
  name: string
  category: string
  total_score: number
  duration: number
  description?: string
}

interface SubjectSelection {
  politics: boolean
  english_type: string
  math_type: string
  major_category?: string
  unified_exam_code?: string
  self_defined_exam?: string
}

const MAJOR_CATEGORIES = [
  { value: '08_工学', label: '08 工学' },
  { value: '07_理学', label: '07 理学' },
  { value: '01_哲学', label: '01 哲学' },
  { value: '02_经济学', label: '02 经济学' },
  { value: '03_法学', label: '03 法学' },
  { value: '04_教育学', label: '04 教育学' },
  { value: '05_文学', label: '05 文学' },
  { value: '06_历史学', label: '06 历史学' },
  { value: '09_农学', label: '09 农学' },
  { value: '10_医学', label: '10 医学' },
  { value: '12_管理学', label: '12 管理学' },
  { value: '13_艺术学', label: '13 艺术学' },
]

const UNIFIED_EXAMS = [
  { value: '408', label: '408 计算机学科专业基础', icon: <CodeIcon /> },
  { value: '312', label: '312 心理学专业基础', icon: <SchoolIcon /> },
  { value: '306', label: '306 临床医学综合能力(西医)', icon: <SchoolIcon /> },
  { value: '313', label: '313 历史学基础', icon: <MenuBookIcon /> },
]

export default function SubjectsPage() {
  const navigate = useNavigate()
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  
  const [selection, setSelection] = useState<SubjectSelection>({
    politics: true,
    english_type: 'english_1',
    math_type: 'math_1',
    major_category: undefined,
    unified_exam_code: undefined,
  })

  useEffect(() => {
    // 模拟获取科目列表
    setSubjects([
      { id: '1', code: 'politics', name: '政治', category: '公共课', total_score: 100, duration: 180, description: '马克思主义基本原理、毛泽东思想和中国特色社会主义理论体系概论等' },
      { id: '2', code: 'english_1', name: '英语一', category: '公共课', total_score: 100, duration: 180, description: '学术型硕士研究生入学考试英语科目' },
      { id: '3', code: 'english_2', name: '英语二', category: '公共课', total_score: 100, duration: 180, description: '专业学位硕士研究生入学考试英语科目' },
      { id: '4', code: 'math_1', name: '数学一', category: '公共课', total_score: 150, duration: 180, description: '工学门类初试科目，含高数、线代、概率' },
      { id: '5', code: 'math_2', name: '数学二', category: '公共课', total_score: 150, duration: 180, description: '材料科学与工程等初试科目，含高数、线代' },
      { id: '6', code: 'math_3', name: '数学三', category: '公共课', total_score: 150, duration: 180, description: '经济学、管理学门类初试科目' },
      { id: '7', code: '408', name: '计算机学科专业基础', category: '统考专业课', total_score: 150, duration: 180, description: '全国统考，含数据结构、计组、操作系统、计算机网络' },
      { id: '8', code: '312', name: '心理学专业基础', category: '统考专业课', total_score: 300, duration: 180, description: '心理学学硕统考' },
      { id: '9', code: '306', name: '临床医学综合能力(西医)', category: '统考专业课', total_score: 300, duration: 180, description: '西医综合统考' },
    ])
    setLoading(false)
  }, [])

  const handleSaveSelection = async () => {
    setSaving(true)
    setError('')
    setSuccess(false)
    
    try {
      // TODO: 调用 API 保存选择
      await new Promise(resolve => setTimeout(resolve, 1000))
      setSuccess(true)
      setTimeout(() => navigate('/'), 1500)
    } catch (err: any) {
      setError(err.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const publicSubjects = subjects.filter(s => s.category === '公共课')
  const professionalSubjects = subjects.filter(s => s.category === '统考专业课')

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        选择考试科目
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        根据您的专业方向，选择需要考试的科目组合
      </Typography>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>保存成功！</Alert>}

      <Grid container spacing={3}>
        {/* 公共课选择 */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              公共课（必考）
            </Typography>
            
            <List>
              {/* 政治 */}
              <ListItem>
                <ListItemIcon>
                  <CheckCircleIcon color={selection.politics ? 'primary' : 'disabled'} />
                </ListItemIcon>
                <ListItemText
                  primary="政治"
                  secondary="马克思主义基本原理、毛泽东思想和中国特色社会主义理论体系概论等"
                />
                <Chip label="必考" color="primary" size="small" />
              </ListItem>
              <Divider />

              {/* 英语 */}
              <ListItem>
                <ListItemIcon>
                  <SchoolIcon />
                </ListItemIcon>
                <ListItemText
                  primary="英语"
                  secondary="选择英语一或英语二"
                />
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>英语类型</InputLabel>
                  <Select
                    value={selection.english_type}
                    label="英语类型"
                    onChange={(e) => setSelection({ ...selection, english_type: e.target.value })}
                  >
                    <MenuItem value="english_1">英语一</MenuItem>
                    <MenuItem value="english_2">英语二</MenuItem>
                  </Select>
                </FormControl>
              </ListItem>
              <Divider />

              {/* 数学 */}
              <ListItem>
                <ListItemIcon>
                  <MenuBookIcon />
                </ListItemIcon>
                <ListItemText
                  primary="数学"
                  secondary="部分专业需要考数学"
                />
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>数学类型</InputLabel>
                  <Select
                    value={selection.math_type}
                    label="数学类型"
                    onChange={(e) => setSelection({ ...selection, math_type: e.target.value })}
                  >
                    <MenuItem value="math_1">数学一</MenuItem>
                    <MenuItem value="math_2">数学二</MenuItem>
                    <MenuItem value="math_3">数学三</MenuItem>
                    <MenuItem value="no_math">不考数学</MenuItem>
                  </Select>
                </FormControl>
              </ListItem>
            </List>
          </Paper>

          {/* 专业课选择 */}
          <Paper sx={{ p: 3, mt: 3 }}>
            <Typography variant="h6" gutterBottom>
              专业课
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              选择您的专业门类和统考科目
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>专业门类</InputLabel>
                  <Select
                    value={selection.major_category || ''}
                    label="专业门类"
                    onChange={(e) => setSelection({ ...selection, major_category: e.target.value || undefined })}
                  >
                    {MAJOR_CATEGORIES.map(cat => (
                      <MenuItem key={cat.value} value={cat.value}>{cat.label}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
                  统考科目（可选）
                </Typography>
                <Grid container spacing={2}>
                  {UNIFIED_EXAMS.map(exam => (
                    <Grid item xs={12} sm={6} key={exam.value}>
                      <Card 
                        variant="outlined" 
                        sx={{ 
                          cursor: 'pointer',
                          borderColor: selection.unified_exam_code === exam.value ? 'primary.main' : 'divider',
                          bgcolor: selection.unified_exam_code === exam.value ? 'action.selected' : 'transparent'
                        }}
                        onClick={() => setSelection({ 
                          ...selection, 
                          unified_exam_code: selection.unified_exam_code === exam.value ? undefined : exam.value 
                        })}
                      >
                        <CardContent sx={{ pb: '8px !important' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            {exam.icon}
                            <Typography variant="body2">{exam.label}</Typography>
                          </Box>
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </Grid>
            </Grid>
          </Paper>
        </Grid>

        {/* 右侧摘要 */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, position: 'sticky', top: 20 }}>
            <Typography variant="h6" gutterBottom>
              已选科目
            </Typography>
            
            <List dense>
              <ListItem>
                <ListItemIcon><CheckCircleIcon color="primary" fontSize="small" /></ListItemIcon>
                <ListItemText primary="政治" secondary="100分 / 180分钟" />
              </ListItem>
              <ListItem>
                <ListItemIcon><CheckCircleIcon color="primary" fontSize="small" /></ListItemIcon>
                <ListItemText 
                  primary={selection.english_type === 'english_1' ? '英语一' : '英语二'} 
                  secondary="100分 / 180分钟" 
                />
              </ListItem>
              {selection.math_type !== 'no_math' && (
                <ListItem>
                  <ListItemIcon><CheckCircleIcon color="primary" fontSize="small" /></ListItemIcon>
                  <ListItemText 
                    primary={selection.math_type === 'math_1' ? '数学一' : selection.math_type === 'math_2' ? '数学二' : '数学三'} 
                    secondary="150分 / 180分钟" 
                  />
                </ListItem>
              )}
              {selection.unified_exam_code && (
                <ListItem>
                  <ListItemIcon><CheckCircleIcon color="primary" fontSize="small" /></ListItemIcon>
                  <ListItemText 
                    primary={UNIFIED_EXAMS.find(e => e.value === selection.unified_exam_code)?.label}
                    secondary="150-300分 / 180分钟"
                  />
                </ListItem>
              )}
            </List>

            <Divider sx={{ my: 2 }} />
            
            <Typography variant="body2" color="text.secondary">
              合计总分：{100 + 100 + (selection.math_type !== 'no_math' ? 150 : 0) + (selection.unified_exam_code ? (selection.unified_exam_code === '408' ? 150 : 300) : 0)} 分
            </Typography>

            <Button
              variant="contained"
              fullWidth
              sx={{ mt: 3 }}
              onClick={handleSaveSelection}
              disabled={saving}
            >
              {saving ? '保存中...' : '保存并继续'}
            </Button>
          </Paper>
        </Grid>
      </Grid>
    </Container>
  )
}
