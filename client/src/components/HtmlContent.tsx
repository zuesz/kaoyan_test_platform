import React from 'react'
import DOMPurify from 'dompurify'

interface HtmlContentProps {
  html: string
  className?: string
}

/**
 * 安全渲染 HTML（用于展示 Quill 等富文本编辑器产出的答案）。
 * 经 DOMPurify 净化，防止 XSS。
 */
export const HtmlContent: React.FC<HtmlContentProps> = ({ html, className }) => {
  const clean = DOMPurify.sanitize(html)
  return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />
}

export default HtmlContent
