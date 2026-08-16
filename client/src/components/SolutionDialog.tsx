import React, { useState, useRef, useEffect } from 'react'
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Box, Typography, TextField, CircularProgress,
  IconButton, Grid, Chip, Alert, Divider,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import CloudUploadIcon from '@mui/icons-material/CloudUpload'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import EditIcon from '@mui/icons-material/Edit'
import { RichText } from './RichText'
import {
  uploadImage, createSolution, getSolutionsByQuestion,
  updateSolution, deleteSolution, Solution,
} from '../services/solutionService'

interface Props {
  open: boolean
  questionId: string
  questionStem: string
  onClose: () => void
  /** Called after save succeeds */
  onSaved?: (sol: Solution) => void
}

export default function SolutionDialog({ open, questionId, questionStem, onClose, onSaved }: Props) {
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [solutions, setSolutions] = useState<Solution[]>([])
  const [error, setError] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [content, setContent] = useState('')
  const [imageUrls, setImageUrls] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Load existing solutions when dialog opens
  useEffect(() => {
    if (!open || !questionId) return
    setLoading(true)
    setError('')
    getSolutionsByQuestion(questionId)
      .then(sols => {
        setSolutions(sols)
        if (sols.length > 0) {
          setContent(sols[0].content || '')
          setImageUrls(sols[0].images || [])
        }
      })
      .catch(() => setError('加载解答记录失败'))
      .finally(() => setLoading(false))
  }, [open, questionId])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const url = await uploadImage(file)
      setImageUrls(prev => [...prev, url])
    } catch {
      setError('上传失败，请重试')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeImage = (url: string) => {
    setImageUrls(prev => prev.filter(u => u !== url))
  }

  const handleSave = async () => {
    setSaving(true)
    setError('')
    try {
      let sol: Solution
      if (solutions.length > 0) {
        sol = await updateSolution(solutions[0].id, { content, images: imageUrls })
      } else {
        sol = await createSolution({ question_id: questionId, content, images: imageUrls })
      }
      setSolutions(prev => {
        const next = [...prev]
        if (next[0]) next[0] = sol
        else next.unshift(sol)
        return next
      })
      setEditMode(false)
      onSaved?.(sol)
    } catch {
      setError('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (sol: Solution) => {
    try {
      await deleteSolution(sol.id)
      setSolutions(prev => prev.filter(s => s.id !== sol.id))
      setContent('')
      setImageUrls([])
      setEditMode(false)
    } catch {
      setError('删除失败')
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth
      PaperProps={{ sx: { maxHeight: '90vh' } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="h6" fontWeight="bold">📝 我的解答</Typography>
        <Box sx={{ flex: 1 }} />
        <IconButton size="small" onClick={onClose}><CloseIcon /></IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {/* 题目预览 */}
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>题目</Typography>
        <Box sx={{ bgcolor: 'grey.50', p: 1.5, borderRadius: 1, mb: 2 }}>
          <RichText content={questionStem} />
        </Box>

        {loading && <Box sx={{ textAlign: 'center', py: 2 }}><CircularProgress size={24} /></Box>}

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* 已有解答 */}
        {!loading && solutions.length > 0 && !editMode && (
          <Box>
            {solutions.map(sol => (
              <Box key={sol.id} sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <Chip label="我的解答" size="small" color="primary" />
                  <Typography variant="caption" color="text.secondary">
                    {new Date(sol.created_at).toLocaleString()}
                  </Typography>
                  <Box sx={{ flex: 1 }} />
                  <IconButton size="small" onClick={() => setEditMode(true)}><EditIcon fontSize="small" /></IconButton>
                  <IconButton size="small" onClick={() => handleDelete(sol)}><DeleteOutlineIcon fontSize="small" /></IconButton>
                </Box>
                {sol.content && (
                  <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1, mb: 1 }}>
                    <RichText content={sol.content} />
                  </Box>
                )}
                {sol.images && sol.images.length > 0 && (
                  <Grid container spacing={1}>
                    {sol.images.map((url, i) => (
                      <Grid item xs={4} key={i}>
                        <Box
                          component="img"
                          src={url.startsWith('http') ? url : `http://localhost:8000${url}`}
                          alt={'解答图片' + (i + 1)}
                          sx={{ width: '100%', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
                        />
                      </Grid>
                    ))}
                  </Grid>
                )}
              </Box>
            ))}
          </Box>
        )}

        {/* 编辑区 */}
        {(!loading && (solutions.length === 0 || editMode)) && (
          <Box>
            <Divider sx={{ mb: 2 }}>
              <Chip label={solutions.length > 0 ? '编辑解答' : '新增解答'} size="small" />
            </Divider>

            {/* LaTeX 文字解答 */}
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
              LaTeX 文字解答（支持 $公式$ 和 $$块级公式$$）
            </Typography>
            <TextField
              multiline
              rows={6}
              fullWidth
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder={'例如：$\\int_0^1 x^2 dx = \\frac{1}{3}$'}
              sx={{ mb: 2 }}
            />
            {content && (
              <Box sx={{ bgcolor: 'grey.50', p: 1.5, borderRadius: 1, mb: 2 }}>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>预览</Typography>
                <RichText content={content} />
              </Box>
            )}

            {/* 图片上传 */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="subtitle2" color="text.secondary">手写解题照片</Typography>
              {uploading && <CircularProgress size={16} />}
            </Box>
            <Button
              variant="outlined"
              startIcon={<CloudUploadIcon />}
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              sx={{ mb: 1 }}
            >
              上传照片
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            {imageUrls.length > 0 && (
              <Grid container spacing={1}>
                {imageUrls.map((url, i) => (
                  <Grid item xs={4} key={i} sx={{ position: 'relative' }}>
                    <Box
                      component="img"
                      src={url.startsWith('http') ? url : `http://localhost:8000${url}`}
                      alt={'解答图片' + (i + 1)}
                      sx={{ width: '100%', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
                    />
                    <IconButton
                      size="small"
                      onClick={() => removeImage(url)}
                      sx={{
                        position: 'absolute', top: 2, right: 2,
                        bgcolor: 'rgba(255,255,255,0.8)',
                      }}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        )}
      </DialogContent>

      {(!loading && (solutions.length === 0 || editMode)) && (
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {editMode && (
            <Button onClick={() => setEditMode(false)}>取消编辑</Button>
          )}
          <Box sx={{ flex: 1 }} />
          <Button onClick={onClose}>关闭</Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving || (!content.trim() && imageUrls.length === 0)}
          >
            {saving ? '保存中…' : '保存解答'}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  )
}
