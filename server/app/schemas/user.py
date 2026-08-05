"""User schemas for request/response validation."""
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class UserBase(BaseModel):
    """Base user schema."""
    email: EmailStr
    nickname: Optional[str] = None


class UserCreate(UserBase):
    """Schema for user registration."""
    password: str
    role: Optional[str] = "student"


class UserUpdate(BaseModel):
    """Schema for user update."""
    nickname: Optional[str] = None
    avatar: Optional[str] = None


class UserResponse(BaseModel):
    """Schema for user response."""
    id: str
    email: str
    nickname: Optional[str] = None
    avatar: Optional[str] = None
    role: str
    is_active: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    """Schema for token response."""
    access_token: str
    token_type: str = "bearer"
