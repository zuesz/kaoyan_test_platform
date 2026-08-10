import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns'
import { zhCN } from '@mui/material/locale'
import { SnackbarProvider } from 'notistack'

import { useAuthStore } from './stores/authStore'
import Layout from './components/Layout'
import {
  LoginPage,
  RegisterPage,
  DashboardPage,
  SubjectsPage,
  PracticePage,
  TestResultPage,
  StudyPlanPage,
  ErrorBookPage,
  ProfilePage,
  SettingsPage,
  HistoryPage,
} from './pages'
import AdminPage from './pages/AdminPage'
import GuestHomePage from './pages/GuestHomePage'
import PublicResultsPage from './pages/PublicResultsPage'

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

// 首页：已登录 → Dashboard，未登录 → 游客首页
function HomePage() {
  const { isAuthenticated } = useAuthStore()
  if (isAuthenticated) {
    return <Layout><DashboardPage /></Layout>
  }
  return <GuestHomePage />
}

// 受保护的路由组件
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <Layout>{children}</Layout>
}

// 公开路由组件（无 Layout）
function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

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
              {/* 公开路由（无侧边栏） */}
              <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
              <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

              {/* 首页：已登录进后台，未登录直接开始刷题 */}
              <Route path="/" element={<HomePage />} />

              {/* 游客和登录用户均可访问 */}
              <Route path="/practice" element={<PracticePage />} />
              <Route path="/practice/:subjectId" element={<PracticePage />} />
              <Route path="/test-result/:sessionId" element={<PublicResultsPage />} />

              {/* 需要登录的页面 */}
              <Route path="/subjects" element={<ProtectedRoute><SubjectsPage /></ProtectedRoute>} />
              <Route path="/study-plan" element={<ProtectedRoute><StudyPlanPage /></ProtectedRoute>} />
              <Route path="/error-book" element={<ProtectedRoute><ErrorBookPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />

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
