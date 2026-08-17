import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns'
import { zhCN } from '@mui/material/locale'
import { SnackbarProvider } from 'notistack'

import Layout from './components/Layout'
import {
  GuestHomePage,
  SubjectsPage,
  PracticePage,
  TestResultPage,
  StudyPlanPage,
  ErrorBookPage,
  ProfilePage,
  SettingsPage,
  HistoryPage,
  LoginPage,
} from './pages'
import AdminPage from './pages/AdminPage'
import PublicResultsPage from './pages/PublicResultsPage'
import { useAuthStore } from './stores/authStore'

// 创建主题
const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
  },
  typography: {
    fontFamily: [
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Roboto',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
    ].join(','),
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
        },
      },
    },
  },
}, zhCN)

// 首页：直接进入「选专业 → 选科目 → 配置」引导首页
function HomePage() {
  return <GuestHomePage />
}

// 路由组件（已去除登录墙，所有页面游客可直接访问）
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return <Layout>{children}</Layout>
}

// 后台管理路由：需登录且为管理员，否则重定向
function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuthStore()
  const location = useLocation()
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />
  }
  // 后台管理使用自身重设计布局（侧边栏 + 顶栏），不再套用全局 Layout，
  // 避免双重侧边栏并去掉全局「考研帮」header。
  return <>{children}</>
}

function App() {
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <CssBaseline />
        <SnackbarProvider maxSnack={3} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
          <BrowserRouter>
            <Routes>
              {/* 首页：直接开始刷题 */}
              <Route path="/" element={<HomePage />} />

              {/* 登录页 */}
              <Route path="/login" element={<LoginPage />} />

              {/* 游客和登录用户均可访问 */}
              <Route path="/practice" element={<PracticePage />} />
              <Route path="/practice/:subjectId" element={<PracticePage />} />
              <Route path="/test-result/:sessionId" element={<PublicResultsPage />} />

              {/* 需要登录的页面 */}
              <Route path="/subjects" element={<ProtectedRoute><SubjectsPage /></ProtectedRoute>} />
              <Route path="/study-plan" element={<StudyPlanPage />} />
              <Route path="/error-book" element={<ProtectedRoute><ErrorBookPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
              <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />

              {/* 默认重定向 */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SnackbarProvider>
      </LocalizationProvider>
    </ThemeProvider>
  )
}

export default App
