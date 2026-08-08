/**
 * 考研测试平台 - 个人中心页面
 */
import React, { useState, useEffect } from 'react'
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Avatar,
  TextField,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Chip,
  Switch,
  FormControlLabel,
  Alert,
  Snackbar,
  Tabs,
  Tab,
  IconButton,
} from '@mui/material'
import {
  Person as PersonIcon,
  Email as EmailIcon,
  Security as SecurityIcon,
  Palette as PaletteIcon,
  Notifications as NotificationsIcon,
  Edit as EditIcon,
  Save as SaveIcon,
  CameraAlt as CameraIcon,
  School as SchoolIcon,
} from '@mui/icons-material'
import { useAuthStore } from '../stores/authStore'
import api from '../services/api'

export default function ProfilePage() {
  const { user, updateUser } = useAuthStore()
  const [tab, setTab] = useState(0)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' })

  // 基本信息编辑状态
  const [profile, setProfile] = useState({
    nickname: user?.nickname || '',
    email: user?.email || '',
    phone: '',
    bio: '',
  })

  // 设置状态（存 localStorage，无后端对应）
  const [settings, setSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('kaoyan_user_settings') || '{}')
    } catch { return {} }
  })

  const showSnackbar = (message: string, severity: 'success' | 'error' = 'success') => {
    setSnackbar({ open: true, message, severity })
  }

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      // PUT /users/me 更新用户资料
      const res = await api.put('/users/me', { nickname: profile.nickname })
      const updated = res.data
      updateUser({ nickname: updated.nickname, avatar: updated.avatar })
      setEditing(false)
      showSnackbar('个人信息已保存')
    } catch (err: any) {
      showSnackbar(err?.response?.data?.detail || '保存失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveSettings = () => {
    localStorage.setItem('kaoyan_user_settings', JSON.stringify(settings))
    showSnackbar('设置已保存')
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">个人中心</Typography>
      </Box>

      <Grid container spacing={3}>
        {/* 左侧 - 个人信息卡片 */}
        <Grid item xs={12} md={4}>
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ textAlign: 'center' }}>
              <Box sx={{ position: 'relative', display: 'inline-block', mb: 2 }}>
                <Avatar sx={{ width: 120, height: 120, fontSize: 48, bgcolor: 'primary.main' }}>
                  {user?.nickname?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
                </Avatar>
                <IconButton
                  size="small"
                  sx={{
                    position: 'absolute',
                    bottom: 0,
                    right: 0,
                    bgcolor: 'primary.main',
                    color: 'white',
                    '&:hover': { bgcolor: 'primary.dark' },
                  }}
                >
                  <CameraIcon fontSize="small" />
                </IconButton>
              </Box>

              {editing ? (
                <>
                  <TextField
                    fullWidth label="昵称" value={profile.nickname}
                    onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} sx={{ mb: 2 }}
                  />
                  <TextField
                    fullWidth label="个人简介" multiline rows={2} value={profile.bio}
                    onChange={(e) => setProfile({ ...profile, bio: e.target.value })} sx={{ mb: 2 }}
                  />
                  <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                    <Button onClick={() => setEditing(false)}>取消</Button>
                    <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveProfile} disabled={saving}>
                      {saving ? '保存中...' : '保存'}
                    </Button>
                  </Box>
                </>
              ) : (
                <>
                  <Typography variant="h5" gutterBottom>{user?.nickname || '未设置昵称'}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{user?.email}</Typography>
                  {profile.bio && <Typography variant="body2" sx={{ mb: 2 }}>{profile.bio}</Typography>}
                  <Chip label="考研战士" color="primary" size="small" sx={{ mb: 1 }} />
                  <Typography variant="caption" color="text.secondary" display="block">
                    加入于 2026 年 5 月
                  </Typography>
                  <Button startIcon={<EditIcon />} onClick={() => setEditing(true)} sx={{ mt: 2 }}>
                    编辑资料
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* 学习统计卡片（来自 authStore user） */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>学习统计</Typography>
              <List dense>
                <ListItem>
                  <ListItemText primary="学习天数" secondary={`${(user as any)?.total_days ?? 0} 天`} />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="练习次数" secondary={`${(user as any)?.practice_count ?? 0} 次`} />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="做题数量" secondary={`${(user as any)?.total_questions ?? 0} 题`} />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="正确率" />
                  <Typography variant="h6" color={((user as any)?.correct_rate ?? 0) >= 80 ? 'success.main' : 'warning.main'}>
                    {(user as any)?.correct_rate ?? 0}%
                  </Typography>
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="累计学习时长" secondary={`${(user as any)?.total_time ?? 0} 小时`} />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 右侧 - 标签页 */}
        <Grid item xs={12} md={8}>
          <Card>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tab icon={<PersonIcon />} label="基本信息" />
              <Tab icon={<NotificationsIcon />} label="通知设置" />
              <Tab icon={<SecurityIcon />} label="账号安全" />
              <Tab icon={<PaletteIcon />} label="外观" />
            </Tabs>

            <CardContent>
              {/* 基本信息 */}
              {tab === 0 && (
                <Box>
                  <Typography variant="h6" gutterBottom>基本信息</Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <TextField fullWidth label="昵称" value={profile.nickname}
                        onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField fullWidth label="邮箱" type="email" value={profile.email}
                        onChange={(e) => setProfile({ ...profile, email: e.target.value })} disabled />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField fullWidth label="手机号" value={profile.phone}
                        onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField fullWidth label="个人简介" multiline rows={3} value={profile.bio}
                        onChange={(e) => setProfile({ ...profile, bio: e.target.value })} />
                    </Grid>
                  </Grid>
                  <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveProfile} sx={{ mt: 3 }} disabled={saving}>
                    {saving ? '保存中...' : '保存修改'}
                  </Button>
                </Box>
              )}

              {/* 通知设置 */}
              {tab === 1 && (
                <Box>
                  <Typography variant="h6" gutterBottom>通知设置</Typography>
                  <List>
                    <ListItem>
                      <ListItemText primary="每日学习提醒" secondary="每天早上 8:00 推送今日学习任务" />
                      <Switch checked={(settings as any).notifications?.daily_reminder ?? true}
                        onChange={(e) => setSettings({ ...settings, notifications: { ...(settings as any).notifications, daily_reminder: e.target.checked } })} />
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemText primary="薄弱点提醒" secondary="当正确率低于 60% 时提醒复习" />
                      <Switch checked={(settings as any).notifications?.weak_point_alert ?? true}
                        onChange={(e) => setSettings({ ...settings, notifications: { ...(settings as any).notifications, weak_point_alert: e.target.checked } })} />
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemText primary="考试提醒" secondary="重要时间节点提醒" />
                      <Switch checked={(settings as any).notifications?.exam_reminder ?? true}
                        onChange={(e) => setSettings({ ...settings, notifications: { ...(settings as any).notifications, exam_reminder: e.target.checked } })} />
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemText primary="每周学习报告" secondary="每周一发送学习周报" />
                      <Switch checked={(settings as any).notifications?.weekly_report ?? false}
                        onChange={(e) => setSettings({ ...settings, notifications: { ...(settings as any).notifications, weekly_report: e.target.checked } })} />
                    </ListItem>
                  </List>
                  <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveSettings} sx={{ mt: 2 }}>
                    保存设置
                  </Button>
                </Box>
              )}

              {/* 账号安全 */}
              {tab === 2 && (
                <Box>
                  <Typography variant="h6" gutterBottom>账号安全</Typography>
                  <List>
                    <ListItem>
                      <ListItemIcon><EmailIcon /></ListItemIcon>
                      <ListItemText primary="绑定邮箱" secondary={user?.email || '未绑定'} />
                      <Button size="small">修改</Button>
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemIcon><SecurityIcon /></ListItemIcon>
                      <ListItemText primary="登录密码" secondary="上次修改于 30 天前" />
                      <Button size="small">修改密码</Button>
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemIcon><SecurityIcon /></ListItemIcon>
                      <ListItemText primary="两步验证" secondary="增强账号安全" />
                      <Button size="small" color="warning">未开启</Button>
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemIcon><SchoolIcon /></ListItemIcon>
                      <ListItemText primary="账号注销" secondary="永久删除账号及所有数据" />
                      <Button size="small" color="error">注销账号</Button>
                    </ListItem>
                  </List>
                </Box>
              )}

              {/* 外观设置 */}
              {tab === 3 && (
                <Box>
                  <Typography variant="h6" gutterBottom>外观设置</Typography>
                  <List>
                    <ListItem>
                      <ListItemIcon><PaletteIcon /></ListItemIcon>
                      <ListItemText primary="主题" />
                      <FormControlLabel
                        control={<Switch checked={((settings as any).appearance?.theme ?? 'light') === 'dark'}
                          onChange={(e) => setSettings({ ...settings, appearance: { ...(settings as any).appearance, theme: e.target.checked ? 'dark' : 'light' } })} />}
                        label={((settings as any).appearance?.theme ?? 'light') === 'dark' ? '深色' : '浅色'}
                      />
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemText primary="界面语言" />
                      <Chip label="简体中文" />
                    </ListItem>
                    <Divider />
                    <ListItem>
                      <ListItemText primary="字体大小" secondary="调整界面字体大小" />
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {[['小', 'small'], ['中', 'medium'], ['大', 'large']].map(([label, val]) => (
                          <Chip key={val} label={label}
                            onClick={() => setSettings({ ...settings, appearance: { ...(settings as any).appearance, font_size: val } })}
                            color={((settings as any).appearance?.font_size ?? 'medium') === val ? 'primary' : 'default'} />
                        ))}
                      </Box>
                    </ListItem>
                  </List>
                  <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveSettings} sx={{ mt: 2 }}>
                    保存设置
                  </Button>
                </Box>
              )}
            </CardContent>
          </Card>

          {/* 隐私设置卡片 */}
          <Card sx={{ mt: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>隐私设置</Typography>
              <List>
                <ListItem>
                  <ListItemText primary="公开我的学习统计" secondary="允许他人查看我的学习数据" />
                  <Switch checked={(settings as any).privacy?.show_stats ?? false}
                    onChange={(e) => setSettings({ ...settings, privacy: { ...(settings as any).privacy, show_stats: e.target.checked } })} />
                </ListItem>
                <Divider />
                <ListItem>
                  <ListItemText primary="显示我的个人主页" secondary="允许搜索引擎收录" />
                  <Switch checked={(settings as any).privacy?.show_profile ?? true}
                    onChange={(e) => setSettings({ ...settings, privacy: { ...(settings as any).privacy, show_profile: e.target.checked } })} />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Snackbar open={snackbar.open} autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  )
}
