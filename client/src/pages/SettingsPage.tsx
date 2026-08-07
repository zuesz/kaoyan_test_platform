/**
 * 考研测试平台 - 设置页面
 */
import React, { useState } from 'react'
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Switch,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Slider,
  Chip,
  LinearProgress,
} from '@mui/material'
import {
  Settings as SettingsIcon,
  Timer as TimerIcon,
  Notifications as NotificationsIcon,
  Storage as StorageIcon,
  Backup as BackupIcon,
  Delete as DeleteIcon,
  CloudSync as CloudSyncIcon,
} from '@mui/icons-material'

export default function SettingsPage() {
  const [settings, setSettings] = useState({
    // 练习设置
    practice: {
      default_question_count: 10,
      show_timer: true,
      auto_save: true,
      auto_save_interval: 30, // 秒
      confirm_submit: true,
      shuffle_options: false,
    },
    // 通知设置
    notification: {
      push_enabled: true,
      sound_enabled: true,
      vibration: true,
      daily_reminder_time: '08:00',
      exam_reminder_days: 7,
    },
    // 数据设置
    data: {
      auto_sync: true,
      sync_interval: 30, // 分钟
      cache_size: 500, // MB
      offline_mode: true,
    },
    // 高级设置
    advanced: {
      debug_mode: false,
      experimental_features: false,
      analytics_enabled: true,
    },
  })

  const [clearDataDialog, setClearDataDialog] = useState(false)
  const [clearProgress, setClearProgress] = useState(false)
  const [alert, setAlert] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  })

  const handleSave = (section: string) => {
    // TODO: 调用 API 保存
    console.log(`保存 ${section} 设置:`, settings)
    setAlert({ open: true, message: `${section} 设置已保存`, severity: 'success' })
  }

  const handleClearData = () => {
    setClearProgress(true)
    setTimeout(() => {
      setClearProgress(false)
      setClearDataDialog(false)
      setAlert({ open: true, message: '数据已清空', severity: 'success' })
    }, 2000)
  }

  const handleExportData = () => {
    // TODO: 导出数据
    console.log('导出数据')
    setAlert({ open: true, message: '数据导出功能开发中', severity: 'success' })
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        设置
      </Typography>

      <Grid container spacing={3}>
        {/* 练习设置 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <TimerIcon color="primary" />
                <Typography variant="h6">练习设置</Typography>
              </Box>
              <List>
                <ListItem>
                  <ListItemText
                    primary="默认题目数量"
                    secondary={`每次练习默认题目数: ${settings.practice.default_question_count} 题`}
                  />
                  <Slider
                    value={settings.practice.default_question_count}
                    onChange={(_, v) => setSettings({
                      ...settings,
                      practice: { ...settings.practice, default_question_count: v as number }
                    })}
                    min={5}
                    max={50}
                    step={5}
                    marks
                    sx={{ width: 200 }}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="显示计时器" secondary="练习页面显示已用时间" />
                  <Switch
                    checked={settings.practice.show_timer}
                    onChange={(e) => setSettings({
                      ...settings,
                      practice: { ...settings.practice, show_timer: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="自动保存" secondary="答题过程自动保存" />
                  <Switch
                    checked={settings.practice.auto_save}
                    onChange={(e) => setSettings({
                      ...settings,
                      practice: { ...settings.practice, auto_save: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="确认提交" secondary="提交前显示确认对话框" />
                  <Switch
                    checked={settings.practice.confirm_submit}
                    onChange={(e) => setSettings({
                      ...settings,
                      practice: { ...settings.practice, confirm_submit: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="打乱选项" secondary="每次显示打乱选项顺序" />
                  <Switch
                    checked={settings.practice.shuffle_options}
                    onChange={(e) => setSettings({
                      ...settings,
                      practice: { ...settings.practice, shuffle_options: e.target.checked }
                    })}
                  />
                </ListItem>
              </List>
            </CardContent>
            <CardActions>
              <Button onClick={() => handleSave('练习')}>保存设置</Button>
            </CardActions>
          </Card>
        </Grid>

        {/* 通知设置 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <NotificationsIcon color="primary" />
                <Typography variant="h6">通知设置</Typography>
              </Box>
              <List>
                <ListItem>
                  <ListItemText primary="启用推送通知" />
                  <Switch
                    checked={settings.notification.push_enabled}
                    onChange={(e) => setSettings({
                      ...settings,
                      notification: { ...settings.notification, push_enabled: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="提示音" />
                  <Switch
                    checked={settings.notification.sound_enabled}
                    onChange={(e) => setSettings({
                      ...settings,
                      notification: { ...settings.notification, sound_enabled: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="震动" />
                  <Switch
                    checked={settings.notification.vibration}
                    onChange={(e) => setSettings({
                      ...settings,
                      notification: { ...settings.notification, vibration: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="每日提醒时间" />
                  <TextField
                    type="time"
                    size="small"
                    value={settings.notification.daily_reminder_time}
                    onChange={(e) => setSettings({
                      ...settings,
                      notification: { ...settings.notification, daily_reminder_time: e.target.value }
                    })}
                    sx={{ width: 150 }}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText
                    primary="考试提醒提前天数"
                    secondary={`重要考试提前 ${settings.notification.exam_reminder_days} 天提醒`}
                  />
                  <Slider
                    value={settings.notification.exam_reminder_days}
                    onChange={(_, v) => setSettings({
                      ...settings,
                      notification: { ...settings.notification, exam_reminder_days: v as number }
                    })}
                    min={1}
                    max={30}
                    sx={{ width: 150 }}
                  />
                </ListItem>
              </List>
            </CardContent>
            <CardActions>
              <Button onClick={() => handleSave('通知')}>保存设置</Button>
            </CardActions>
          </Card>
        </Grid>

        {/* 数据管理 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <StorageIcon color="primary" />
                <Typography variant="h6">数据管理</Typography>
              </Box>
              <List>
                <ListItem>
                  <ListItemIcon><CloudSyncIcon /></ListItemIcon>
                  <ListItemText
                    primary="自动同步"
                    secondary={`每 ${settings.data.sync_interval} 分钟同步一次`}
                  />
                  <Switch
                    checked={settings.data.auto_sync}
                    onChange={(e) => setSettings({
                      ...settings,
                      data: { ...settings.data, auto_sync: e.target.checked }
                    })}
                  />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemIcon><BackupIcon /></ListItemIcon>
                  <ListItemText primary="导出数据" secondary="导出所有学习记录和设置" />
                  <Button variant="outlined" size="small" onClick={handleExportData}>
                    导出
                  </Button>
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText
                    primary="本地缓存"
                    secondary="当前占用约 128 MB"
                  />
                  <Button variant="outlined" size="small" color="warning">
                    清理
                  </Button>
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemIcon><DeleteIcon color="error" /></ListItemIcon>
                  <ListItemText
                    primary="清空数据"
                    secondary="删除所有本地缓存数据"
                  />
                  <Button
                    variant="outlined"
                    size="small"
                    color="error"
                    onClick={() => setClearDataDialog(true)}
                  >
                    清空
                  </Button>
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 关于 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <SettingsIcon color="primary" />
                <Typography variant="h6">关于</Typography>
              </Box>
              <List>
                <ListItem>
                  <ListItemText primary="版本" secondary="v1.0.0" />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="检查更新" secondary="已是最新版本" />
                  <Chip label="最新" color="success" size="small" />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="用户协议" />
                  <Button size="small">查看</Button>
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="隐私政策" />
                  <Button size="small">查看</Button>
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="联系支持" />
                  <Button size="small">support@kaoyan.com</Button>
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* 清空数据确认对话框 */}
      <Dialog open={clearDataDialog} onClose={() => setClearDataDialog(false)}>
        <DialogTitle>确认清空数据</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            此操作将删除所有本地缓存数据，包括：
          </Alert>
          <List dense>
            <ListItem>• 浏览器缓存的题目数据</ListItem>
            <ListItem>• 未同步的答题记录</ListItem>
            <ListItem>• 本地设置（需重新配置）</ListItem>
          </List>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            注意：此操作不可恢复，云端数据不会受影响。
          </Typography>
          {clearProgress && (
            <Box sx={{ mt: 2 }}>
              <LinearProgress />
              <Typography variant="caption" sx={{ mt: 1 }}>正在清空数据...</Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClearDataDialog(false)} disabled={clearProgress}>取消</Button>
          <Button onClick={handleClearData} color="error" variant="contained" disabled={clearProgress}>
            确认清空
          </Button>
        </DialogActions>
      </Dialog>

      {/* 提示消息 */}
      {alert.open && (
        <Box
          sx={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
          }}
        >
          <Alert severity={alert.severity} onClose={() => setAlert({ ...alert, open: false })}>
            {alert.message}
          </Alert>
        </Box>
      )}
    </Container>
  )
}
