from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime
from uuid import UUID

# ===== 用户相关 Schema =====

class UserCreate(BaseModel):
    """"""用户注册请求"""""""""email: EmailStr
    password: str = Field(..., min_length=6, max_length=50)
    nickname: Optional[str] = Field(None, max_length=100)
    
    class Config:
        json_schema_extra = {""""example": {
                "email": "student@example.com",
                "password": "password123",
                "nickname": "考研学子""""}
        }

class UserLogin(BaseModel):"""""""""用户登录请求"""""""""email: EmailStr
    password: str
    
    class Config:
        json_schema_extra = {""""example": {
                "email": "student@example.com",
                "password": "password123""""}
        }

class UserResponse(BaseModel):"""""""""用户响应"""""""""id: UUID
    email: str
    nickname: Optional[str] = None
    avatar: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime
    
    class Config:
        from_attributes = True

class Token(BaseModel):"""""""""JWT Token 响应"""""""""access_token: str
    token_type: str =""""bearer""""user: UserResponse
    
    class Config:
        json_schema_extra = {""""example": {
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "token_type": "bearer",
                "user": {
                    "id": "123e4567-e89b-12d3-a456-426614174000",
                    "email": "student@example.com",
                    "nickname": "考研学子",
                    "role": "student",
                    "is_active": True,
                    "created_at": "2026-08-03T06:00:00"
                }
            }
        }
