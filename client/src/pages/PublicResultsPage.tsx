/**
 * 公开结果页：无需登录即可查看测试结果。
 * 包装 TestResultPage 并在顶部增加返回首页按钮。
 */
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, AppBar, Toolbar, Typography, Button, Container } from '@mui/material'
import HomeIcon from '@mui/icons-material/Home'
import TestResultPageCore from './TestResultPage'

export default function PublicResultsPage() {
  const navigate = useNavigate()

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* 顶部导航 */}
      <AppBar position="static" color="primary" elevation={1}>
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            📝 考研刷题平台
          </Typography>
          <Button
            color="inherit"
            startIcon={<HomeIcon />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
        </Toolbar>
      </AppBar>

      {/* 结果内容 */}
      <Container maxWidth="lg" sx={{ py: 3 }}>
        <TestResultPageCore />
      </Container>
    </Box>
  )
}
