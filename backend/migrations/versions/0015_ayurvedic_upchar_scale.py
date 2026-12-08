"""Create full-scale Ayurvedic Upchar catalog table with full-text & facet indexes.

Revision ID: ayurvedic_upchar_scale_0015
Revises: symptom_checker_scale_0014
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "ayurvedic_upchar_scale_0015"
down_revision: str | None = "symptom_checker_scale_0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ayurvedic_upchar_guides",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("guide_id", sa.String(160), nullable=False),
        sa.Column("title", sa.String(400), nullable=False),
        sa.Column("sanskrit_name", sa.String(400), nullable=False, server_default=""),
        sa.Column("dosha_focus", sa.String(160), nullable=False),
        sa.Column("category", sa.String(120), nullable=False),
        sa.Column("source_type", sa.String(48), nullable=False, server_default="curated"),
        sa.Column(
            "safety_tier",
            sa.String(48),
            nullable=False,
            server_default="household_diet_lifestyle",
        ),
        sa.Column(
            "source_name",
            sa.String(200),
            nullable=False,
            server_default="SwasthyaSetu Curated",
        ),
        sa.Column("classical_reference", sa.String(400), nullable=False, server_default=""),
        sa.Column("tier", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("target_themes", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("upchar_steps", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("ahara_diet", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("vihara_lifestyle", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("caution_conditions", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("avoid_allergens", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("prompt_suggestion", sa.Text(), nullable=False),
        sa.Column("search_text", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ayurvedic_upchar_guides")),
        sa.UniqueConstraint("guide_id", name=op.f("uq_ayurvedic_upchar_guides_guide_id")),
    )
    op.create_index(
        op.f("ix_ayurvedic_upchar_guides_category"),
        "ayurvedic_upchar_guides",
        ["category"],
    )
    op.create_index(
        op.f("ix_ayurvedic_upchar_guides_dosha_focus"),
        "ayurvedic_upchar_guides",
        ["dosha_focus"],
    )
    op.create_index(
        op.f("ix_ayurvedic_upchar_guides_source_type"),
        "ayurvedic_upchar_guides",
        ["source_type"],
    )
    op.create_index(
        op.f("ix_ayurvedic_upchar_guides_tier"),
        "ayurvedic_upchar_guides",
        ["tier"],
    )
    op.create_index(
        "ix_ayurvedic_upchar_guides_tier_id",
        "ayurvedic_upchar_guides",
        ["tier", "id"],
    )
    op.execute(
        "CREATE INDEX ix_ayurvedic_upchar_guides_search_tsv "
        "ON ayurvedic_upchar_guides USING GIN (to_tsvector('simple', search_text))"
    )
    op.execute(
        "CREATE INDEX ix_ayurvedic_upchar_guides_title_lower "
        "ON ayurvedic_upchar_guides (lower(title))"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_ayurvedic_upchar_guides_title_lower")
    op.execute("DROP INDEX IF EXISTS ix_ayurvedic_upchar_guides_search_tsv")
    op.drop_index("ix_ayurvedic_upchar_guides_tier_id", table_name="ayurvedic_upchar_guides")
    op.drop_index(op.f("ix_ayurvedic_upchar_guides_tier"), table_name="ayurvedic_upchar_guides")
    op.drop_index(
        op.f("ix_ayurvedic_upchar_guides_source_type"),
        table_name="ayurvedic_upchar_guides",
    )
    op.drop_index(
        op.f("ix_ayurvedic_upchar_guides_dosha_focus"),
        table_name="ayurvedic_upchar_guides",
    )
    op.drop_index(
        op.f("ix_ayurvedic_upchar_guides_category"),
        table_name="ayurvedic_upchar_guides",
    )
    op.drop_table("ayurvedic_upchar_guides")
