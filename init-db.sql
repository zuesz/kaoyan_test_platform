-- 考研测试平台数据库初始化
-- PostgreSQL 16 + JSONB 支持

-- 数据库创建（由 docker-compose 环境变量完成）
-- 这里创建扩展和初始表

-- 创建 UUID 扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 设置默认字符集
SET client_encoding TO 'UTF8';
