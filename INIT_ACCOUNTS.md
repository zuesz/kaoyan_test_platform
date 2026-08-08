# 初始账号与数据说明

> 生成时间：2026-08-08 16:26 GMT+8

---

## 测试账号

| 角色 | 邮箱 | 昵称 | 密码 | 备注 |
|------|------|------|------|------|
| STUDENT | alice@example.com | Alice Tester | `Alice123456` | 普通学生账号 |
| ADMIN | admin@test.com | Admin | `Admin123456` | 管理员，需数据库设 role=ADMIN |

> ⚠️ 新注册用户无预设密码，请通过数据库直接插入或调用 seed 脚本初始化。

---

## 数据库概况

| 表 / 资源 | 数量 |
|-----------|------|
| questions | 23 |
| subjects | 7 |
| error_questions | 2 |
| test_sessions | 10 |

---

## 科目列表

| ID | 代码 | 名称 | 类别 |
|----|------|------|------|
| — | politics | 考研政治 | POLITICAL |
| — | political3 | kao yan zhengzhi | POLITICAL |
| — | english_1 | 考研英语一 | ENGLISH |
| — | math_1 | 考研数学一 | MATH |
| — | computer_408 | 计算机408 | SPECIALIZED |
| — | political2 | kao yan zhengzhi | POLITICAL |
| — | political_2024 | 考研政治 | POLITICAL |

---

## 快速启动验证

```bash
# 1. 启动后端（8000）
cd server
$env:UVICORN_HOST="0.0.0.0"; $env:UVICORN_PORT="8000"
Start-Process python -ArgumentList "-m uvicorn app.main:app --host 0.0.0.0 --port 8000" -WindowStyle Hidden

# 2. 启动前端（5173）
cd client
npm run dev

# 3. 登录
# 学生: alice@example.com / Alice123456
# 管理员: admin@test.com / Admin123456
```

---

## 管理员账号初始化（如需新建）

密码通过 PBKDF2+SHA256 哈希存储，参考 `app/core/security.py` 的 `verify_password` / `get_password_hash`。

直接 SQL 插入示例：

```sql
INSERT INTO users (id, email, nickname, hashed_password, role, is_active, created_at, updated_at)
VALUES (
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab', floor(random() * 4) + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
  'newuser@example.com',
  '新用户',
  '通过 Python get_password_hash("NewPass123") 生成',
  'STUDENT',
  1,
  datetime('now'),
  datetime('now')
);
```
