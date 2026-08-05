"""Initial migration

Revision ID: 001_initial
Revises: 
Create Date: 2026-08-03 06:50:00

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers
revision = '001_initial'
down_revision = None
branch_labels = None
depends_on = None

def upgrade() -> None:
    # pgvector extension removed - using content_hash instead
    # op.execute('CREATE EXTENSION IF NOT EXISTS vector')
    
    # Users table
    op.create_table(
        'users',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('email', sa.String(255), nullable=False),
        sa.Column('password', sa.String(255), nullable=False),
        sa.Column('nickname', sa.String(100), nullable=True),
        sa.Column('avatar', sa.String(500), nullable=True),
        sa.Column('role', sa.String(20), nullable=False, server_default='student'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email')
    )
    op.create_index('ix_users_email', 'users', ['email'])
    
    # Subjects table
    op.create_table(
        'subjects',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('code', sa.String(50), nullable=False),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('category', sa.String(50), nullable=True),
        sa.Column('total_score', sa.Integer(), server_default='100'),
        sa.Column('duration', sa.Integer(), server_default='180'),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('exam_structure', postgresql.JSONB(), server_default='{}'),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('code')
    )
    op.create_index('ix_subjects_code', 'subjects', ['code'])
    
    # Knowledge points table
    op.create_table(
        'knowledge_points',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('subject_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('parent_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('code', sa.String(50), nullable=True),
        sa.Column('name', sa.String(200), nullable=False),
        sa.Column('level', sa.Integer(), server_default='1'),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('exam_frequency', sa.Integer(), server_default='0'),
        sa.Column('importance', sa.Float(), server_default='1.0'),
        sa.Column('prerequisites', postgresql.JSONB(), server_default='[]'),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['subject_id'], ['subjects.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['parent_id'], ['knowledge_points.id'], ondelete='SET NULL')
    )
    op.create_index('ix_knowledge_points_subject', 'knowledge_points', ['subject_id'])
    
    # Questions table
    op.create_table(
        'questions',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('subject_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('type', sa.String(30), nullable=False),
        sa.Column('stem', sa.Text(), nullable=False),
        sa.Column('stem_media', postgresql.JSONB(), server_default='[]'),
        sa.Column('options', postgresql.JSONB(), server_default='[]'),
        sa.Column('correct_answer', sa.String(500), nullable=False),
        sa.Column('correct_answer_media', postgresql.JSONB(), server_default='[]'),
        sa.Column('analysis', sa.Text(), nullable=True),
        sa.Column('analysis_media', postgresql.JSONB(), server_default='[]'),
        sa.Column('knowledge_point_ids', postgresql.JSONB(), server_default='[]'),
        sa.Column('primary_kp_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('kp_weights', postgresql.JSONB(), server_default='{}'),
        sa.Column('difficulty', sa.String(20), server_default='medium'),
        sa.Column('score', sa.Float(), server_default='5.0'),
        sa.Column('source', sa.String(100), nullable=True),
        sa.Column('source_url', sa.String(500), nullable=True),
        sa.Column('year', sa.Integer(), nullable=True),
        sa.Column('exam_frequency', sa.Integer(), server_default='0'),
        sa.Column('total_attempts', sa.Integer(), server_default='0'),
        sa.Column('correct_attempts', sa.Integer(), server_default='0'),
        # embedding removed - using content_hash instead
        sa.Column('is_verified', sa.Boolean(), server_default='false'),
        sa.Column('verified_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['subject_id'], ['subjects.id'], ondelete='CASCADE')
    )
    op.create_index('ix_questions_subject', 'questions', ['subject_id'])
    op.create_index('ix_questions_type', 'questions', ['type'])
    op.create_index('ix_questions_difficulty', 'questions', ['difficulty'])
    
    print('Database migration completed')

def downgrade() -> None:
    op.drop_table('questions')
    op.drop_table('knowledge_points')
    op.drop_table('subjects')
    op.drop_table('users')
    # op.execute('DROP EXTENSION IF EXISTS vector')
    
    print('Database rollback completed')
