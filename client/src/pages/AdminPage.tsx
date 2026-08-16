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
  getKnowledgePoints,
  updateQuestionKnowledgePoint,
  seedQuestions,
  importQuestionsFile,
  previewImport,
  downloadImportTemplate,
  generateQuestionsFromContent,
  batchImportGenerated,
  AdminStats,
  AdminUser,
  AdminQuestion,
  AdminSubject,
  KnowledgePoint,
  ImportResult,
  GeneratedQuestion,
  ImportPreviewRow,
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

  // Knowledge points (for review console)
  const [knowledgePoints, setKnowledgePoints] = useState<KnowledgePoint[]>([])
  const [kpBySubject, setKpBySubject] = useState<Record<string, KnowledgePoint[]>>({})
  const [kpSubjectFilter, setKpSubjectFilter] = useState<string>('')
  const [savingKp, setSavingKp] = useState<string | null>(null)

  // Seed dialog
  const [seedOpen, setSeedOpen] = useState(false)
  const [seeding, setSeeding] = useState(false)

  // Tab 4: 题库导入 - Excel/CSV 批量导入
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importPreview, setImportPreview] = useState<ImportPreviewRow[]>([])
  const [importTotalRows, setImportTotalRows] = useState(0)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)

  // Tab 4: 题库导入 - AI 内容生成
  const [genSubject, setGenSubject] = useState('')
  const [genTypes, setGenTypes] = useState<string[]>(['single_choice', 'multiple_choice'])
  const [genCount, setGenCount] = useState(5)
  const [genDifficulty, setGenDifficulty] = useState('medium')
  const [genContent, setGenContent] = useState('')
  const [genPreview, setGenPreview] = useState<GeneratedQuestion[]>([])
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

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
      const [statsData, usersData, questionsData, subjectsData, kpData] = await Promise.all([
        getAdminStats(),
        getAdminUsers(),
        getAdminQuestions(0, 1000),
        getAdminSubjects(),
        getKnowledgePoints(),
      ])
      setStats(statsData)
      setUsers(usersData)
      setQuestions(questionsData)
      setSubjects(subjectsData)
      setKnowledgePoints(kpData)
      setKpBySubject(groupKpBySubject(kpData))
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const groupKpBySubject = (kps: KnowledgePoint[]): Record<string, KnowledgePoint[]> => {
    const map: Record<string, KnowledgePoint[]> = {}
    for (const kp of kps) {
      ;(map[kp.subject_id] ||= []).push(kp)
    }
    return map
  }

  const handleKpChange = async (questionId: string, kpId: string | null) => {
    setSavingKp(questionId)
    try {
      await updateQuestionKnowledgePoint(questionId, kpId)
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, knowledge_point_id: kpId } : q)),
      )
      enqueueSnackbar('已更新题目知识点', { variant: 'success' })
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '更新失败', { variant: 'error' })
    } finally {
      setSavingKp(null)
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

  // ── Tab 4: Excel 批量导入 handlers ────────────────────────────────────────
  const handleFileSelect = async (file: File) => {
    setImportFile(file)
    setImportResult(null)
    try {
      const data = await previewImport(file)
      setImportPreview(data.rows)
      setImportTotalRows(data.total_rows)
    } catch {
      enqueueSnackbar('预览文件失败，请检查文件格式', { variant: 'error' })
    }
  }

  const handleImportConfirm = async () => {
    if (!importFile) return
    setImporting(true)
    setImportResult(null)
    try {
      const result = await importQuestionsFile(importFile)
      setImportResult(result)
      enqueueSnackbar(
        `导入完成：新建 ${result.created}，更新 ${result.updated}，跳过 ${result.skipped}`,
        { variant: result.errors.length > 0 ? 'warning' : 'success' },
      )
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '导入失败', { variant: 'error' })
    } finally {
      setImporting(false)
    }
  }

  const handleDownloadTemplate = async () => {
    try {
      await downloadImportTemplate()
    } catch {
      enqueueSnackbar('模板下载失败', { variant: 'error' })
    }
  }

  // ── Tab 4: AI 生成 handlers ────────────────────────────────────────────────
  const QUESTION_TYPES = [
    { value: 'single_choice', label: '单选题' },
    { value: 'multiple_choice', label: '多选题' },
    { value: 'true_false', label: '判断题' },
    { value: 'blank_fill', label: '填空题' },
    { value: 'short_answer', label: '简答题' },
    { value: 'essay', label: '论述题' },
  ]

  const handleTypeToggle = (type: string) => {
    setGenTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    )
  }

  const handleGenerate = async () => {
    if (!genSubject) {
      enqueueSnackbar('请先选择科目', { variant: 'warning' })
      return
    }
    if (!genContent.trim()) {
      enqueueSnackbar('请输入内容', { variant: 'warning' })
      return
    }
    setGenerating(true)
    setGenError(null)
    try {
      const result = await generateQuestionsFromContent({
        content: genContent,
        subject_id: genSubject,
        count: genCount,
        types: genTypes,
        difficulty: genDifficulty,
      })
      setGenPreview(result.questions)
      enqueueSnackbar(`生成成功，共 ${result.generated} 道题目`, { variant: 'success' })
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || '生成失败'
      setGenError(msg)
      enqueueSnackbar(msg, { variant: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  const handleBatchImport = async () => {
    if (!genSubject || genPreview.length === 0) return
    try {
      const result = await batchImportGenerated(genPreview, genSubject)
      enqueueSnackbar(`入库成功：${result.created} 道题目已保存`, { variant: 'success' })
      setGenPreview([])
      setGenContent('')
      loadData()
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '入库失败', { variant: 'error' })
    }
  }

  const handleGenQuestionChange = (
    index: number,
    field: keyof GeneratedQuestion,
    value: any,
  ) => {
    setGenPreview((prev) =>
      prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)),
    )
  }

  const DIFFICULTY_COLORS: Record<string, string> = {
    easy: 'success',
    medium: 'warning',
    hard: 'error',
  }

  const getTypeName = (t: string) =>
    QUESTION_TYPES.find((q) => q.value === t)?.label ?? t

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
          <Tab label="知识点复核" />
          <Tab label="题库导入" />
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
                  <TableCell>知识点</TableCell>
                  <TableCell>答案</TableCell>
                  <TableCell>来源</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {questions.map((q) => {
                  const kps = kpBySubject[q.subject_id] || []
                  const currentKp = kps.find((k) => k.id === q.knowledge_point_id)
                  return (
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
                      <TableCell sx={{ maxWidth: 380 }}>
                        {q.content.length > 60 ? q.content.slice(0, 60) + '...' : q.content}
                      </TableCell>
                      <TableCell sx={{ minWidth: 180 }}>
                        <FormControl size="small" fullWidth disabled={savingKp === q.id}>
                          <Select
                            value={q.knowledge_point_id || ''}
                            displayEmpty
                            onChange={(e) =>
                              handleKpChange(q.id, e.target.value || null)
                            }
                          >
                            <MenuItem value="">（未标注）</MenuItem>
                            {kps.map((k) => (
                              <MenuItem key={k.id} value={k.id}>
                                {k.name}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        {currentKp && (
                          <Typography variant="caption" color="text.secondary">
                            重要度 {currentKp.importance} · 考频 {currentKp.frequency} · {currentKp.question_count} 题
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{q.answer}</TableCell>
                      <TableCell>{q.source || '-'}</TableCell>
                    </TableRow>
                  )
                })}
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

        {/* 知识点复核 */}
        <TabPanel value={tab} index={3}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
            <FormControl size="small" sx={{ minWidth: 220 }}>
              <InputLabel>按科目筛选</InputLabel>
              <Select
                label="按科目筛选"
                value={kpSubjectFilter}
                onChange={(e) => setKpSubjectFilter(e.target.value)}
              >
                <MenuItem value="">全部科目</MenuItem>
                {subjects.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Typography variant="body2" color="text.secondary">
              共 {knowledgePoints.filter((k) => !kpSubjectFilter || k.subject_id === kpSubjectFilter).length} 个知识点
            </Typography>
          </Box>
          <Alert severity="info" sx={{ mb: 2 }}>
            自动标注（P0-2）为 v1 关键词匹配，可能将同科题目归入次优知识点。可在「题目管理」中逐题调整知识点，下方为各知识点题量/重要度/考频总览。
          </Alert>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>知识点</TableCell>
                  <TableCell>科目</TableCell>
                  <TableCell>层级</TableCell>
                  <TableCell>重要度</TableCell>
                  <TableCell>考频</TableCell>
                  <TableCell>题量</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {knowledgePoints
                  .filter((k) => !kpSubjectFilter || k.subject_id === kpSubjectFilter)
                  .map((k) => {
                    const subj = subjects.find((s) => s.id === k.subject_id)
                    return (
                      <TableRow key={k.id}>
                        <TableCell>{k.name}</TableCell>
                        <TableCell>{subj?.name || k.subject_id.slice(0, 8)}</TableCell>
                        <TableCell>{k.level}</TableCell>
                        <TableCell>
                          <Chip label={`★${k.importance}`} size="small" color={k.importance >= 4 ? 'error' : k.importance >= 3 ? 'warning' : 'default'} />
                        </TableCell>
                        <TableCell>{k.frequency}</TableCell>
                        <TableCell>
                          <Chip label={`${k.question_count} 题`} size="small" color={k.question_count === 0 ? 'warning' : 'success'} />
                        </TableCell>
                      </TableRow>
                    )
                  })}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* Tab 4: 题库导入 */}
        <TabPanel value={tab} index={4}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>

            {/* ── Section 1: Excel/CSV 批量导入 ── */}
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  📥 Excel / CSV 批量导入
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  支持 .xlsx、.xls、.csv 格式。请先下载模板，确保字段名与表头一致。
                </Typography>
                <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={handleDownloadTemplate}
                  >
                    下载导入模板
                  </Button>
                  <Button
                    variant="contained"
                    component="label"
                    size="small"
                  >
                    选择文件
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleFileSelect(f)
                        e.target.value = ''
                      }}
                    />
                  </Button>
                </Box>

                {/* 文件信息 */}
                {importFile && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    已选择文件：<strong>{importFile.name}</strong>
                    {importTotalRows > 0 && `（共 ${importTotalRows} 行数据）`}
                  </Alert>
                )}

                {/* 预览表格 */}
                {importPreview.length > 0 && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      预览（前 10 行，字段名 = Excel 表头）
                    </Typography>
                    <TableContainer component={Paper} sx={{ maxHeight: 320 }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ bgcolor: 'grey.100', minWidth: 60 }}>行号</TableCell>
                            {Object.keys(importPreview[0].parsed).map((col) => (
                              <TableCell key={col} sx={{ bgcolor: 'grey.100', minWidth: 120 }}>
                                {col}
                              </TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {importPreview.map((row) => (
                            <TableRow key={row.row_num}>
                              <TableCell>{row.row_num}</TableCell>
                              {Object.values(row.parsed).map((val, i) => (
                                <TableCell key={i}>{String(val)}</TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Box>
                )}

                {/* 导入结果 */}
                {importResult && (
                  <Alert
                    severity={importResult.errors.length > 0 ? 'warning' : 'success'}
                    sx={{ mb: 2 }}
                  >
                    <Typography variant="body2">
                      ✅ 新建 <strong>{importResult.created}</strong> 条　
                      🔄 更新 <strong>{importResult.updated}</strong> 条　
                      ⏭ 跳过 <strong>{importResult.skipped}</strong> 条
                      {importResult.errors.length > 0 && (
                        <>　❌ 错误 <strong>{importResult.errors.length}</strong> 条</>
                      )}
                    </Typography>
                    {importResult.errors.length > 0 && (
                      <Box component="ul" sx={{ m: 0, mt: 1, pl: 2 }}>
                        {importResult.errors.slice(0, 5).map((e) => (
                          <li key={e.row}>
                            <Typography variant="caption">
                              第 {e.row} 行：{e.message}
                            </Typography>
                          </li>
                        ))}
                        {importResult.errors.length > 5 && (
                          <Typography variant="caption">
                            …还有 {importResult.errors.length - 5} 条错误
                          </Typography>
                        )}
                      </Box>
                    )}
                  </Alert>
                )}

                {/* 导入按钮 */}
                {importFile && (
                  <Button
                    variant="contained"
                    color="primary"
                    disabled={importing || importPreview.length === 0}
                    onClick={handleImportConfirm}
                  >
                    {importing ? '导入中…' : '确认导入'}
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* ── Section 2: AI 内容生成 ── */}
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  🤖 AI 内容生成题目
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  输入知识点、教材内容或考纲文字，AI 自动生成结构化题目。生成后可预览、编辑，确认后批量入库。
                </Typography>

                {/* 配置表单 */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                  <Grid item xs={12} sm={6} md={3}>
                    <FormControl fullWidth size="small">
                      <InputLabel>科目</InputLabel>
                      <Select
                        label="科目"
                        value={genSubject}
                        onChange={(e) => setGenSubject(e.target.value)}
                      >
                        {subjects.map((s) => (
                          <MenuItem key={s.id} value={s.id}>
                            {s.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={6} sm={3} md={2}>
                    <TextField
                      fullWidth
                      size="small"
                      label="题目数量"
                      type="number"
                      inputProps={{ min: 1, max: 50 }}
                      value={genCount}
                      onChange={(e) => setGenCount(Number(e.target.value))}
                    />
                  </Grid>
                  <Grid item xs={6} sm={3} md={2}>
                    <FormControl fullWidth size="small">
                      <InputLabel>难度</InputLabel>
                      <Select
                        label="难度"
                        value={genDifficulty}
                        onChange={(e) => setGenDifficulty(e.target.value)}
                      >
                        <MenuItem value="easy">简单</MenuItem>
                        <MenuItem value="medium">中等</MenuItem>
                        <MenuItem value="hard">困难</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                </Grid>

                {/* 题型多选 */}
                <Box sx={{ mb: 3 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    题型（可多选）
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {QUESTION_TYPES.map((t) => (
                      <Chip
                        key={t.value}
                        label={t.label}
                        clickable
                        color={genTypes.includes(t.value) ? 'primary' : 'default'}
                        onClick={() => handleTypeToggle(t.value)}
                        variant={genTypes.includes(t.value) ? 'filled' : 'outlined'}
                      />
                    ))}
                  </Box>
                </Box>

                {/* 内容输入 */}
                <TextField
                  fullWidth
                  multiline
                  minRows={8}
                  label="内容输入"
                  placeholder="粘贴知识点、教材内容或考纲文字，AI 将据此生成题目…"
                  value={genContent}
                  onChange={(e) => setGenContent(e.target.value)}
                  sx={{ mb: 3 }}
                />

                {/* 错误提示 */}
                {genError && (
                  <Alert severity="error" sx={{ mb: 2 }} onClose={() => setGenError(null)}>
                    {genError}
                  </Alert>
                )}

                <Button
                  variant="contained"
                  disabled={generating || !genSubject || !genContent.trim()}
                  onClick={handleGenerate}
                  sx={{ mb: 4 }}
                >
                  {generating ? '🤖 AI 生成中…' : '🔍 生成预览'}
                </Button>

                {/* 生成结果预览 */}
                {genPreview.length > 0 && (
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                      <Typography variant="subtitle1">
                        预览（共 {genPreview.length} 道）— 可直接编辑后再入库
                      </Typography>
                      <Button variant="contained" color="success" onClick={handleBatchImport}>
                        ✅ 批量入库
                      </Button>
                    </Box>

                    {genPreview.map((q, idx) => (
                      <Paper key={q.id || idx} variant="outlined" sx={{ p: 2, mb: 2 }}>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                          <Chip
                            label={getTypeName(q.type)}
                            size="small"
                            color="primary"
                          />
                          <Chip
                            label={q.difficulty}
                            size="small"
                            color={DIFFICULTY_COLORS[q.difficulty || 'medium'] as any}
                          />
                        </Box>

                        {/* 题干 */}
                        <TextField
                          fullWidth
                          size="small"
                          label="题干"
                          multiline
                          minRows={2}
                          value={q.content}
                          onChange={(e) => handleGenQuestionChange(idx, 'content', e.target.value)}
                          sx={{ mb: 1 }}
                        />

                        {/* 选项（单选题/多选题） */}
                        {q.options && q.options.length > 0 && (
                          <Box sx={{ mb: 1 }}>
                            <Typography variant="caption" color="text.secondary">
                              选项（点击编辑）
                            </Typography>
                            {q.options.map((opt, oi) => (
                              <Box key={oi} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="body2" sx={{ minWidth: 24, fontWeight: 'bold' }}>
                                  {opt.key}.
                                </Typography>
                                <TextField
                                  size="small"
                                  fullWidth
                                  value={opt.text}
                                  onChange={(e) => {
                                    const newOpts = [...(q.options || [])]
                                    newOpts[oi] = { ...newOpts[oi], text: e.target.value }
                                    handleGenQuestionChange(idx, 'options', newOpts)
                                  }}
                                />
                              </Box>
                            ))}
                          </Box>
                        )}

                        {/* 答案 */}
                        <TextField
                          fullWidth
                          size="small"
                          label="答案"
                          value={q.answer}
                          onChange={(e) => handleGenQuestionChange(idx, 'answer', e.target.value)}
                          sx={{ mb: 1 }}
                          placeholder={q.options ? '如：A' : '填写答案内容'}
                        />

                        {/* 解析 */}
                        <TextField
                          fullWidth
                          size="small"
                          label="解析（可选）"
                          multiline
                          minRows={2}
                          value={q.analysis || ''}
                          onChange={(e) => handleGenQuestionChange(idx, 'analysis', e.target.value)}
                        />
                      </Paper>
                    ))}
                  </Box>
                )}
              </CardContent>
            </Card>

          </Box>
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
