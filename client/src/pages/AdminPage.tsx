import { useState, useEffect, useCallback } from 'react'
import {
  Box,
  Drawer,
  Toolbar,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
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
  TablePagination,
  Button,
  IconButton,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  InputLabel,
  FormControl,
  Switch,
  FormControlLabel,
  Alert,
  LinearProgress,
  Tooltip,
  Avatar,
} from '@mui/material'
import {
  Dashboard as DashboardIcon,
  People as PeopleIcon,
  Quiz as QuizIcon,
  Assignment as QuizIcon2,
  School as SchoolIcon,
  AccountTree as AccountTreeIcon,
  CloudUpload as CloudUploadIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Logout as LogoutIcon,
  MenuBook as MenuBookIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import { useSnackbar } from 'notistack'
import {
  getAdminStats,
  getAdminUsers,
  getAdminQuestions,
  createQuestion,
  getKnowledgePoints,
  updateQuestionKnowledgePoint,
  seedQuestions,
  generateQuestionsFromContent,
  AdminStats,
  AdminUser,
  AdminQuestion,
  AdminSubject,
  KnowledgePoint,
  GeneratedQuestion,
  importQuestionsFile,
  previewImport,
  downloadImportTemplate,
  batchImportGenerated,
  ImportResult,
  ImportPreviewRow,
  createUser,
  updateUser,
  deleteUser,
  updateSubject,
  deleteSubject,
  updateQuestion,
  deleteQuestion,
  createSubject,
  createKnowledgePoint,
} from '../services/adminService'
import { getSubjects } from '../services/subjectService'
import { useAuthStore } from '../stores/authStore'

// ── Types ────────────────────────────────────────────────────────────────────

type Section = 'dashboard' | 'users' | 'questions' | 'subjects' | 'knowledge' | 'import'

const SECTION_META: { key: Section; label: string; icon: React.ReactNode }[] = [
  { key: 'dashboard',   label: '仪表盘',       icon: <DashboardIcon /> },
  { key: 'users',       label: '用户管理',       icon: <PeopleIcon /> },
  { key: 'questions',   label: '题目管理',       icon: <QuizIcon /> },
  { key: 'subjects',    label: '科目管理',       icon: <SchoolIcon /> },
  { key: 'knowledge',   label: '知识点管理',      icon: <AccountTreeIcon /> },
  { key: 'import',      label: '题库导入',       icon: <CloudUploadIcon /> },
]

const DRAWER_WIDTH = 220

const QUESTION_TYPES = [
  { value: 'single_choice',   label: '单选题' },
  { value: 'multiple_choice', label: '多选题' },
  { value: 'true_false',      label: '判断题' },
  { value: 'blank_fill',      label: '填空题' },
  { value: 'short_answer',    label: '简答题' },
  { value: 'essay',           label: '论述题' },
]

const DIFFICULTIES = [
  { value: 'easy',   label: '简单' },
  { value: 'medium', label: '中等' },
  { value: 'hard',   label: '困难' },
]

const SUBJECT_CATEGORIES = [
  { value: 'political',    label: '政治' },
  { value: 'english',     label: '英语' },
  { value: 'math',        label: '数学' },
  { value: 'specialized', label: '专业课' },
]

const KP_LEVELS = [
  { value: 1, label: '第一章' },
  { value: 2, label: '第二章' },
  { value: 3, label: '第三章' },
  { value: 4, label: '第四章' },
  { value: 5, label: '第五章' },
]

function getTypeLabel(t: string) {
  return QUESTION_TYPES.find((q) => q.value === t)?.label ?? t
}
function getDifficultyColor(d?: string) {
  const v = d?.toLowerCase()
  if (v === 'easy')   return 'success'
  if (v === 'medium') return 'warning'
  if (v === 'hard')   return 'error'
  return 'default'
}
function getCategoryLabel(c: string) {
  return SUBJECT_CATEGORIES.find((s) => s.value === c)?.label ?? c
}
function getLevelLabel(l?: number) {
  return KP_LEVELS.find((x) => x.value === l)?.label ?? `第${l ?? '-'}章`
}
function getSubjectName(subjects: AdminSubject[], id?: string | null) {
  if (!id) return '—'
  return subjects.find((s) => s.id === id)?.name ?? id.slice(0, 12)
}

// ── Confirm Dialog ────────────────────────────────────────────────────────────
function ConfirmDialog({
  open, title, message,
  confirmLabel = '确认', confirmColor = 'error', loading,
  onConfirm, onClose,
}: {
  open: boolean; title: string; message: string
  confirmLabel?: string; confirmColor?: 'error' | 'primary' | 'warning'; loading?: boolean
  onConfirm: () => void; onClose: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <ConfirmDialogDeleteIcon color="error" /> {title}
      </DialogTitle>
      <DialogContent><Typography>{message}</Typography></DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>取消</Button>
        <Button variant="contained" color={confirmColor} onClick={onConfirm} disabled={loading}>
          {loading ? '处理中…' : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
function ConfirmDialogDeleteIcon(props: any) {
  return <svg viewBox="0 0 24 24" width={20} height={20} style={{ color: 'inherit' }} {...props}><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
}

// ── Dashboard Section ─────────────────────────────────────────────────────────
function DashboardSection({ stats }: { stats: AdminStats | null }) {
  if (!stats) return null
  const cards = [
    { label: '用户总数', value: stats.total_users,     color: '#6366f1' },
    { label: '题目总数', value: stats.total_questions,  color: '#ec4899' },
    { label: '科目数量', value: stats.total_subjects,   color: '#10b981' },
    { label: '测试记录', value: stats.total_sessions,   color: '#f59e0b' },
    { label: '学习计划', value: stats.total_plans,      color: '#0ea5e9' },
  ]
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>平台总览</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>系统核心数据一览</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)' } }}>
        {cards.map((c) => (
          <Card key={c.label} elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 3, overflow: 'hidden' }}>
            <Box sx={{ height: 4, bgcolor: c.color }} />
            <CardContent>
              <Typography variant="h3" sx={{ color: c.color, fontWeight: 700, lineHeight: 1.1 }}>{c.value}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{c.label}</Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
    </Box>
  )
}

// ── User Form & Dialog ────────────────────────────────────────────────────────
interface UserFormState { email: string; password: string; nickname: string; role: 'student' | 'admin' }
function emptyUserForm(): UserFormState { return { email: '', password: '', nickname: '', role: 'student' } }

function UserDialog({ open, editing, initial, onSave, onClose }: {
  open: boolean; editing: boolean; initial?: UserFormState
  onSave: (data: UserFormState) => void; onClose: () => void
}) {
  const [form, setForm] = useState<UserFormState>(initial ?? emptyUserForm())
  useEffect(() => { setForm(initial ?? emptyUserForm()) }, [initial, open])
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editing ? '编辑用户' : '新建用户'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '16px !important' }}>
        <TextField label="邮箱" value={form.email} disabled={editing}
          onChange={(e) => setForm({ ...form, email: e.target.value })} fullWidth required />
        <TextField label={editing ? '新密码（留空不修改）' : '密码'} type="password" value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })} fullWidth required={!editing}
          helperText={editing ? '留空保持原密码' : ''} />
        <TextField label="昵称" value={form.nickname}
          onChange={(e) => setForm({ ...form, nickname: e.target.value })} fullWidth />
        <FormControl fullWidth>
          <InputLabel>角色</InputLabel>
          <Select label="角色" value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as 'student' | 'admin' })}>
            <MenuItem value="student">学生</MenuItem>
            <MenuItem value="admin">管理员</MenuItem>
          </Select>
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" onClick={() => onSave(form)}>{editing ? '保存' : '创建'}</Button>
      </DialogActions>
    </Dialog>
  )
}

// ── Subject Form & Dialog ──────────────────────────────────────────────────────
interface SubjectFormState {
  name: string; code: string; category: string; year: string
  total_score: string; pass_score: string; description: string; is_active: boolean
}
function emptySubjectForm(): SubjectFormState {
  return { name: '', code: '', category: 'political', year: '2024', total_score: '100', pass_score: '60', description: '', is_active: true }
}

function SubjectDialog({ open, editing, initial, onSave, onClose }: {
  open: boolean; editing: boolean; initial?: SubjectFormState
  onSave: (data: SubjectFormState) => void; onClose: () => void
}) {
  const [form, setForm] = useState<SubjectFormState>(initial ?? emptySubjectForm())
  useEffect(() => { setForm(initial ?? emptySubjectForm()) }, [initial, open])
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editing ? '编辑科目' : '新建科目'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '16px !important' }}>
        <TextField label="科目名称" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth required />
        <TextField label="科目代码" value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })} fullWidth required disabled={editing}
          helperText={editing ? '代码不可修改' : '如 math_1、political_2024'} />
        <FormControl fullWidth>
          <InputLabel>分类</InputLabel>
          <Select label="分类" value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {SUBJECT_CATEGORIES.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="年份" type="number" value={form.year}
          onChange={(e) => setForm({ ...form, year: e.target.value })} fullWidth required />
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField label="总分" type="number" value={form.total_score}
            onChange={(e) => setForm({ ...form, total_score: e.target.value })} fullWidth />
          <TextField label="及格线" type="number" value={form.pass_score}
            onChange={(e) => setForm({ ...form, pass_score: e.target.value })} fullWidth />
        </Box>
        <TextField label="描述" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} fullWidth multiline rows={2} />
        <FormControlLabel control={<Switch checked={form.is_active}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />} label="启用状态" />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" onClick={() => onSave(form)}>{editing ? '保存' : '创建'}</Button>
      </DialogActions>
    </Dialog>
  )
}

// ── Question Form & Dialog ─────────────────────────────────────────────────────
interface QuestionFormState {
  subject_id: string; type: string; difficulty: string; content: string
  options: string; answer: string; analysis: string; source: string; year: string
}
function emptyQuestionForm(): QuestionFormState {
  return { subject_id: '', type: 'single_choice', difficulty: 'medium', content: '', options: '', answer: '', analysis: '', source: '', year: '2024' }
}
function questionFormFromQ(q: AdminQuestion): QuestionFormState {
  let opts = ''
  if (q.options && typeof q.options === 'object') opts = JSON.stringify(q.options)
  return { subject_id: q.subject_id, type: q.type, difficulty: q.difficulty, content: q.content,
    options: opts, answer: q.answer, analysis: q.analysis ?? '', source: q.source ?? '', year: String(q.year ?? '2024') }
}

function QuestionDialog({ open, editing, initial, subjects, onSave, onClose }: {
  open: boolean; editing: boolean; initial?: QuestionFormState
  subjects: AdminSubject[]; onSave: (data: QuestionFormState) => void; onClose: () => void
}) {
  const [form, setForm] = useState<QuestionFormState>(initial ?? emptyQuestionForm())
  useEffect(() => { setForm(initial ?? emptyQuestionForm()) }, [initial, open])
  const isChoice = ['single_choice', 'multiple_choice'].includes(form.type)
  const isTF = form.type === 'true_false'
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{editing ? '编辑题目' : '新建题目'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '16px !important' }}>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <FormControl fullWidth>
            <InputLabel>科目</InputLabel>
            <Select label="科目" value={form.subject_id}
              onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
              {subjects.map((s) => <MenuItem key={s.id} value={s.id}>{s.name} ({s.code})</MenuItem>)}
            </Select>
          </FormControl>
          <TextField label="年份" type="number" value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })} sx={{ width: 120 }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <FormControl fullWidth>
            <InputLabel>题型</InputLabel>
            <Select label="题型" value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {QUESTION_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl fullWidth>
            <InputLabel>难度</InputLabel>
            <Select label="难度" value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
              {DIFFICULTIES.map((d) => <MenuItem key={d.value} value={d.value}>{d.label}</MenuItem>)}
            </Select>
          </FormControl>
        </Box>
        <TextField label="题干" value={form.content}
          onChange={(e) => setForm({ ...form, content: e.target.value })} fullWidth required multiline rows={3} />
        {isChoice && (
          <TextField label={`选项（JSON，如 {"A":"选项A文字","B":"选项B文字"}）`} value={form.options}
            onChange={(e) => setForm({ ...form, options: e.target.value })} fullWidth multiline rows={3}
            placeholder={`{"A":"选项A文字","B":"选项B文字","C":"选项C文字","D":"选项D文字"}`} />
        )}
        <TextField label="答案" value={form.answer}
          onChange={(e) => setForm({ ...form, answer: e.target.value })} fullWidth required
          placeholder={isTF ? 'T / F' : isChoice ? 'A / AB' : '填写答案'} />
        <TextField label="解析" value={form.analysis}
          onChange={(e) => setForm({ ...form, analysis: e.target.value })} fullWidth multiline rows={2} />
        <TextField label="来源" value={form.source}
          onChange={(e) => setForm({ ...form, source: e.target.value })} fullWidth />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" onClick={() => onSave(form)}>{editing ? '保存' : '创建'}</Button>
      </DialogActions>
    </Dialog>
  )
}

// ── KnowledgePoint Form & Dialog ───────────────────────────────────────────────
interface KpFormState { name: string; subject_id: string; code: string; level: number; importance: number; frequency: number }
function emptyKpForm(): KpFormState { return { name: '', subject_id: '', code: '', level: 1, importance: 3, frequency: 1 } }

function KpDialog({ open, editing, initial, subjects, onSave, onClose }: {
  open: boolean; editing: boolean; initial?: KpFormState
  subjects: AdminSubject[]; onSave: (data: KpFormState) => void; onClose: () => void
}) {
  const [form, setForm] = useState<KpFormState>(initial ?? emptyKpForm())
  useEffect(() => { setForm(initial ?? emptyKpForm()) }, [initial, open])
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editing ? '编辑知识点' : '新建知识点'}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '16px !important' }}>
        <TextField label="知识点名称" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth required />
        <FormControl fullWidth>
          <InputLabel>所属科目</InputLabel>
          <Select label="所属科目" value={form.subject_id}
            onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
            {subjects.map((s) => <MenuItem key={s.id} value={s.id}>{s.name} ({s.code})</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="编码（可选）" value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })} fullWidth
          helperText="如 1.1.3，表示第一章第一节第三小节" />
        <Box sx={{ display: 'flex', gap: 2 }}>
          <FormControl fullWidth>
            <InputLabel>章节层级</InputLabel>
            <Select label="章节层级" value={form.level}
              onChange={(e) => setForm({ ...form, level: Number(e.target.value) })}>
              {KP_LEVELS.map((l) => <MenuItem key={l.value} value={l.value}>{l.label}</MenuItem>)}
            </Select>
          </FormControl>
          <TextField label="重要度（1-5）" type="number" value={form.importance}
            onChange={(e) => setForm({ ...form, importance: Math.min(5, Math.max(1, parseInt(e.target.value) || 3)) })}
            inputProps={{ min: 1, max: 5 }} fullWidth />
          <TextField label="考频（1-5）" type="number" value={form.frequency}
            onChange={(e) => setForm({ ...form, frequency: Math.min(5, Math.max(1, parseInt(e.target.value) || 1)) })}
            inputProps={{ min: 1, max: 5 }} fullWidth />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" onClick={() => onSave(form)}>{editing ? '保存' : '创建'}</Button>
      </DialogActions>
    </Dialog>
  )
}

// ── Main AdminPage ────────────────────────────────────────────────────────────
export default function AdminPage() {
  const navigate = useNavigate()
  const { enqueueSnackbar } = useSnackbar()
  const { user, logout } = useAuthStore()
  const isAdmin = user?.role === 'admin'

  // ── Core state ──────────────────────────────────────────────────────────────
  const [section, setSection] = useState<Section>('dashboard')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Base data
  const [stats,     setStats]     = useState<AdminStats | null>(null)
  const [users,     setUsers]     = useState<AdminUser[]>([])
  const [subjects,  setSubjects]  = useState<AdminSubject[]>([])

  // ── Question pagination state ────────────────────────────────────────────────
  const [questionPage,      setQuestionPage]      = useState(0)
  const [questionPageSize,  setQuestionPageSize]  = useState(20)
  const [questionTotal,     setQuestionTotal]     = useState(0)
  const [questions,         setQuestions]         = useState<AdminQuestion[]>([])

  // ── KnowledgePoint pagination state ─────────────────────────────────────────
  const [kpPage,     setKpPage]     = useState(0)
  const [kpPageSize, setKpPageSize] = useState(20)
  const [kpTotal,    setKpTotal]    = useState(0)
  const [knowledgePoints, setKnowledgePoints] = useState<KnowledgePoint[]>([])
  const [kpSubjectFilter, setKpSubjectFilter] = useState('')
  const [kpQuestionDialogOpen, setKpQuestionDialogOpen] = useState(false)
  const [kpForNewQuestion,     setKpForNewQuestion]     = useState<KnowledgePoint | null>(null)

  // ── CRUD dialog state ────────────────────────────────────────────────────────
  const [saving, setSaving] = useState(false)

  const [userDialogOpen,    setUserDialogOpen]    = useState(false)
  const [editingUser,       setEditingUser]       = useState<AdminUser | null>(null)
  const [deleteUserTarget,   setDeleteUserTarget]  = useState<AdminUser | null>(null)
  const [deleteUserLoading, setDeleteUserLoading] = useState(false)

  const [subjectDialogOpen,    setSubjectDialogOpen]    = useState(false)
  const [editingSubject,       setEditingSubject]       = useState<AdminSubject | null>(null)
  const [deleteSubjectTarget,  setDeleteSubjectTarget]  = useState<AdminSubject | null>(null)
  const [deleteSubjectLoading, setDeleteSubjectLoading] = useState(false)

  const [questionDialogOpen,    setQuestionDialogOpen]    = useState(false)
  const [editingQuestion,       setEditingQuestion]       = useState<AdminQuestion | null>(null)
  const [deleteQuestionTarget,   setDeleteQuestionTarget]  = useState<AdminQuestion | null>(null)
  const [deleteQuestionLoading,  setDeleteQuestionLoading] = useState(false)
  const [detailQuestion,         setDetailQuestion]         = useState<AdminQuestion | null>(null)

  const [kpDialogOpen,   setKpDialogOpen]   = useState(false)
  const [editingKp,     setEditingKp]      = useState<KnowledgePoint | null>(null)
  const [savingKp,       setSavingKp]       = useState<string | null>(null)

  // Seed & import state
  const [seedOpen,  setSeedOpen]  = useState(false)
  const [seeding,   setSeeding]   = useState(false)
  const [importFile,      setImportFile]      = useState<File | null>(null)
  const [importPreview,   setImportPreview]   = useState<ImportPreviewRow[]>([])
  const [importing,       setImporting]       = useState(false)
  const [importResult,    setImportResult]    = useState<ImportResult | null>(null)
  const [genSubject,   setGenSubject]   = useState('')
  const [genTypes,     setGenTypes]     = useState<string[]>(['single_choice', 'multiple_choice'])
  const [genCount,     setGenCount]     = useState(5)
  const [genDifficulty,setGenDifficulty]= useState('medium')
  const [genContent,   setGenContent]   = useState('')
  const [genPreview,   setGenPreview]   = useState<GeneratedQuestion[]>([])
  const [generating,   setGenerating]   = useState(false)
  const [genError,     setGenError]     = useState<string | null>(null)

  // ── Auth guard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) { navigate('/'); return }
    loadBaseData()
  }, [isAdmin])

  // ── Base data load ───────────────────────────────────────────────────────────
  const loadBaseData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [statsData, usersData, subjectsData] = await Promise.all([
        getAdminStats(),
        getAdminUsers(0, 200),
        getSubjects(),
      ])
      setStats(statsData)
      setUsers(usersData)
      setSubjects(subjectsData as unknown as AdminSubject[])
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Question pagination ─────────────────────────────────────────────────────
  const loadQuestionsPage = useCallback(async (page: number, pageSize: number) => {
    try {
      const skip = page * (pageSize === -1 ? 9999 : pageSize)
      const limit = pageSize === -1 ? 9999 : pageSize
      const data: any = await getAdminQuestions(skip, limit)
      const rows: AdminQuestion[] = Array.isArray(data) ? data : (data?.data ?? [])
      const total: number = (data && !Array.isArray(data) && typeof data.total === 'number')
        ? data.total
        : (Array.isArray(data) && typeof (data as any).total === 'number' ? (data as any).total : rows.length)
      setQuestions(rows)
      setQuestionTotal(total)
    } catch {
      enqueueSnackbar('加载题目列表失败', { variant: 'error' })
    }
  }, [])

  useEffect(() => {
    if (section === 'questions') loadQuestionsPage(questionPage, questionPageSize)
  }, [section, questionPage, questionPageSize])

  const handleQuestionPageChange = (_: any, newPage: number) => {
    setQuestionPage(newPage)
  }
  const handleQuestionRowsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10)
    setQuestionPageSize(val)
    setQuestionPage(0)
  }

  // ── KnowledgePoint pagination ───────────────────────────────────────────────
  const loadKpPage = useCallback(async (page: number, pageSize: number) => {
    try {
      const allKp: KnowledgePoint[] = await getKnowledgePoints()
      const filtered = allKp.filter((k) => !kpSubjectFilter || k.subject_id === kpSubjectFilter)
      setKpTotal(filtered.length)
      setKnowledgePoints(filtered.slice(page * pageSize, (page + 1) * pageSize))
    } catch {
      enqueueSnackbar('加载知识点列表失败', { variant: 'error' })
    }
  }, [kpSubjectFilter])

  useEffect(() => {
    if (section === 'knowledge') { setKpPage(0); loadKpPage(0, kpPageSize) }
  }, [section, kpSubjectFilter])

  useEffect(() => {
    if (section === 'knowledge') loadKpPage(kpPage, kpPageSize)
  }, [kpPage, kpPageSize])

  const handleKpPageChange = (_: any, newPage: number) => setKpPage(newPage)
  const handleKpRowsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setKpPageSize(parseInt(e.target.value, 10))
    setKpPage(0)
  }

  // ── User CRUD ────────────────────────────────────────────────────────────────
  const handleSaveUser = async (form: UserFormState) => {
    setSaving(true)
    try {
      if (editingUser) {
        await updateUser(editingUser.id, { role: form.role })
        setUsers((prev) => prev.map((u) => u.id === editingUser.id ? { ...u, role: form.role } : u))
        enqueueSnackbar('用户已更新', { variant: 'success' })
      } else {
        const created = await createUser(form)
        setUsers((prev) => [...prev, {
          id: created.id, email: form.email, nickname: form.nickname,
          role: form.role, is_active: true, created_at: new Date().toISOString(),
        }])
        enqueueSnackbar('用户已创建', { variant: 'success' })
      }
      setUserDialogOpen(false)
      setEditingUser(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '操作失败', { variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return
    setDeleteUserLoading(true)
    try {
      await deleteUser(deleteUserTarget.id)
      setUsers((prev) => prev.filter((u) => u.id !== deleteUserTarget.id))
      enqueueSnackbar('用户已删除', { variant: 'success' })
      setDeleteUserTarget(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '删除失败', { variant: 'error' })
    } finally {
      setDeleteUserLoading(false)
    }
  }

  // ── Subject CRUD ──────────────────────────────────────────────────────────────
  const handleSaveSubject = async (form: SubjectFormState) => {
    setSaving(true)
    try {
      if (editingSubject) {
        const updated = await updateSubject(editingSubject.id, {
          name: form.name, category: form.category, description: form.description,
          year: parseInt(form.year), is_active: form.is_active,
          total_score: parseInt(form.total_score), pass_score: parseInt(form.pass_score),
        })
        setSubjects((prev) => prev.map((s) => s.id === editingSubject.id ? { ...s, ...updated } : s))
        enqueueSnackbar('科目已更新', { variant: 'success' })
      } else {
        const created = await createSubject({
          name: form.name, code: form.code, category: form.category,
          year: parseInt(form.year), total_score: parseInt(form.total_score),
          pass_score: parseInt(form.pass_score),
        })
        setSubjects((prev) => [...prev, { ...created, description: form.description, is_active: form.is_active } as AdminSubject])
        enqueueSnackbar('科目已创建', { variant: 'success' })
      }
      setSubjectDialogOpen(false)
      setEditingSubject(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '操作失败', { variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteSubject = async () => {
    if (!deleteSubjectTarget) return
    setDeleteSubjectLoading(true)
    try {
      await deleteSubject(deleteSubjectTarget.id)
      setSubjects((prev) => prev.filter((s) => s.id !== deleteSubjectTarget.id))
      enqueueSnackbar('科目已删除', { variant: 'success' })
      setDeleteSubjectTarget(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '删除失败', { variant: 'error' })
    } finally {
      setDeleteSubjectLoading(false)
    }
  }

  // ── Question CRUD ─────────────────────────────────────────────────────────────
  const handleSaveQuestion = async (form: QuestionFormState) => {
    setSaving(true)
    try {
      const payload: any = {
        subject_id: form.subject_id, type: form.type, difficulty: form.difficulty,
        content: form.content, answer: form.answer,
        analysis: form.analysis || undefined, source: form.source || undefined,
        year: parseInt(form.year),
      }
      if (form.options.trim()) {
        try { payload.options = JSON.parse(form.options) } catch { /* ignore */ }
      }
      if (editingQuestion) {
        const updated = await updateQuestion(editingQuestion.id, payload)
        setQuestions((prev) => prev.map((q) => q.id === editingQuestion.id ? { ...q, ...updated } : q))
        enqueueSnackbar('题目已更新', { variant: 'success' })
      } else {
        if (!form.options.trim()) {
          enqueueSnackbar('请填写选项 JSON', { variant: 'warning' }); setSaving(false); return
        }
        let parsedOptions: any
        try { parsedOptions = JSON.parse(form.options) } catch {
          enqueueSnackbar('选项不是合法 JSON', { variant: 'error' }); setSaving(false); return
        }
        const created = await createQuestion({ ...payload, options: parsedOptions })
        setQuestions((prev) => [...prev, created])
        enqueueSnackbar('题目已创建', { variant: 'success' })
        setQuestionTotal((t) => t + 1)
      }
      setQuestionDialogOpen(false)
      setEditingQuestion(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '操作失败', { variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteQuestion = async () => {
    if (!deleteQuestionTarget) return
    setDeleteQuestionLoading(true)
    try {
      await deleteQuestion(deleteQuestionTarget.id)
      setQuestions((prev) => prev.filter((q) => q.id !== deleteQuestionTarget.id))
      setQuestionTotal((t) => t - 1)
      enqueueSnackbar('题目已删除', { variant: 'success' })
      setDeleteQuestionTarget(null)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '删除失败', { variant: 'error' })
    } finally {
      setDeleteQuestionLoading(false)
    }
  }

  // ── KnowledgePoint CRUD ──────────────────────────────────────────────────────
  const handleSaveKp = async (form: KpFormState) => {
    setSaving(true)
    try {
      const created = await createKnowledgePoint({
        name: form.name, subject_id: form.subject_id, code: form.code || undefined,
        level: form.level, importance: form.importance, frequency: form.frequency,
      })
      setKnowledgePoints((prev) => [...prev, created])
      setKpTotal((t) => t + 1)
      enqueueSnackbar('知识点已创建', { variant: 'success' })
      setKpDialogOpen(false)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '操作失败', { variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleKpChange = async (questionId: string, kpId: string | null) => {
    setSavingKp(questionId)
    try {
      await updateQuestionKnowledgePoint(questionId, kpId)
      enqueueSnackbar('已更新题目知识点', { variant: 'success' })
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '更新失败', { variant: 'error' })
    } finally {
      setSavingKp(null)
    }
  }

  // ── Seed data ────────────────────────────────────────────────────────────────
  const handleSeed = async () => {
    setSeeding(true)
    try {
      const result = await seedQuestions()
      enqueueSnackbar(`已创建 ${result.created} 道种子题目`, { variant: 'success' })
      setSeedOpen(false)
      loadBaseData()
      if (section === 'questions') loadQuestionsPage(questionPage, questionPageSize)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '种子数据失败', { variant: 'error' })
    } finally {
      setSeeding(false)
    }
  }

  // ── Import handlers ──────────────────────────────────────────────────────────
  const handleFileSelect = async (file: File) => {
    setImportFile(file)
    setImportResult(null)
    try {
      const data = await previewImport(file)
      setImportPreview(data.rows)
    } catch {
      enqueueSnackbar('预览文件失败', { variant: 'error' })
    }
  }

  const handleImportConfirm = async () => {
    if (!importFile) return
    setImporting(true)
    setImportResult(null)
    try {
      const result = await importQuestionsFile(importFile)
      setImportResult(result)
      setImportPreview([])
      setImportFile(null)
      loadBaseData()
      if (section === 'questions') loadQuestionsPage(questionPage, questionPageSize)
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

  // ── AI generate ─────────────────────────────────────────────────────────────
  const handleTypeToggle = (type: string) => {
    setGenTypes((prev) => prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type])
  }

  const handleGenerate = async () => {
    if (!genSubject) { enqueueSnackbar('请先选择科目', { variant: 'warning' }); return }
    if (!genContent.trim()) { enqueueSnackbar('请输入内容', { variant: 'warning' }); return }
    setGenerating(true)
    setGenError(null)
    try {
      const result = await generateQuestionsFromContent({
        content: genContent, subject_id: genSubject, count: genCount, types: genTypes, difficulty: genDifficulty,
      })
      setGenPreview(result.questions)
      enqueueSnackbar(`生成成功，共 ${result.generated} 道题目`, { variant: 'success' })
    } catch (err: any) {
      setGenError(err?.response?.data?.detail || err?.message || '生成失败')
      enqueueSnackbar(genError || '生成失败', { variant: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  const handleBatchImport = async () => {
    if (!genSubject || genPreview.length === 0) return
    try {
      await batchImportGenerated(genPreview, genSubject)
      enqueueSnackbar(`入库成功：${genPreview.length} 道题目已保存`, { variant: 'success' })
      setGenPreview([])
      setGenContent('')
      loadBaseData()
      if (section === 'questions') loadQuestionsPage(questionPage, questionPageSize)
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.detail || '入库失败', { variant: 'error' })
    }
  }

  const handleGenQuestionChange = (index: number, field: keyof GeneratedQuestion, value: any) => {
    setGenPreview((prev) => prev.map((q, i) => i === index ? { ...q, [field]: value } : q))
  }

  // ── Render helpers ───────────────────────────────────────────────────────────
  const sectionTitle = SECTION_META.find((s) => s.key === section)?.label ?? '后台管理'

  // ── Dashboard ────────────────────────────────────────────────────────────────
  const renderDashboard = () => <DashboardSection stats={stats} />

  // ── Users ───────────────────────────────────────────────────────────────────
  const renderUsers = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">用户列表（共 {users.length} 人）</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditingUser(null); setUserDialogOpen(true) }}>
          新建用户
        </Button>
      </Box>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>邮箱</TableCell><TableCell>昵称</TableCell><TableCell>角色</TableCell>
              <TableCell>状态</TableCell><TableCell>注册时间</TableCell><TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} hover>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.nickname || '—'}</TableCell>
                <TableCell>
                  <Chip label={u.role === 'admin' ? '管理员' : '学生'} size="small" color={u.role === 'admin' ? 'primary' : 'default'} />
                </TableCell>
                <TableCell>
                  <Chip icon={u.is_active ? <CheckCircleIcon /> : <CancelIcon />}
                    label={u.is_active ? '启用' : '禁用'} size="small" color={u.is_active ? 'success' : 'error'} />
                </TableCell>
                <TableCell>{new Date(u.created_at).toLocaleString('zh-CN')}</TableCell>
                <TableCell align="right">
                  <Tooltip title="编辑"><IconButton size="small" onClick={() => { setEditingUser(u); setUserDialogOpen(true) }}>
                    <EditIcon /></IconButton></Tooltip>
                  {u.id !== user?.id && (
                    <Tooltip title="删除"><IconButton size="small" color="error" onClick={() => setDeleteUserTarget(u)}>
                      <DeleteIcon /></IconButton></Tooltip>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )

  
  // ── Question Detail Dialog ───────────────────────────────────────────────────
  const renderQuestionDetail = () => {
    const q = detailQuestion
    if (!q) return null
    const subj = subjects.find((s) => s.id === q.subject_id)
    let parsedOptions: Record<string, string> = {}
    if (q.options) {
      try { parsedOptions = typeof q.options === 'object' ? q.options as any : JSON.parse(q.options as any) }
      catch { parsedOptions = {} }
    }
    const isChoice = ['single_choice', 'multiple_choice'].includes(q.type)
    return (
      <Dialog open={!!detailQuestion} onClose={() => setDetailQuestion(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          题目详情
          <Box sx={{ flexGrow: 1 }} />
          <Chip label={subj?.name ?? '未知科目'} size="small" />
          <Chip label={getTypeLabel(q.type)} size="small" />
          <Chip label={q.difficulty} size="small" color={getDifficultyColor(q.difficulty) as any} />
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper variant="outlined" sx={{ p: 2, bgcolor: 'grey.50' }}>
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>题干</Typography>
            <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>{q.content}</Typography>
          </Paper>
          {isChoice && Object.keys(parsedOptions).length > 0 && (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>选项</Typography>
              {Object.entries(parsedOptions).map(([k, v]) => (
                <Box key={k} sx={{ display: 'flex', gap: 1, mb: 0.5 }}>
                  <Typography sx={{ fontWeight: 'bold', minWidth: 24 }}>{k}.</Typography>
                  <Typography sx={{ whiteSpace: 'pre-wrap' }}>{v}</Typography>
                </Box>
              ))}
            </Paper>
          )}
          <Paper variant="outlined" sx={{ p: 2, bgcolor: 'success.light', borderColor: 'success.main' }}>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>答案</Typography>
            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>{q.answer}</Typography>
          </Paper>
          {q.analysis && (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>解析</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{q.analysis}</Typography>
            </Paper>
          )}
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            {q.source && <Chip label={'来源: ' + q.source} size="small" variant="outlined" />}
            {q.year && <Chip label={'年份: ' + String(q.year)} size="small" variant="outlined" />}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailQuestion(null)}>关闭</Button>
          <Button variant="outlined" startIcon={<EditIcon />} onClick={() => {
            setDetailQuestion(null)
            setEditingQuestion(q)
            setQuestionDialogOpen(true)
          }}>编辑</Button>
        </DialogActions>
      </Dialog>
    )
  }

// ── Questions (paginated) ───────────────────────────────────────────────────
  const renderQuestions = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">题目列表（共 {questionTotal} 道）</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="outlined" size="small" onClick={() => setSeedOpen(true)}>种子数据</Button>
          <Button variant="contained" startIcon={<AddIcon />} size="small"
            onClick={() => { setEditingQuestion(null); setQuestionDialogOpen(true) }}>新建题目</Button>
        </Box>
      </Box>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>科目</TableCell><TableCell>题型</TableCell><TableCell>难度</TableCell>
              <TableCell sx={{ maxWidth: 280 }}>题干</TableCell>
              <TableCell>答案</TableCell><TableCell>来源</TableCell><TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {questions.map((q) => {
              const subj = subjects.find((s) => s.id === q.subject_id)
              return (
                <TableRow key={q.id} hover>
                  <TableCell sx={{ maxWidth: 120 }}>
                    <Chip label={subj?.name ?? q.subject_id.slice(0, 8)} size="small" />
                  </TableCell>
                  <TableCell><Chip label={getTypeLabel(q.type)} size="small" /></TableCell>
                  <TableCell><Chip label={q.difficulty} size="small" color={getDifficultyColor(q.difficulty) as any} /></TableCell>
                  <TableCell sx={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {q.content.length > 50 ? q.content.slice(0, 50) + '…' : q.content}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 100 }}>{q.answer}</TableCell>
                  <TableCell>{q.source || '—'}</TableCell>
                  <TableCell align="right">
                    <Tooltip title="查看详情"><IconButton size="small" onClick={() => setDetailQuestion(q)}>
                      <QuizIcon /></IconButton></Tooltip>
                    <Tooltip title="编辑"><IconButton size="small" onClick={() => { setEditingQuestion(q); setQuestionDialogOpen(true) }}>
                      <EditIcon /></IconButton></Tooltip>
                    <Tooltip title="删除"><IconButton size="small" color="error" onClick={() => setDeleteQuestionTarget(q)}>
                      <DeleteIcon /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={questionTotal}
        page={questionPage}
        onPageChange={handleQuestionPageChange}
        rowsPerPage={questionPageSize}
        onRowsPerPageChange={handleQuestionRowsChange}
        rowsPerPageOptions={[10, 20, 50, 100, { label: '全部', value: -1 }]}
        labelRowsPerPage="每页:"
        labelDisplayedRows={({ from, to, count }) => `${from}-${to} 共 ${count}`}
      />
    </Box>
  )

  // ── Subjects ────────────────────────────────────────────────────────────────
  const renderSubjects = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">科目列表（共 {subjects.length} 科）</Typography>
        <Button variant="contained" startIcon={<AddIcon />}
          onClick={() => { setEditingSubject(null); setSubjectDialogOpen(true) }}>新建科目</Button>
      </Box>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>代码</TableCell><TableCell>名称</TableCell><TableCell>分类</TableCell>
              <TableCell>年份</TableCell><TableCell>总分</TableCell><TableCell>及格线</TableCell>
              <TableCell>状态</TableCell><TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {subjects.map((s) => (
              <TableRow key={s.id} hover>
                <TableCell><Chip label={s.code} size="small" variant="outlined" /></TableCell>
                <TableCell>{s.name}</TableCell>
                <TableCell><Chip label={getCategoryLabel(s.category)} size="small" /></TableCell>
                <TableCell>{s.year}</TableCell>
                <TableCell>{s.total_score}</TableCell>
                <TableCell>{s.pass_score ?? 60}</TableCell>
                <TableCell>
                  <Chip label={s.is_active === false ? '禁用' : '启用'} size="small"
                    color={s.is_active === false ? 'default' : 'success'} />
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="编辑"><IconButton size="small" onClick={() => { setEditingSubject(s); setSubjectDialogOpen(true) }}>
                    <EditIcon /></IconButton></Tooltip>
                  <Tooltip title="删除"><IconButton size="small" color="error" onClick={() => setDeleteSubjectTarget(s)}>
                    <DeleteIcon /></IconButton></Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )

  // ── Knowledge / 知识点管理 (paginated) ──────────────────────────────────────
  const renderKnowledge = () => (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel>按科目筛选</InputLabel>
          <Select label="按科目筛选" value={kpSubjectFilter}
            onChange={(e) => { setKpSubjectFilter(e.target.value); setKpPage(0) }}>
            <MenuItem value="">全部科目</MenuItem>
            {subjects.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </Select>
        </FormControl>
        <Typography variant="body2" color="text.secondary">共 {kpTotal} 个知识点</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} size="small"
          onClick={() => { setEditingKp(null); setKpDialogOpen(true) }}>
          新建知识点
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 2 }}>
        知识点用于关联题目，帮助分析考生薄弱环节。新建题目时可同时指定归属知识点。
      </Alert>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>知识点名称</TableCell>
              <TableCell>所属科目</TableCell>
              <TableCell>编码</TableCell>
              <TableCell>章节</TableCell>
              <TableCell>重要度</TableCell>
              <TableCell>考频</TableCell>
              <TableCell>关联题目</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {knowledgePoints.map((k) => (
              <TableRow key={k.id} hover>
                <TableCell sx={{ fontWeight: 500 }}>{k.name}</TableCell>
                <TableCell>
                  <Chip label={getSubjectName(subjects, k.subject_id)} size="small" />
                </TableCell>
                <TableCell>{k.code || '—'}</TableCell>
                <TableCell>{getLevelLabel(k.level)}</TableCell>
                <TableCell>
                  <Chip label={`★ ${k.importance}`} size="small"
                    color={k.importance >= 4 ? 'error' : k.importance >= 3 ? 'warning' : 'default'} />
                </TableCell>
                <TableCell>{k.frequency}</TableCell>
                <TableCell>
                  <Chip label={`${k.question_count ?? 0} 题`} size="small"
                    color={(k.question_count ?? 0) === 0 ? 'warning' : 'success'} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={kpTotal}
        page={kpPage}
        onPageChange={handleKpPageChange}
        rowsPerPage={kpPageSize}
        onRowsPerPageChange={handleKpRowsChange}
        rowsPerPageOptions={[10, 20, 50, { label: '全部', value: -1 }]}
        labelRowsPerPage="每页:"
        labelDisplayedRows={({ from, to, count }) => `${from}-${to} 共 ${count}`}
      />
    </Box>
  )

  // ── Import ─────────────────────────────────────────────────────────────────
  const handleDownloadTemplate = async () => {
    try { await downloadImportTemplate() } catch { enqueueSnackbar('模板下载失败', { variant: 'error' }) }
  }

  const renderImport = () => (
    <Box>
      {/* Excel/CSV 批量导入 */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>📥 Excel / CSV 批量导入题库</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            下载模板，按要求填写后上传。支持 .xlsx / .csv。
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Button variant="outlined" onClick={handleDownloadTemplate}>下载导入模板</Button>
            <Button variant="contained" component="label">
              选择文件并预览
              <input hidden type="file" accept=".xlsx,.csv"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f) }} />
            </Button>
            {importFile && (
              <Button variant="contained" color="success" disabled={importing || importPreview.length === 0}
                onClick={handleImportConfirm}>
                {importing ? '导入中…' : `确认导入（${importPreview.length}）`}
              </Button>
            )}
          </Box>
          {importPreview.length > 0 && (
            <TableContainer component={Paper} sx={{ maxHeight: 360 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>行</TableCell><TableCell>科目代码</TableCell>
                    <TableCell>题型</TableCell><TableCell>难度</TableCell>
                    <TableCell sx={{ maxWidth: 280 }}>题干</TableCell>
                    <TableCell>答案</TableCell><TableCell>状态</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {importPreview.map((row) => (
                    <TableRow key={row.row_num}
                      sx={row.parsed._valid === 'true' ? {} : { bgcolor: 'error.light' }}>
                      <TableCell>{row.row_num}</TableCell>
                      <TableCell>{row.parsed.subject_code}</TableCell>
                      <TableCell>{row.parsed.type}</TableCell>
                      <TableCell>{row.parsed.difficulty}</TableCell>
                      <TableCell sx={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.parsed.content}
                      </TableCell>
                      <TableCell>{row.parsed.answer}</TableCell>
                      <TableCell>
                        {row.parsed._valid === 'true'
                          ? <Chip label="有效" size="small" color="success" />
                          : <Chip label={row.parsed._error || '无效'} size="small" color="error" />}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {importResult && (
            <Alert severity={importResult.errors.length > 0 ? 'warning' : 'success'} sx={{ mt: 2 }}>
              导入完成：新建 {importResult.created}，更新 {importResult.updated}，跳过 {importResult.skipped}
              {importResult.errors.length > 0 && (
                <Box component="ul" sx={{ m: 0, pl: 2 }}>
                  {importResult.errors.slice(0, 10).map((e, i) => <li key={i}>第 {e.row} 行：{e.message}</li>)}
                </Box>
              )}
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* AI 内容生成 */}
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2 }}>🤖 AI 从内容生成题目</Typography>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>科目</InputLabel>
              <Select label="科目" value={genSubject} onChange={(e) => setGenSubject(e.target.value)}>
                {subjects.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>难度</InputLabel>
              <Select label="难度" value={genDifficulty} onChange={(e) => setGenDifficulty(e.target.value)}>
                {DIFFICULTIES.map((d) => <MenuItem key={d.value} value={d.value}>{d.label}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField label="数量" type="number" size="small" value={genCount}
              onChange={(e) => setGenCount(parseInt(e.target.value) || 5)} sx={{ width: 80 }} />
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
            {QUESTION_TYPES.map((t) => (
              <Chip key={t.value} label={t.label} onClick={() => handleTypeToggle(t.value)}
                color={genTypes.includes(t.value) ? 'primary' : 'default'}
                variant={genTypes.includes(t.value) ? 'filled' : 'outlined'} />
            ))}
          </Box>
          <TextField label="输入内容（教材文字、考纲等）" value={genContent}
            onChange={(e) => setGenContent(e.target.value)} fullWidth multiline rows={4} sx={{ mb: 2 }}
            placeholder="粘贴题目相关的教材内容、考纲描述等，AI 将据此生成模拟题目…" />
          {genError && <Alert severity="error" sx={{ mb: 2 }}>{genError}</Alert>}
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button variant="contained" onClick={handleGenerate} disabled={generating}>
              {generating ? '生成中…' : '生成题目'}
            </Button>
            {genPreview.length > 0 && (
              <Button variant="outlined" color="success" onClick={handleBatchImport}>
                全部入库 ({genPreview.length})
              </Button>
            )}
          </Box>
          {genPreview.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle1" sx={{ mb: 1 }}>生成预览</Typography>
              {genPreview.map((q, idx) => (
                <Paper key={idx} sx={{ p: 2, mb: 2 }}>
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    <Chip label={getTypeLabel(q.type)} size="small" />{' '}
                    <Chip label={q.difficulty} size="small" color={getDifficultyColor(q.difficulty) as any} />
                  </Typography>
                  <TextField label="题干" value={q.content} fullWidth size="small"
                    onChange={(e) => handleGenQuestionChange(idx, 'content', e.target.value)} sx={{ mb: 1 }} />
                  <TextField label="答案" value={q.answer} fullWidth size="small"
                    onChange={(e) => handleGenQuestionChange(idx, 'answer', e.target.value)} />
                </Paper>
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  )

  // ── Render ───────────────────────────────────────────────────────────────────
  if (!isAdmin) return null
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <LinearProgress sx={{ width: 400 }} />
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <Drawer
        variant="permanent"
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            boxSizing: 'border-box',
            top: 0,
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            borderRight: '1px solid',
            borderColor: 'divider',
          },
        }}
      >
        {/* Brand header */}
        <Box sx={{ px: 2.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Avatar sx={{ bgcolor: 'primary.main', width: 38, height: 38 }}><MenuBookIcon fontSize="small" /></Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>考研刷题平台</Typography>
            <Typography variant="caption" color="text.secondary">管理后台</Typography>
          </Box>
        </Box>

        {/* Nav */}
        <List sx={{ flexGrow: 1, px: 1.5, py: 1.5 }}>
          {SECTION_META.map((item) => {
            const active = section === item.key
            return (
              <ListItem key={item.key} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton selected={active} onClick={() => setSection(item.key)}
                  sx={{
                    borderRadius: 2,
                    mx: 0.5,
                    '&.Mui-selected': { bgcolor: 'primary.light', color: 'primary.dark', fontWeight: 600 },
                    '&.Mui-selected:hover': { bgcolor: 'primary.light' },
                    '&.Mui-selected .MuiListItemIcon-root': { color: 'primary.dark' },
                  }}>
                  <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              </ListItem>
            )
          })}
        </List>

        {/* User footer */}
        <Box sx={{ px: 2, py: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ bgcolor: 'grey.400', width: 32, height: 32, fontSize: 14 }}>
            {((user?.email || 'A')[0] || 'A').toUpperCase()}
          </Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{user?.email}</Typography>
            <Typography variant="caption" color="text.secondary">管理员</Typography>
          </Box>
          <Tooltip title="退出登录">
            <IconButton size="small" onClick={() => { logout(); navigate('/login') }}>
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Drawer>

      {/* Main content */}
      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top bar */}
        <Box sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider', px: 3, py: 1.5, display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700 }}>{sectionTitle}</Typography>
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => {
            loadBaseData()
            if (section === 'questions') loadQuestionsPage(questionPage, questionPageSize)
            if (section === 'knowledge') loadKpPage(kpPage, kpPageSize)
          }} size="small">刷新</Button>
        </Box>

        {/* Page content */}
        <Box sx={{ flexGrow: 1, p: 3 }}>
          {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
          {section === 'dashboard'   && renderDashboard()}
          {section === 'users'       && renderUsers()}
          {section === 'questions'  && renderQuestions()}
          {section === 'subjects'   && renderSubjects()}
          {section === 'knowledge'   && renderKnowledge()}
          {section === 'import'     && renderImport()}
        </Box>
      </Box>

      {/* Question Detail */}
      {renderQuestionDetail()}

      {/* ── Dialogs ─────────────────────────────────────────────────────────── */}
      <UserDialog
        open={userDialogOpen} editing={!!editingUser}
        initial={editingUser ? { email: editingUser.email, password: '', nickname: editingUser.nickname ?? '', role: editingUser.role as 'student' | 'admin' } : undefined}
        onSave={handleSaveUser}
        onClose={() => { setUserDialogOpen(false); setEditingUser(null) }}
      />
      <ConfirmDialog
        open={!!deleteUserTarget} title="删除用户"
        message={`确定要删除用户「${deleteUserTarget?.email}」吗？此操作不可恢复。`}
        loading={deleteUserLoading} onConfirm={handleDeleteUser}
        onClose={() => setDeleteUserTarget(null)}
      />

      <SubjectDialog
        open={subjectDialogOpen} editing={!!editingSubject}
        initial={editingSubject ? {
          name: editingSubject.name, code: editingSubject.code, category: editingSubject.category,
          year: String(editingSubject.year), total_score: String(editingSubject.total_score),
          pass_score: String(editingSubject.pass_score ?? 60), description: '', is_active: editingSubject.is_active,
        } : undefined}
        onSave={handleSaveSubject}
        onClose={() => { setSubjectDialogOpen(false); setEditingSubject(null) }}
      />
      <ConfirmDialog
        open={!!deleteSubjectTarget} title="删除科目"
        message={`确定要删除科目「${deleteSubjectTarget?.name}」吗？该操作将同时删除所有关联题目。`}
        loading={deleteSubjectLoading} onConfirm={handleDeleteSubject}
        onClose={() => setDeleteSubjectTarget(null)}
      />

      <QuestionDialog
        open={questionDialogOpen} editing={!!editingQuestion}
        initial={editingQuestion ? questionFormFromQ(editingQuestion) : undefined}
        subjects={subjects}
        onSave={handleSaveQuestion}
        onClose={() => { setQuestionDialogOpen(false); setEditingQuestion(null) }}
      />
      <ConfirmDialog
        open={!!deleteQuestionTarget} title="删除题目"
        message="确定要删除该题目吗？此操作不可恢复。"
        loading={deleteQuestionLoading} onConfirm={handleDeleteQuestion}
        onClose={() => setDeleteQuestionTarget(null)}
      />

      <KpDialog
        open={kpDialogOpen} editing={!!editingKp}
        initial={editingKp ? {
          name: editingKp.name, subject_id: editingKp.subject_id, code: editingKp.code ?? '',
          level: editingKp.level ?? 1, importance: editingKp.importance ?? 3, frequency: editingKp.frequency ?? 1,
        } : undefined}
        subjects={subjects}
        onSave={handleSaveKp}
        onClose={() => { setKpDialogOpen(false); setEditingKp(null) }}
      />

      {/* Seed dialog */}
      <Dialog open={seedOpen} onClose={() => setSeedOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>种子数据</DialogTitle>
        <DialogContent><Typography>将创建政治、数学、英语、专业课各 5 道示例题目，帮助快速体验平台功能。</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setSeedOpen(false)} disabled={seeding}>取消</Button>
          <Button variant="contained" onClick={handleSeed} disabled={seeding}>{seeding ? '创建中…' : '确认创建'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
