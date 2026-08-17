import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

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
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {content}
      </ReactMarkdown>
    </div>
  )
}

// 可编辑富文本编辑器已迁移为 Quill.js 实现（见 QuillEditor.tsx）
export { QuillEditor as RichTextEditor } from './QuillEditor'
export default RichText
