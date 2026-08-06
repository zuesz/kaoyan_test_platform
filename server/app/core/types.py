"""Database type compatibility for SQLite and PostgreSQL."""
from sqlalchemy import String, JSON
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB
import uuid


def get_uuid_column():
    """Get UUID column type based on database."""
    # For now, use String(36) for compatibility
    # PostgreSQL can use UUID(as_uuid=True) with proper dialect
    return String(36)


def get_json_column():
    """Get JSON column type based on database."""
    # Use standard JSON for compatibility
    return JSON


def generate_uuid():
    """Generate a UUID string."""
    return str(uuid.uuid4())
