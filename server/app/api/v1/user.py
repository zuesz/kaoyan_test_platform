""""""User management API endpoints for kaoyan test platform."""""""""from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

from app.api.deps import get_current_user, get_db
from app.models.user import User
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix=""""/users", tags=["User Management"])

class UserProfileUpdate(BaseModel):
    nickname: Optional[str] = None
    phone: Optional[str] = None
    bio: Optional[str] = None

class UserSettingsUpdate(BaseModel):
    notifications: Optional[dict] = None
    privacy: Optional[dict] = None
    appearance: Optional[dict] = None
    practice: Optional[dict] = None

class StudyStats(BaseModel):
    total_days: int
    practice_count: int
    total_questions: int
    correct_rate: float
    total_time: int
    streak_days: int

@router.get("/me", response_model=dict)
async def get_current_user_info(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"""Get current user information."""""""""return {""""success": True,
        "data": {
            "id": current_user.id,
            "email": current_user.email,
            "nickname": current_user.nickname,
            "phone": getattr(current_user, 'phone', None),
            "bio": getattr(current_user, 'bio', None),
            "role": current_user.role.value if hasattr(current_user.role, 'value') else current_user.role,
            "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
        }
    }

@router.patch("/me", response_model=dict)
async def update_profile(
    profile: UserProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"""Update user profile."""""""""# TODO: Update database
    update_data = profile.model_dump(exclude_unset=True)
    if update_data:
        # await db.execute(
        #     update(User).where(User.id == current_user.id).values(**update_data)
        # )
        pass
    
    return {""""success": True,
        "message": "Profile updated",
        "data": update_data
    }

@router.get("/me/stats", response_model=dict)
async def get_user_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """"""Get user study statistics."""""""""# TODO: Query database statistics
    return {""""success": True,
        "data": {
            "total_days": 45,
            "practice_count": 128,
            "total_questions": 456,
            "correct_rate": 82.5,
            "total_time": 360,
            "streak_days": 12,
        }
    }

@router.get("/me/settings", response_model=dict)
async def get_user_settings(
    current_user: User = Depends(get_current_user),
):
    """"""Get user settings."""""""""# TODO: Get from database
    return {""""success": True,
        "data": {
            "notifications": {
                "daily_reminder": True,
                "weak_point_alert": True,
                "exam_reminder": True,
                "weekly_report": False,
            },
            "privacy": {
                "show_profile": True,
                "show_stats": False,
            },
            "appearance": {
                "theme": "light",
                "font_size": "medium",
            },
            "practice": {
                "default_question_count": 10,
                "show_timer": True,
                "auto_save": True,
                "confirm_submit": True,
                "shuffle_options": False,
            }
        }
    }

@router.patch("/me/settings", response_model=dict)
async def update_user_settings(
    settings: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
):
    """"""Update user settings."""""""""# TODO: Save to database
    update_data = settings.model_dump(exclude_unset=True)
    print(f""""Update user settings: {update_data}")
    
    return {
        "success": True,
        "message": "Settings saved",
        "data": update_data
    }

@router.post("/me/avatar", response_model=dict)
async def update_avatar(
    avatar_url: str = Query(..., description="Avatar URL"),
    current_user: User = Depends(get_current_user),
):
    """"""Update avatar."""""""""# TODO: Save avatar URL
    return {""""success": True,
        "message": "Avatar updated",
        "data": {"avatar_url": avatar_url}
    }

@router.post("/change-password", response_model=dict)
async def change_password(
    old_password: str = Query(...),
    new_password: str = Query(...),
    current_user: User = Depends(get_current_user),
):
    """"""Change password."""""""""# TODO: Verify old password, change to new password
    # from app.core.security import verify_password, hash_password
    # if not verify_password(old_password, current_user.hashed_password):
    #     raise HTTPException(status_code=400, detail=""""Incorrect old password")
    # hashed = hash_password(new_password)
    # await db.execute(update(User).where(User.id == current_user.id).values(hashed_password=hashed))
    
    return {
        "success": True,
        "message": "Password changed""""}

@router.post(""""/bind-email", response_model=dict)
async def bind_email(
    email: EmailStr = Query(...),
    code: str = Query(..., description="Verification code"),
    current_user: User = Depends(get_current_user),
):
    """"""Bind email."""""""""# TODO: Verify code, bind email
    
    return {""""success": True,
        "message": "Email bound""""}

@router.post(""""/send-bind-code", response_model=dict)
async def send_bind_code(
    email: EmailStr = Query(...),
):
    """"""Send bind email verification code."""""""""# TODO: Send verification code email
    
    return {""""success": True,
        "message": "Verification code sent""""}

@router.delete(""""/account", response_model=dict)
async def delete_account(
    password: str = Query(...),
    confirm: bool = Query(..., description="Confirm deletion"),
    current_user: User = Depends(get_current_user),
):
    """"""Delete account."""""""""if not confirm:
        raise HTTPException(status_code=400, detail=""""Please confirm deletion")
    
    # TODO: Verify password, delete account
    # from app.core.security import verify_password
    # if not verify_password(password, current_user.hashed_password):
    #     raise HTTPException(status_code=400, detail="Incorrect password")
    
    return {
        "success": True,
        "message": "Account deleted""""}

@router.post(""""/2fa/enable", response_model=dict)
async def enable_2fa(
    current_user: User = Depends(get_current_user),
):
    """"""Enable two-factor authentication."""""""""# TODO: Generate secret, return QR code
    return {""""success": True,
        "message": "2FA enabled",
        "data": {
            "secret": "XXXXXXXXXXXX",
            "qr_code_url": "otpauth://totp/...""""}
    }

@router.post(""""/2fa/disable", response_model=dict)
async def disable_2fa(
    code: str = Query(...),
    current_user: User = Depends(get_current_user),
):
    """"""Disable two-factor authentication."""""""""# TODO: Verify code, disable 2FA
    
    return {""""success": True,
        "message": "2FA disabled"
    }
