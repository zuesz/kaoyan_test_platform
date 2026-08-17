import React, { useRef, useCallback, useState, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { Box, Typography, IconButton, Tooltip, CircularProgress } from '@mui/material'
import ImageIcon from '@mui/icons-material/Image'
import axios from 'axios'
import { getToken } from '../stores/authStore'

// ── 富文本渲染 ──────────────────────────────────────────────
interface RichTextProps {
  content: string
  className?: string
}

/**
 * 富文本渲染组件：支持 Markdown + LaTeX（KaTeX）
 * - `$...$` 渲染为行内公式
 * - `$$...$$` 渲染为块级公式
 * - 无 LaTeX 语法时退化为纯文本 Markdown 渲染
 */
export const RichText: React.FC<RichTextProps> = ({ content, className }) => {
  if (!content) return null
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

// ── 富文本编辑器 ────────────────────────────────────────────
interface RichTextEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  minHeight?: number
  /** 'underline' = 填空题风格（下划线单行），'outlined' = 简答/论述风格（带边框可伸缩） */
  variant?: 'underline' | 'outlined'
}

const ESCAPE_RE = /[&<>"']/
const UNESCAPE_RE = /&(?:amp|lt|gt|quot|#39|#x27);/g

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function unescapeHtml(s: string): string {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

// ── 图片上传 ──────────────────────────────────────────────
const UPLOAD_URL = '/api/v1/solutions/upload'

interface UploadResult {
  url: string
  filename: string
  size: number
}

/**
 * 上传图片到后端，返回可访问的 URL
 * - 需要 Authorization header（Bearer token）
 * - token 取自 localStorage 的 'token' 或 'access_token'
 */
async function uploadImage(file: File): Promise<UploadResult> {
  const token = getToken() || localStorage.getItem('token') || localStorage.getItem('access_token')
  const formData = new FormData()
  formData.append('file', file)
  const response = await axios.post<UploadResult>(UPLOAD_URL, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  return response.data
}

/**
 * 超星式富文本编辑器
 * - 输入区支持 Markdown + LaTeX 语法（实时预览渲染）
 * - variant=underline：填空题下划线风格（minHeight 固定）
 * - variant=outlined：简答/论述可伸缩风格
 * - 用户输入自动转为 Markdown 格式保存（支持 $公式$ / $$块公式$$）
 */
export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = '',
  minHeight = 160,
  variant = 'outlined',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [localValue, setLocalValue] = useState(value)

  // 同步外部 value 变化
  useEffect(() => {
    setLocalValue(value)
  }, [value])

  const handleInput = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value
    setLocalValue(newVal)
    onChange(newVal)
  }, [onChange])

  // handleKeyDown 现在在 toolbar 段定义（outlined variant 专属）
  // underline variant 不需要快捷键，保持简单

  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)

  const wordCount = localValue.length

  // 在光标位置（或末尾）插入文本
  const insertAtCursor = useCallback((text: string) => {
    const ta = textareaRef.current
    let newVal: string
    let pos: number
    if (ta) {
      const start = ta.selectionStart
      const end = ta.selectionEnd
      newVal = localValue.substring(0, start) + text + localValue.substring(end)
      pos = start + text.length
    } else {
      // 预览模式下 textarea 未挂载，追加到末尾
      newVal = localValue + text
      pos = localValue.length + text.length
    }
    setLocalValue(newVal)
    onChange(newVal)
    requestAnimationFrame(() => {
      if (ta) {
        ta.selectionStart = ta.selectionEnd = pos
        ta.focus()
      }
    })
  }, [localValue, onChange])

  // 点击「插入图片」：选择文件 → 上传 → 插入 Markdown 图片语法
  const handleInsertImage = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      setUploadingImage(true)
      setImageError(null)
      try {
        const result = await uploadImage(file)
        const markdown = `![图片](${result.url})`
        insertAtCursor(markdown)
      } catch (err) {
        console.error('图片上传失败', err)
        setImageError('图片上传失败，请重试')
      } finally {
        setUploadingImage(false)
      }
    }
    input.click()
  }, [insertAtCursor])

  // ── 格式化快捷工具（仅 outlined variant）───────────────────────
  const formatButtons = [
    {
      label: 'B', title: '加粗（Ctrl+B）',
      action: () => wrapSelection('**', '**'),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: 'I', title: '斜体（Ctrl+I）',
      action: () => wrapSelection('*', '*'),
      style: { fontWeight: 'bold', fontStyle: 'italic', width: 28, height: 28 },
    },
    {
      label: 'H', title: '标题 Ctrl+H（## 标题）',
      action: () => insertLinePrefix('## '),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '1.', title: '有序列表',
      action: () => insertLinePrefix('1. '),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '•', title: '无序列表',
      action: () => insertLinePrefix('- '),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '$', title: '行内公式 $x^2$',
      action: () => wrapSelection('$', '$'),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '$$', title: '块级公式',
      action: () => {
        const ta = textareaRef.current
        if (ta) {
          const start = ta.selectionStart
          const end = ta.selectionEnd
          const sel = localValue.substring(start, end)
          const replacement = sel ? `\n$$\n${sel}\n$$\n` : '\n$$\n\n$$\n'
          const newVal = localValue.substring(0, start) + replacement + localValue.substring(end)
          setLocalValue(newVal); onChange(newVal)
          requestAnimationFrame(() => {
            ta.focus()
            const pos = start + 4 + (sel ? sel.length + 4 : 0)
            ta.selectionStart = ta.selectionEnd = pos
          })
        }
      },
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '❝', title: '引用',
      action: () => insertLinePrefix('> '),
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
    {
      label: '—', title: '分割线',
      action: () => {
        const ta = textareaRef.current
        if (ta) {
          const pos = ta.selectionStart
          const ins = '\n---\n'
          const newVal = localValue.substring(0, pos) + ins + localValue.substring(pos)
          setLocalValue(newVal); onChange(newVal)
          requestAnimationFrame(() => {
            ta.selectionStart = ta.selectionEnd = pos + ins.length
            ta.focus()
          })
        }
      },
      style: { fontWeight: 'bold', width: 28, height: 28 },
    },
  ]

  // 在光标位置包装文本
  const wrapSelection = useCallback((before: string, after: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const sel = localValue.substring(start, end)
    const replacement = before + (sel || '文字') + after
    const newVal = localValue.substring(0, start) + replacement + localValue.substring(end)
    setLocalValue(newVal); onChange(newVal)
    requestAnimationFrame(() => {
      if (sel) {
        ta.selectionStart = start; ta.selectionEnd = start + replacement.length
      } else {
        ta.selectionStart = ta.selectionEnd = start + before.length
      }
      ta.focus()
    })
  }, [localValue, onChange])

  // 在行首插入前缀
  const insertLinePrefix = useCallback((prefix: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const pos = ta.selectionStart
    // 找到当前行首
    let lineStart = pos
    while (lineStart > 0 && localValue[lineStart - 1] !== '\n') lineStart--
    const newVal = localValue.substring(0, lineStart) + prefix + localValue.substring(lineStart)
    setLocalValue(newVal); onChange(newVal)
    requestAnimationFrame(() => {
      ta.selectionStart = ta.selectionEnd = pos + prefix.length
      ta.focus()
    })
  }, [localValue, onChange])

  // Ctrl+B / Ctrl+I 快捷键
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const ta = textareaRef.current
      if (!ta) return
      const start = ta.selectionStart
      const end = ta.selectionEnd
      const newVal = localValue.substring(0, start) + '  ' + localValue.substring(end)
      setLocalValue(newVal); onChange(newVal)
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2 })
    }
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'b') { e.preventDefault(); wrapSelection('**', '**') }
      if (e.key === 'i') { e.preventDefault(); wrapSelection('*', '*') }
      if (e.key === 'h') { e.preventDefault(); insertLinePrefix('## ') }
    }
  }, [localValue, onChange, wrapSelection, insertLinePrefix])

  // 工具栏：格式化按钮 + 插入图片
  const toolbar = (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.25,
        p: '6px 8px',
        backgroundColor: '#f8f8f8',
        borderRadius: 1,
        mb: 1,
        border: '1px solid #e8e8e8',
        flexWrap: 'wrap',
      }}
    >
      {/* 格式化按钮组 */}
      {formatButtons.map((btn, i) => (
        <Tooltip key={i} title={btn.title}>
          <span>
            <IconButton
              size="small"
              onClick={btn.action}
              disabled={variant === 'underline'}
              sx={{
                minWidth: 28,
                fontSize: '0.82rem',
                fontFamily: "'JetBrains Mono', monospace",
                border: '1px solid #d0d0d0',
                borderRadius: 0.5,
                backgroundColor: '#fff',
                '&:hover': { backgroundColor: '#e3f2fd', borderColor: 'primary.main' },
                ...btn.style,
              }}
            >
              {btn.label}
            </IconButton>
          </span>
        </Tooltip>
      ))}

      <Box sx={{ width: '1px', height: 20, bgcolor: '#d0d0d0', mx: 0.5, alignSelf: 'center' }} />

      {/* 插入图片 */}
      <Tooltip title="插入图片">
        <span>
          <IconButton
            size="small"
            onClick={handleInsertImage}
            disabled={uploadingImage}
            sx={{
              minWidth: 28,
              height: 28,
              border: '1px solid #d0d0d0',
              borderRadius: 0.5,
              backgroundColor: '#fff',
              '&:hover': { backgroundColor: '#e3f2fd', borderColor: 'primary.main' },
            }}
          >
            {uploadingImage ? <CircularProgress size={16} /> : <ImageIcon fontSize="small" sx={{ fontSize: 16 }} />}
          </IconButton>
        </span>
      </Tooltip>

      {/* 字数统计 */}
      <Box sx={{ flex: 1 }} />
      <Typography variant="caption" color="text.disabled" sx={{ mr: 0.5, fontSize: '0.7rem' }}>
        {wordCount > 0 ? `${wordCount} 字` : ''}
      </Typography>

      {imageError && (
        <Typography variant="caption" color="error" sx={{ fontSize: '0.7rem' }}>
          {imageError}
        </Typography>
      )}
    </Box>
  )

  if (variant === 'underline') {
    // ── 填空题风格：下划线单行输入 ───────────────────────
    return (
      <Box sx={{ mt: 2 }}>
        <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block', fontSize: '0.75rem' }}>
          请在下方输入答案（支持 $LaTeX$ 公式、Markdown 格式）
        </Typography>
        {toolbar}
        <Box
          sx={{
            borderBottom: '2px solid #1976d2',
            backgroundColor: 'rgba(25,118,210,0.03)',
            px: 1.5,
            py: 0.5,
            cursor: 'text',
            '&:hover': { borderBottomColor: '#1565c0' },
            '&:focus-within': { borderBottomColor: '#0d47a1', borderBottomWidth: '2.5px' },
          }}
          onClick={() => textareaRef.current?.focus()}
        >
          <textarea
            ref={textareaRef}
            value={localValue}
            onChange={handleInput}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault()
                const ta = textareaRef.current
                if (!ta) return
                const sv = localValue
                const start = ta.selectionStart, end = ta.selectionEnd
                const nv = sv.substring(0, start) + '  ' + sv.substring(end)
                setLocalValue(nv); onChange(nv)
                requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2 })
              }
              if (e.ctrlKey || e.metaKey) {
                if (e.key === 'b') { e.preventDefault(); wrapSelection('**', '**') }
                if (e.key === 'i') { e.preventDefault(); wrapSelection('*', '*') }
                if (e.key === 'h') { e.preventDefault(); insertLinePrefix('## ') }
              }
            }}
            placeholder={placeholder || '请在下方输入答案（支持 Markdown + LaTeX 公式）'}
            rows={1}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              resize: 'none',
              background: 'transparent',
              fontSize: '1rem',
              lineHeight: 1.8,
              color: 'text.primary',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              overflowY: 'hidden',
            }}
          />
        </Box>
        <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: 'block', textAlign: 'right' }}>
          {wordCount > 0 ? `${wordCount} 字` : '支持 Markdown + LaTeX ($x^2$ / $$f(x)$$ )'}
        </Typography>
      </Box>
    )
  }

  // ── 简答/论述风格：可伸缩多行 ─────────────────────────
  return (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
          请在下方编辑器中输入答案（支持 $LaTeX$ 公式、Markdown）
        </Typography>
        <Typography
          variant="caption"
          onClick={() => setShowPreview(p => !p)}
          sx={{
            color: 'primary.main',
            cursor: 'pointer',
            fontSize: '0.72rem',
            userSelect: 'none',
            '&:hover': { textDecoration: 'underline' },
          }}
        >
          {showPreview ? '编辑模式' : '预览模式'}
        </Typography>
      </Box>

      {toolbar}

      {showPreview ? (
        // ── 预览模式 ───────────────────────────────────
        <Box
          sx={{
            minHeight,
            border: '1.5px solid #90caf9',
            borderRadius: 1,
            p: 1.5,
            backgroundColor: 'rgba(25,118,210,0.02)',
            lineHeight: 1.8,
          }}
        >
          {localValue ? (
            <ReactMarkdown
              remarkPlugins={[remarkMath]}
              rehypePlugins={[rehypeKatex]}
            >
              {localValue}
            </ReactMarkdown>
          ) : (
            <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic' }}>
              空白内容，点击「编辑模式」返回编辑
            </Typography>
          )}
        </Box>
      ) : (
        // ── 编辑模式 ───────────────────────────────────
        <Box sx={{ position: 'relative' }}>
          <textarea
            ref={textareaRef}
            value={localValue}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder={placeholder || '请输入答案（可随意调整行数）'}
            style={{
              width: '100%',
              minHeight,
              maxHeight: 520,
              overflowY: 'auto',
              border: '1.5px solid #90caf9',
              borderRadius: 1,
              padding: '8px 12px',
              fontSize: '0.95rem',
              lineHeight: 1.8,
              outline: 'none',
              resize: 'vertical',
              backgroundColor: 'rgba(25,118,210,0.02)',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              color: 'inherit',
              boxSizing: 'border-box',
            }}
            onFocus={e => { e.currentTarget.style.borderColor = '#1976d2'; e.currentTarget.style.borderWidth = '2px' }}
            onBlur={e => { e.currentTarget.style.borderColor = '#90caf9'; e.currentTarget.style.borderWidth = '1.5px' }}
          />
        </Box>
      )}

      <Typography variant="caption" color="text.disabled" sx={{ mt: 0.5, display: 'block', textAlign: 'right' }}>
        {wordCount > 0
          ? `已输入 ${wordCount} 字`
          : '支持 Markdown + LaTeX ($x^2$ / $$f(x)$$ )'}
      </Typography>
    </Box>
  )
}

export default RichText
