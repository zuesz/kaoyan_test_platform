/**
 * 考研测试平台 - 拍照搜题组件
 * 拍照/上传图片，OCR识别并匹配题库
 */
import React, { useState, useRef, useCallback } from 'react'
import {
  Box,
  Paper,
  Typography,
  Button,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Chip,
  LinearProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  CircularProgress,
  Divider,
} from '@mui/material'
import {
  CameraAlt as CameraIcon,
  PhotoLibrary as UploadIcon,
  Close as CloseIcon,
  CheckCircle as MatchIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import {
  recognizeText,
  parseQuestions,
  uploadAndRecognize,
  captureAndSearch,
  OcrResult,
  ParsedQuestion,
} from '../utils/ocr'

interface MatchedQuestion {
  question_id: string
  stem: string
  similarity: number
  source: string
}

interface CaptureSearchResult {
  ocr_question: ParsedQuestion
  matches: MatchedQuestion[]
}

export default function CaptureSearch() {
  const [open, setOpen] = useState(false)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null)
  const [parsedQuestions, setParsedQuestions] = useState<ParsedQuestion[]>([])
  const [searchResults, setSearchResults] = useState<CaptureSearchResult[]>([])
  const [error, setError] = useState<string | null>(null)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [useCamera, setUseCamera] = useState(false)

  // 打开对话框
  const handleOpen = () => setOpen(true)
  
  // 关闭对话框
  const handleClose = () => {
    setOpen(false)
    setImageUrl(null)
    setOcrResult(null)
    setParsedQuestions([])
    setSearchResults([])
    setError(null)
    setUseCamera(false)
  }

  // 处理文件选择
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }

    const url = URL.createObjectURL(file)
    setImageUrl(url)
    setError(null)
  }

  // 处理拍照
  const handleCapture = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current
    
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(video, 0, 0)
    
    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob)
        setImageUrl(url)
        setUseCamera(false)
      }
    }, 'image/jpeg', 0.8)
  }, [])

  // 开启摄像头
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: 1280, height: 720 },
      })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        setUseCamera(true)
      }
    } catch (err) {
      setError('无法访问摄像头，请检查权限设置')
    }
  }

  // 停止摄像头
  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach((track) => track.stop())
      videoRef.current.srcObject = null
    }
    setUseCamera(false)
  }

  // OCR 识别
  const handleOcr = async () => {
    if (!imageUrl) return

    setIsProcessing(true)
    setOcrProgress(0)
    setError(null)

    try {
      // 本地 tesseract.js 识别
      const result = await recognizeText(imageUrl, (progress) => {
        setOcrProgress(progress)
      })

      setOcrResult(result)

      // 解析题目
      const questions = parseQuestions(result.text)
      setParsedQuestions(questions)

      // 调用后端 API 进行题库匹配
      const file = await fetch(imageUrl).then((r) => r.blob())
      const matchResult = await captureAndSearch(new File([file], 'capture.jpg', { type: 'image/jpeg' }))
      
      if (matchResult.success) {
        setSearchResults(matchResult.data.matched_questions)
      }
    } catch (err) {
      console.error('OCR 处理失败:', err)
      setError(err instanceof Error ? err.message : 'OCR 处理失败')
    } finally {
      setIsProcessing(false)
    }
  }

  // 重试识别
  const handleRetry = () => {
    setImageUrl(null)
    setOcrResult(null)
    setParsedQuestions([])
    setSearchResults([])
    setError(null)
  }

  return (
    <>
      {/* 触发按钮 */}
      <Button
        variant="outlined"
        startIcon={<CameraIcon />}
        onClick={handleOpen}
      >
        拍照搜题
      </Button>

      {/* 拍照搜题对话框 */}
      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle>
          拍照搜题
          <IconButton onClick={handleClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {/* 图片预览 / 摄像头 */}
          <Box sx={{ mb: 2 }}>
            {!imageUrl && !useCamera && (
              <Paper
                sx={{
                  height: 300,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  bgcolor: 'grey.100',
                }}
              >
                <CameraIcon sx={{ fontSize: 64, color: 'grey.400' }} />
                <Box>
                  <Button
                    variant="contained"
                    startIcon={<CameraIcon />}
                    onClick={startCamera}
                    sx={{ mr: 1 }}
                  >
                    拍照
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<UploadIcon />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    上传图片
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleFileChange}
                  />
                </Box>
              </Paper>
            )}

            {useCamera && (
              <Paper sx={{ position: 'relative', bgcolor: 'black' }}>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  style={{ width: '100%', display: 'block' }}
                />
                <Box sx={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
                  <Button variant="contained" onClick={handleCapture}>
                    拍照
                  </Button>
                  <Button variant="outlined" onClick={stopCamera} sx={{ ml: 1, color: 'white', borderColor: 'white' }}>
                    取消
                  </Button>
                </Box>
              </Paper>
            )}

            {imageUrl && (
              <Box>
                <img
                  src={imageUrl}
                  alt="预览"
                  style={{ width: '100%', maxHeight: 400, objectFit: 'contain' }}
                />
              </Box>
            )}

            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </Box>

          {/* 错误提示 */}
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* OCR 进度 */}
          {isProcessing && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                正在识别... {Math.round(ocrProgress)}%
              </Typography>
              <LinearProgress variant="determinate" value={ocrProgress} />
            </Box>
          )}

          {/* 识别结果 */}
          {ocrResult && !isProcessing && (
            <Box>
              <Alert severity="success" sx={{ mb: 2 }}>
                识别完成！识别置信度：{(ocrResult.confidence * 100).toFixed(1)}%
              </Alert>

              {/* 识别文字 */}
              <Typography variant="subtitle2" gutterBottom>
                识别文字
              </Typography>
              <Paper variant="outlined" sx={{ p: 2, mb: 2, whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
                {ocrResult.text || '（未识别到文字）'}
              </Paper>

              {/* 解析的题目 */}
              {parsedQuestions.length > 0 && (
                <>
                  <Typography variant="subtitle2" gutterBottom>
                    解析出 {parsedQuestions.length} 道题目
                  </Typography>
                  <List dense>
                    {parsedQuestions.map((q, i) => (
                      <ListItem key={i} divider={i < parsedQuestions.length - 1}>
                        <ListItemText
                          primary={
                            <Typography variant="body2">
                              <Chip label={`${q.number}.`} size="small" sx={{ mr: 1 }} />
                              {q.stem.substring(0, 50)}...
                            </Typography>
                          }
                          secondary={
                            <Chip
                              label={q.type}
                              size="small"
                              color={q.type === 'choice' ? 'primary' : 'secondary'}
                              sx={{ mt: 0.5 }}
                            />
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                </>
              )}

              {/* 匹配的题目 */}
              {searchResults.length > 0 && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" gutterBottom>
                    题库匹配结果
                  </Typography>
                  {searchResults.map((result, i) => (
                    <Card key={i} variant="outlined" sx={{ mb: 1 }}>
                      <CardContent>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          识别题目：{result.ocr_question.stem.substring(0, 30)}...
                        </Typography>
                        <Typography variant="subtitle2" gutterBottom>
                          匹配结果
                        </Typography>
                        {result.matches.slice(0, 3).map((match, j) => (
                          <Box key={j} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                            <MatchIcon color="success" fontSize="small" />
                            <Typography variant="body2" sx={{ flex: 1 }}>
                              {match.stem.substring(0, 40)}...
                            </Typography>
                            <Chip
                              label={`${(match.similarity * 100).toFixed(0)}%`}
                              size="small"
                              color={match.similarity > 0.8 ? 'success' : 'warning'}
                            />
                          </Box>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </>
              )}
            </Box>
          )}
        </DialogContent>

        <DialogActions>
          {!imageUrl ? (
            <Button onClick={handleClose}>关闭</Button>
          ) : !ocrResult ? (
            <>
              <Button onClick={handleRetry}>重新选择</Button>
              <Button variant="contained" onClick={handleOcr} disabled={isProcessing}>
                {isProcessing ? <CircularProgress size={24} /> : '开始识别'}
              </Button>
            </>
          ) : (
            <>
              <Button onClick={handleRetry}>重新拍照</Button>
              <Button onClick={handleClose}>关闭</Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  )
}
