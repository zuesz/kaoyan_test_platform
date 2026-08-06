/**
 * 考研测试平台 - 前端 OCR 工具
 * 拍照搜题功能
 */
// tesseract.js not installed - OCR is server-side only
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Tesseract: any = null

// OCR 识别配置
const OCR_CONFIG = {
  lang: 'chi_sim+eng',  // 简体中文 + 英文
  confidenceThreshold: 0.75,  // 置信度阈值
}

/**
 * 识别图片中的文字
 */
export async function recognizeText(
  imageData: string | File | Blob,
  onProgress?: (progress: number) => void
): Promise<OcrResult> {
  try {
    const result = await Tesseract.recognize(imageData, OCR_CONFIG.lang, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      logger: (m: any) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress(m.progress * 100)
        }
      },
    })

    return {
      text: result.data.text,
      confidence: result.data.confidence / 100,
      words: result.data.words.map((w: any) => ({
        text: w.text,
        confidence: w.confidence / 100,
        bbox: w.bbox,
      })),
    }
  } catch (error) {
    console.error('OCR 识别失败:', error)
    throw new Error('OCR 识别失败，请重试')
  }
}

/**
 * 从识别文本中解析题目
 */
export function parseQuestions(text: string): ParsedQuestion[] {
  const lines = text.split('\n').filter((l) => l.trim())
  const questions: ParsedQuestion[] = []
  let currentQuestion: Partial<ParsedQuestion> | null = null

  for (const line of lines) {
    const trimmed = line.trim()
    
    // 检测题号（如 "1." "2、" "（1）" 等）
    const questionMatch = trimmed.match(/^(\d+)[.、)）]/)
    
    if (questionMatch || isQuestionStart(trimmed)) {
      // 保存上一题
      if (currentQuestion?.stem) {
        questions.push(currentQuestion as ParsedQuestion)
      }
      
      // 开始新题
      currentQuestion = {
        number: questionMatch ? parseInt(questionMatch[1]) : questions.length + 1,
        stem: trimmed.replace(/^\d+[.、)）]\s*/, ''),
        type: guessQuestionType(trimmed),
        rawText: trimmed,
      }
    } else if (currentQuestion) {
      // 继续当前题目
      if (isOption(trimmed)) {
        currentQuestion.options = currentQuestion.options || []
        currentQuestion.options!.push(trimmed)
      } else if (isAnswer(trimmed)) {
        currentQuestion.answer = extractAnswer(trimmed)
      } else if (isAnalysis(trimmed)) {
        currentQuestion.analysis = trimmed
      } else {
        // 追加到题干
        currentQuestion.stem += ' ' + trimmed
      }
    }
  }

  // 保存最后一题
  if (currentQuestion?.stem) {
    questions.push(currentQuestion as ParsedQuestion)
  }

  return questions
}

/**
 * 判断是否为选项行
 */
function isOption(text: string): boolean {
  return /^[A-Da-d][.．)）]/.test(text)
}

/**
 * 判断是否为答案行
 */
function isAnswer(text: string): boolean {
  return /^(答案|答|Answer)[：:]/.test(text)
}

/**
 * 判断是否为解析行
 */
function isAnalysis(text: string): boolean {
  return /^(解析|分析|Explanation)[：:]/.test(text)
}

/**
 * 判断是否是新题目的开始
 */
function isQuestionStart(text: string): boolean {
  const keywords = ['下列', '已知', '设', '若', '求', '证明', '计算', '判断']
  return keywords.some((k) => text.includes(k))
}

/**
 * 猜测题目类型
 */
function guessQuestionType(text: string): QuestionType {
  if (/A\./.test(text) || /a\./.test(text)) {
    if (text.includes('多选') || text.includes('选')) {
      return 'multi_choice'
    }
    return 'choice'
  }
  if (text.includes('____') || text.includes('（ ）')) {
    return 'fill_blank'
  }
  if (text.includes('正确') && text.includes('错误')) {
    return 'true_false'
  }
  if (text.length > 100) {
    return 'calculation'
  }
  return 'choice'
}

/**
 * 提取答案
 */
function extractAnswer(text: string): string {
  const match = text.match(/[A-Da-d]/i)
  return match ? match[0].toUpperCase() : ''
}

/**
 * 上传图片到服务器进行 OCR
 */
export async function uploadAndRecognize(
  file: File,
  apiBaseUrl: string = '/api'
): Promise<OcrResult> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('language', OCR_CONFIG.lang)

  const response = await fetch(`${apiBaseUrl}/v1/ocr/recognize`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    throw new Error('OCR 识别请求失败')
  }

  const data = await response.json()
  
  if (!data.success) {
    throw new Error(data.detail || 'OCR 识别失败')
  }

  return {
    text: data.data.text,
    confidence: data.data.confidence,
    words: [],
  }
}

/**
 * 拍照搜题：OCR + 匹配题库
 */
export async function captureAndSearch(
  file: File,
  apiBaseUrl: string = '/api'
): Promise<CaptureSearchResult> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('language', OCR_CONFIG.lang)

  const response = await fetch(`${apiBaseUrl}/v1/ocr/capture-and-match`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    throw new Error('拍照搜题请求失败')
  }

  return response.json()
}

// 类型定义
export interface OcrResult {
  text: string
  confidence: number
  words?: {
    text: string
    confidence: number
    bbox: {
      x0: number
      y0: number
      x1: number
      y1: number
    }
  }[]
}

export interface ParsedQuestion {
  number: number
  stem: string
  type: QuestionType
  options?: string[]
  answer?: string
  analysis?: string
  rawText: string
}

export type QuestionType =
  | 'choice'
  | 'multi_choice'
  | 'true_false'
  | 'fill_blank'
  | 'calculation'
  | 'short_answer'

export interface CaptureSearchResult {
  success: boolean
  data: {
    ocr_result: OcrResult
    matched_questions: {
      ocr_question: ParsedQuestion
      matches: {
        question_id: string
        stem: string
        similarity: number
        source: string
      }[]
    }[]
  }
}
