import React, { useMemo, useRef } from 'react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import axios from 'axios'
import { getToken } from '../stores/authStore'

// Quill 公式模块（formula blot）依赖全局 katex
;(window as unknown as { katex: typeof katex }).katex = katex

interface QuillEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  minHeight?: number
  /** 'underline' = 填空题风格（精简工具条），'outlined' = 简答/论述风格（完整工具条） */
  variant?: 'underline' | 'outlined'
}

const UPLOAD_URL = '/api/v1/solutions/upload'

/** 上传图片到后端，返回可访问的 URL（与 RichText 原逻辑一致） */
async function uploadImage(file: File): Promise<string> {
  const token = getToken() || localStorage.getItem('token') || localStorage.getItem('access_token')
  const formData = new FormData()
  formData.append('file', file)
  const response = await axios.post<{ url: string }>(UPLOAD_URL, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  return response.data.url
}

export const QuillEditor: React.FC<QuillEditorProps> = ({
  value,
  onChange,
  placeholder = '',
  minHeight = 160,
  variant = 'outlined',
}) => {
  const quillRef = useRef<ReactQuill>(null)

  // 图片上传：插入到光标位置（或末尾）
  function imageHandler() {
    const quill = quillRef.current?.getEditor()
    if (!quill) return
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      const range = quill.getSelection(true)
      try {
        const url = await uploadImage(file)
        quill.insertEmbed(range.index, 'image', url, 'user')
      } catch (e) {
        console.error('图片上传失败', e)
        window.alert('图片上传失败，请重试')
      }
    }
    input.click()
  }

  const modules = useMemo(() => {
    const isFill = variant === 'underline'
    return {
      toolbar: {
        container: isFill
          ? [['bold', 'italic', 'underline'], ['formula'], ['clean']]
          : [
              [{ header: [1, 2, 3, false] }],
              ['bold', 'italic', 'underline', 'strike'],
              [{ list: 'ordered' }, { list: 'bullet' }],
              ['blockquote', 'link', 'image', 'formula'],
              ['clean'],
            ],
        handlers: { image: imageHandler },
      },
    }
  }, [variant])

  // Quill 空内容返回 "<p><br></p>"，归一化为空串，避免误判为已作答
  const handleChange = (content: string, _delta: unknown, _source: unknown, editor?: { getText: () => string }) => {
    const text = (editor?.getText() || '').trim()
    const isEmpty = text === '' && !content.includes('<img')
    onChange(isEmpty ? '' : content)
  }

  return (
    <div className="quill-editor-wrapper" style={{ background: '#fff' }}>
      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value || ''}
        onChange={handleChange}
        placeholder={placeholder}
        modules={modules}
        style={{ minHeight }}
      />
      <style>{`.quill-editor-wrapper .ql-editor{ min-height: ${minHeight}px; }`}</style>
    </div>
  )
}

export default QuillEditor
