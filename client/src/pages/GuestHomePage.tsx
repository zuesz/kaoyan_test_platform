import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Container, Box, Typography, Paper, Grid, Button,
  Card, CardContent, CardActionArea, FormControl, InputLabel, Select, MenuItem,
  Alert, CircularProgress, Chip, Divider, Checkbox, ListItemText,
  Stack, Stepper, Step, StepLabel,
  ToggleButton, ToggleButtonGroup,
} from '@mui/material'
import {
  BarChart as StatsIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Quiz as ExamIcon,
  Login as LoginIcon,
  Check as CheckIcon,
  School as SchoolIcon,
} from '@mui/icons-material'
import { getSubjects, getQuestionCount, Subject } from '../services/subjectService'
import { startTest, getSessionDetail } from '../services/testService'
import { loadHomeConfig, saveHomeConfig } from '../utils/homeConfig'

// ── 常量定义 ──────────────────────────────────────────────

const MAJOR_CATEGORIES = [
  { value: 'engineering', label: '理工类',  desc: '考数学一/二 + 计算机408' },
  { value: 'business',    label: '经管类',  desc: '考数学三 + 经管专业课' },
  { value: 'liberal',     label: '文科类',  desc: '不考数学，法律硕士或文科专业课' },
  { value: 'other',       label: '其他专业', desc: '艺体/医学/法学等' },
]

// 各专业类型 → 对应的专业课列表（subjectId 从后端 getSubjects 获取后再匹配）
const MAJOR_SPECIALIZED: Record<string, { code: string; label: string; desc: string }[]> = {
  engineering: [{ code: 'computer_408', label: '计算机408', desc: '统考计算机基础综合' }],
  business:    [
    { code: '396', label: '经济类联考(396)',  desc: '396经济类联考' },
    { code: '199', label: '管理类联考(199)',  desc: '199管理类联考' },
    { code: '431', label: '金融学综合(431)',  desc: '431金融学综合' },
  ],
  liberal:    [{ code: 'law_base', label: '法学基础',  desc: '法学硕士基础课' }],
  other:      [
    { code: '396', label: '经济类联考(396)',  desc: '396经济类联考' },
    { code: '199', label: '管理类联考(199)',  desc: '199管理类联考' },
  ],
}

// ── 考研各科参考题量（参考考研真题结构，按实际题库可用量取 min）───
interface QuestionTypeCount { name: string; count: number }
interface KaoyanPlan { total: number; types: QuestionTypeCount[] }

const KAOYAN_PLANS: Record<string, KaoyanPlan> = {
  political_2024: { total: 38, types: [
    { name: '单选题', count: 16 },
    { name: '多选题', count: 17 },
    { name: '分析题', count: 5 },
  ]},
  english_1:      { total: 48, types: [
    { name: '完形填空', count: 20 },
    { name: '阅读理解', count: 20 },
    { name: '翻译',     count: 1 },
    { name: '写作',     count: 1 },
  ]},
  english_2:      { total: 48, types: [
    { name: '完形填空', count: 20 },
    { name: '阅读理解', count: 20 },
    { name: '翻译',     count: 1 },
    { name: '写作',     count: 1 },
  ]},
  math_1:         { total: 22, types: [
    { name: '选择题', count: 14 },
    { name: '填空题', count: 6 },
    { name: '解答题', count: 2 },
  ]},
  math_2:         { total: 22, types: [
    { name: '选择题', count: 10 },
    { name: '填空题', count: 6 },
    { name: '解答题', count: 6 },
  ]},
  math_3:         { total: 22, types: [
    { name: '选择题', count: 8 },
    { name: '填空题', count: 6 },
    { name: '解答题', count: 8 },
  ]},
  computer_408:   { total: 47, types: [
    { name: '选择题', count: 40 },
    { name: '综合题', count: 7 },
  ]},
  '396':          { total: 57, types: [
    { name: '数学基础', count: 35 },
    { name: '逻辑基础', count: 20 },
    { name: '写作',     count: 2 },
  ]},
  '199':          { total: 57, types: [
    { name: '数学基础', count: 25 },
    { name: '逻辑基础', count: 30 },
    { name: '写作',     count: 2 },
  ]},
  '431':          { total: 38, types: [
    { name: '选择题', count: 20 },
    { name: '计算题', count: 10 },
    { name: '简答题', count: 8 },
  ]},
  law_base:       { total: 40, types: [
    { name: '选择题', count: 20 },
    { name: '简答题', count: 12 },
    { name: '论述题', count: 8 },
  ]},
}

function getKaoyanPlan(sub: Subject): KaoyanPlan {
  return KAOYAN_PLANS[sub.code] || { total: 40, types: [{ name: '题', count: 40 }] }
}
function planCountForSubject(sub: Subject, available: number): number {
  return Math.min(getKaoyanPlan(sub).total, available)
}

// ── 组件 ──────────────────────────────────────────────────

export default function GuestHomePage() {
  // 从 sessionStorage 恢复测试配置：若有完整配置（已选科目），直接恢复到配置页 Step 2
  const savedConfig = useMemo(() => loadHomeConfig(), [])

  const [majorCategory, setMajorCategory] = useState(savedConfig?.majorCategory ?? '')
  const [step, setStep] = useState(savedConfig ? 2 : 0)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectMap, setSubjectMap] = useState<Record<string, Subject>>({})
  const [subjectCountMap, setSubjectCountMap] = useState<Record<string, number>>({})
  const [loadingSubjects, setLoadingSubjects] = useState(false)
  const [subjectError, setSubjectError] = useState('')
  const [englishOn, setEnglishOn] = useState(savedConfig?.englishOn ?? true)
  const [englishType, setEnglishType] = useState<'english_1' | 'english_2'>(savedConfig?.englishType ?? 'english_1')
  const [mathOn, setMathOn] = useState(savedConfig?.mathOn ?? true)
  const [mathType, setMathType] = useState<'math_1' | 'math_2' | 'math_3'>(savedConfig?.mathType ?? 'math_1')
  const [selectedSpecialized, setSelectedSpecialized] = useState(savedConfig?.selectedSpecialized ?? '')
  const [subjectOrder, setSubjectOrder] = useState<string[]>(savedConfig?.subjectOrder ?? [])
  // Step 2 状态（报考类型）
  const [degreeType, setDegreeType] = useState<'academic' | 'professional'>(savedConfig?.degreeType ?? 'academic')
  // Step 2 各科完成状态（测完后显示「测试完毕」）
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(savedConfig?.doneMap ?? {})
  // 开始测试
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')

  // 持久化测试配置：返回首页时可直接恢复配置页（Step 2）与各科完成状态
  useEffect(() => {
    saveHomeConfig({
      majorCategory, step, degreeType, englishOn, englishType,
      mathOn, mathType, selectedSpecialized, subjectOrder, doneMap,
    })
  }, [majorCategory, step, degreeType, englishOn, englishType, mathOn, mathType, selectedSpecialized, subjectOrder, doneMap])

  const navigate = useNavigate()

  // 加载科目列表（Step 1 选科 + Step 2 配置页恢复时都需要科目数据）
  useEffect(() => {
    if (step === 0) return
    setLoadingSubjects(true)
    getSubjects()
      .then(subs => {
        const active = subs.filter((s: Subject) => s.is_active !== false)
        setSubjects(active)
        const map: Record<string, Subject> = {}
        for (const s of active) map[s.id] = s
        setSubjectMap(map)
        return active
      })
      .then((subs: Subject[]) =>
        Promise.all(
          subs.map(async (s: Subject) => {
            try {
              const count = await getQuestionCount(s.id)
              return { id: s.id, count }
            } catch { return { id: s.id, count: 0 } }
          })
        )
      )
      .then(counts => {
        const m: Record<string, number> = {}
        for (const { id, count } of counts) m[id] = count
        setSubjectCountMap(m)
      })
      .catch(() => setSubjectError('加载科目失败，请刷新重试'))
      .finally(() => setLoadingSubjects(false))
  }, [step])

  // 专业课列表（Step 1）
  const specializedSubjects: { label: string; desc: string; subjectId: string }[] = []
  if (majorCategory) {
    for (const sp of (MAJOR_SPECIALIZED[majorCategory] || [])) {
      const found = Object.values(subjectMap).find(s => s.code === sp.code)
      if (found) {
        const count = subjectCountMap[found.id] || 0
        if (count > 0) specializedSubjects.push({ label: sp.label, desc: sp.desc, subjectId: found.id })
      }
    }
  }

  // 计算 subjectOrder
  useEffect(() => {
    if (!step || !majorCategory) return
    const ids: string[] = []
    const pol = Object.values(subjectMap).find((s: Subject) => s.category === 'political')
    const eng = Object.values(subjectMap).find((s: Subject) => s.code === englishType)
    const mth = Object.values(subjectMap).find((s: Subject) => s.code === mathType)
    if (pol) ids.push(pol.id)
    if (englishOn && eng) ids.push(eng.id)
    if (mathOn && mth && majorCategory !== 'liberal' && majorCategory !== 'other') ids.push(mth.id)
    if (selectedSpecialized) ids.push(selectedSpecialized)
    setSubjectOrder([...new Set(ids)])
  }, [step, majorCategory, englishOn, englishType, mathOn, mathType, selectedSpecialized, subjectMap])

  // 摘要计算
  const orderedSubjects = subjectOrder
    .map(id => subjectMap[id])
    .filter(Boolean) as Subject[]
  const totalQuestions = subjectOrder.reduce((sum, id) => {
    const sub = subjectMap[id]
    return sum + (sub ? planCountForSubject(sub, subjectCountMap[id] || 0) : 0)
  }, 0)

  // 开始测试
  // ─── 渲染 ─────────────────────────────────────────────
  const stepLabels = ['选择专业', '选择科目', '配置与开始']
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f0f4f8' }}>
      {/* 顶部导航栏 */}
      <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 2, px: 3, mb: 4 }}>
        <Container maxWidth="lg">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h5" fontWeight="bold">📝 考研全科刷题平台</Typography>
              <Typography variant="body2" sx={{ opacity: 0.85 }}>无需登录，随时开始</Typography>
            </Box>
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg">
        <Stepper activeStep={step} sx={{ mb: 4 }} alternativeLabel>
          {stepLabels.map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
        </Stepper>

        {/* ── Step 0: 选择专业类型 ── */}
        {step === 0 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>请选择你的专业类型</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              根据专业类型，我们将为你推荐合适的考试科目组合
            </Typography>
            <Grid container spacing={2}>
              {MAJOR_CATEGORIES.map(cat => (
                <Grid item xs={12} sm={6} key={cat.value}>
                  <Card sx={{
                    border: majorCategory === cat.value ? '2px solid' : '1px solid transparent',
                    borderColor: majorCategory === cat.value ? 'primary.main' : 'divider',
                    transition: 'all 0.2s',
                  }}>
                    <CardActionArea onClick={() => setMajorCategory(cat.value)}>
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="h6" fontWeight="bold">{cat.label}</Typography>
                          {majorCategory === cat.value && <Chip label="已选" color="primary" size="small" />}
                        </Box>
                        <Typography variant="body2" color="text.secondary">{cat.desc}</Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" size="large" disabled={!majorCategory} onClick={() => setStep(1)}>
                下一步：选择科目 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ── Step 1: 选择科目（左侧科目+右侧摘要） ── */}
        {step === 1 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>选择要测试的科目</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              根据「{MAJOR_CATEGORIES.find(c => c.value === majorCategory)?.label}」推荐科目，可自行调整
            </Typography>
            {subjectError && <Alert severity="error" sx={{ mb: 2 }}>{subjectError}</Alert>}
            {loadingSubjects ? (
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <CircularProgress />
                <Typography sx={{ mt: 2 }} color="text.secondary">加载科目中…</Typography>
              </Box>
            ) : (
              <Grid container spacing={3} alignItems="flex-start">
                <Grid item xs={12} md={7}>
                  {/* 政治（固定勾选） */}
                  <Paper sx={{ p: 2, mb: 2, bgcolor: '#f5f5f5' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, borderRadius: '4px', bgcolor: 'primary.main', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CheckIcon sx={{ color: 'white', fontSize: 14 }} />
                        </Box>
                        <Typography fontWeight="bold">政治</Typography>
                        <Chip label="必考" size="small" color="primary" variant="outlined" />
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        {subjectCountMap[Object.values(subjectMap).find((s: Subject) => s.category === 'political')?.id || ''] || 0} 题
                      </Typography>
                    </Box>
                  </Paper>

                  {/* 英语 */}
                  <Paper sx={{ p: 2, mb: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: englishOn ? 2 : 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer' }} onClick={() => setEnglishOn(v => !v)}>
                        <Box sx={{
                          width: 20, height: 20, borderRadius: '4px',
                          bgcolor: englishOn ? 'primary.main' : 'transparent',
                          border: '2px solid', borderColor: englishOn ? 'primary.main' : 'grey.400',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
                        }}>
                          {englishOn && <CheckIcon sx={{ color: 'white', fontSize: 14 }} />}
                        </Box>
                        <Typography fontWeight="bold">英语</Typography>
                      </Box>
                      {englishOn && (
                        <FormControl size="small" sx={{ minWidth: 120 }}>
                          <Select value={englishType} onChange={e => setEnglishType(e.target.value as 'english_1' | 'english_2')}>
                            <MenuItem value="english_1">英语（一）</MenuItem>
                            <MenuItem value="english_2">英语（二）</MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    </Box>
                    {englishOn && (
                      <Typography variant="caption" color="text.secondary">
                        {subjectCountMap[Object.values(subjectMap).find((s: Subject) => s.code === englishType)?.id || ''] || 0} 题可用
                      </Typography>
                    )}
                  </Paper>

                  {/* 数学（工程/经管可选；文科/其他不考） */}
                  {majorCategory === 'engineering' || majorCategory === 'business' ? (
                    <Paper sx={{ p: 2, mb: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: mathOn ? 2 : 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer' }} onClick={() => setMathOn(v => !v)}>
                          <Box sx={{
                            width: 20, height: 20, borderRadius: '4px',
                            bgcolor: mathOn ? 'primary.main' : 'transparent',
                            border: '2px solid', borderColor: mathOn ? 'primary.main' : 'grey.400',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
                          }}>
                            {mathOn && <CheckIcon sx={{ color: 'white', fontSize: 14 }} />}
                          </Box>
                          <Typography fontWeight="bold">数学</Typography>
                          <Chip label={majorCategory === 'engineering' ? '数学一/二' : '数学三'} size="small" color="info" variant="outlined" />
                        </Box>
                        {mathOn && (
                          <FormControl size="small" sx={{ minWidth: 140 }}>
                            <InputLabel>数学类型</InputLabel>
                            <Select label="数学类型" value={mathType} onChange={e => setMathType(e.target.value as 'math_1' | 'math_2' | 'math_3')}>
                              <MenuItem value="math_1" disabled={majorCategory !== 'engineering'}>数学（一）{majorCategory !== 'engineering' && '(本专业不考)'}</MenuItem>
                              <MenuItem value="math_2" disabled={majorCategory !== 'engineering'}>数学（二）{majorCategory !== 'engineering' && '(本专业不考)'}</MenuItem>
                              <MenuItem value="math_3" disabled={majorCategory === 'engineering'}>数学（三）{majorCategory === 'engineering' && '(本专业不考)'}</MenuItem>
                            </Select>
                          </FormControl>
                        )}
                      </Box>
                      {mathOn && (
                        <Typography variant="caption" color="text.secondary">
                          {subjectCountMap[Object.values(subjectMap).find((s: Subject) => s.code === mathType)?.id || ''] || 0} 题可用
                        </Typography>
                      )}
                    </Paper>
                  ) : (
                    <Paper sx={{ p: 2, mb: 2, bgcolor: '#fafafa' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, borderRadius: '4px', bgcolor: 'grey.300', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <CheckIcon sx={{ color: 'white', fontSize: 14 }} />
                        </Box>
                        <Typography fontWeight="bold">数学</Typography>
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        {majorCategory === 'liberal' ? '文科类专业不考数学' : '该类专业不考数学'}
                      </Typography>
                    </Paper>
                  )}

                  {/* 专业课 */}
                  <FormControl fullWidth sx={{ mt: 1 }}>
                    <Select
                      displayEmpty
                      value={selectedSpecialized}
                      onChange={e => setSelectedSpecialized(e.target.value as string)}
                      renderValue={(selected: string) =>
                        !selected ? '请选择专业课（仅选一科）'
                          : (specializedSubjects.find(sp => sp.subjectId === selected)?.label || '请选择专业课')
                      }
                    >
                      {specializedSubjects.map(sp => {
                        const count = subjectCountMap[sp.subjectId] || 0
                        return (
                          <MenuItem key={sp.subjectId} value={sp.subjectId}>
                            <ListItemText primary={sp.label} secondary={`${sp.desc}（${count > 0 ? `${count} 题` : '暂无题目'}）`} />
                          </MenuItem>
                        )
                      })}
                    </Select>
                    {specializedSubjects.length === 0 && (
                      <Typography variant="caption" color="text.secondary">暂无题库可选专业课</Typography>
                    )}
                  </FormControl>
                </Grid>

                {/* 右侧：实时摘要 */}
                <Grid item xs={12} md={5}>
                  <Paper sx={{ p: 2, position: 'sticky', top: 16 }}>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>📋 答题顺序预览</Typography>
                    {orderedSubjects.length === 0 ? (
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>暂无科目</Typography>
                    ) : (
                      <Stack spacing={1} sx={{ mb: 2 }}>
                        {orderedSubjects.map((sub, idx) => (
                          <Box key={sub.id} sx={{
                            display: 'flex', gap: 1, alignItems: 'center', p: 1, borderRadius: 1,
                            bgcolor: sub.category === 'political' ? 'primary.50' : sub.category === 'specialized' ? 'secondary.50' : 'grey.100',
                            borderLeft: '3px solid',
                            borderLeftColor: sub.category === 'political' ? 'primary.main' : sub.category === 'specialized' ? 'secondary.main' : 'grey.400',
                          }}>
                            <Chip label={idx + 1} size="small" sx={{ minWidth: 24, fontSize: '0.75rem' }}
                              color={sub.category === 'political' ? 'primary' : sub.category === 'specialized' ? 'secondary' : 'default'} />
                            <Box sx={{ flex: 1 }}>
                              <Typography variant="body2" fontWeight="bold" sx={{ fontSize: '0.85rem' }}>{sub.name}</Typography>
                              <Typography variant="caption" color="text.secondary">{subjectCountMap[sub.id] || 0} 题</Typography>
                            </Box>
                          </Box>
                        ))}
                      </Stack>
                    )}
                    <Divider sx={{ my: 1.5 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="subtitle2">合计（参考考研题量）</Typography>
                      <Typography variant="h6" color="primary" fontWeight="bold">{totalQuestions} 题</Typography>
                    </Box>
                  </Paper>
                </Grid>
              </Grid>
            )}
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
              <Button onClick={() => setStep(0)}>← 上一步</Button>
              <Button variant="contained" size="large" onClick={() => setStep(2)}>
                下一步：配置与开始 →
              </Button>
            </Box>
          </Box>
        )}

        {/* ── Step 2: 配置测试（整合 /practice 配置页 + 每科开始按钮） ── */}
        {step === 2 && (
          <Box>
            <Typography variant="h5" fontWeight="bold" sx={{ mb: 1 }}>测试配置</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              共 {orderedSubjects.length} 个科目，约 {totalQuestions} 题
            </Typography>

            {startError && <Alert severity="error" sx={{ mb: 3 }}>{startError}</Alert>}
            <Paper sx={{ p: 3, mb: 3 }}>

              {/* 报考类型：学硕/专硕 */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>报考类型</Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={degreeType}
                  onChange={(_e, val) => {
                    if (!val) return
                    setDegreeType(val as 'academic' | 'professional')
                    if (englishOn) setEnglishType(val === 'academic' ? 'english_1' : 'english_2')
                  }}
                  aria-label="报考类型（学硕/专硕）"
                >
                  <ToggleButton value="academic">学硕（学术学位）</ToggleButton>
                  <ToggleButton value="professional">专硕（专业学位）</ToggleButton>
                </ToggleButtonGroup>
              </Box>
              <Divider sx={{ mb: 2.5 }} />

              {/* 每科开始按钮（直接单科测试） */}
              <Typography fontWeight="bold" sx={{ mb: 1.5 }}>点击科目开始测试</Typography>
              <Alert severity="info" sx={{ mb: 2 }}>
                直接点击科目进入单科测试，测完后自动返回本页，可继续测试其他科目；全部科目测完后可在下方查看完整的复学学习计划。
              </Alert>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 3 }}>
                {orderedSubjects.map((sub, idx) => {
                  const avail = subjectCountMap[sub.id] || 0
                  const plan = getKaoyanPlan(sub)
                  const cnt = planCountForSubject(sub, avail)
                  const isDone = doneMap[sub.id]
                  return (
                    <Paper key={sub.id} variant="outlined" sx={{
                      p: 2,
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      borderColor: isDone ? 'success.main' : 'divider',
                      bgcolor: isDone ? 'rgba(46,125,50,0.04)' : 'transparent',
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Chip label={idx + 1} size="small" color="primary" sx={{ minWidth: 28, fontSize: '0.75rem' }} />
                        <Box>
                          <Typography fontWeight="bold">{sub.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {plan.types.map(t => `${t.name} ${t.count}`).join(' · ')}
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Chip
                          label={`约 ${cnt} 题${avail < cnt ? `（可用${avail}）` : ''}`}
                          size="small"
                          color={avail >= cnt ? 'success' : 'warning'}
                          variant="outlined"
                        />
                        {isDone ? (
                          <Chip label="测试完毕" color="success" size="small" />
                        ) : (
                          <Button
                            variant="contained"
                            size="small"
                            disabled={starting || avail === 0}
                            onClick={async () => {
                              if (!subjectMap[sub.id]) return
                              setStarting(true)
                              setStartError('')
                              try {
                                const subId = sub.id
                                // 标记：本次单科测试完成后，返回首页时自动记为「测试完毕」
                                sessionStorage.setItem('kaoyan_pending_done', subId)
                                const perCounts: Record<string, number> = {}
                                perCounts[subId] = planCountForSubject(sub, avail)
                                const session = await startTest({
                                  mode: 'MOCK_EXAM',
                                  subject_ids: [subId],
                                  per_subject_question_counts: perCounts,
                                  shuffle: true,
                                })
                                const detail = await getSessionDetail(session.id)
                                // 导航到 /practice，结果页返回时标记该科完成
                                navigate('/practice', {
                                  state: {
                                    sessionId: session.id,
                                    questions: detail.questions,
                                    answers: detail.answers,
                                    session: detail.session,
                                    subjects: detail.subjects,
                                    mode: 'MOCK_EXAM',
                                    subject_ids: [subId],
                                    subject_order: [subId],
                                    // 返回时标记完成
                                    onResultBack: subId,
                                  },
                                })
                              } catch (e: any) {
                                setStartError(e?.response?.data?.detail || e?.message || '启动失败')
                              } finally {
                                setStarting(false)
                              }
                            }}
                          >
                            {starting ? '启动中…' : '开始测试'}
                          </Button>
                        )}
                      </Box>
                    </Paper>
                  )
                })}
              </Box>

              {/* 全部测完 → 查看完整的复学学习计划 */}
              {orderedSubjects.length > 0 && orderedSubjects.every(sub => doneMap[sub.id]) && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 2 }}>
                  <Alert severity="success">
                    <Typography variant="body2" fontWeight="bold" sx={{ mb: 0.5 }}>全部科目已单独测试完毕！</Typography>
                    <Typography variant="caption" color="text.secondary">可查看针对这些科目的完整复学学习计划</Typography>
                  </Alert>
                  <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                    <Button
                      variant="contained"
                      size="large"
                      color="success"
                      startIcon={<SchoolIcon />}
                      onClick={() =>
                        navigate('/study-plan', {
                          state: { subjectIds: orderedSubjects.map(s => s.id) },
                        })
                      }
                      sx={{ px: 4, fontWeight: 'bold', fontSize: '1.1rem' }}
                    >
                      📚 查看完整的复学学习计划
                    </Button>
                  </Box>
                </Box>
              )}

              {/* 科目统计（底部） */}
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  共 {orderedSubjects.length} 科 · 约 {totalQuestions} 题
                </Typography>
              </Box>
            </Paper>

            <Button variant="text" onClick={() => setStep(1)} sx={{ mt: 1 }}>← 上一步：选择科目</Button>
          </Box>
        )}
      </Container>
    </Box>
  )
}
