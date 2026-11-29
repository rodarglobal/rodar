"""Blindagem da Demo pública: livro de uso (tetos de tour, sessão e ligação que sobrevivem a reinício e ao
reset da rota de demonstração) e a marca de ligação da demo, cuja fala de quem atende não é gravada."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261129_uso_demo"
down_revision: Union[str, None] = "20261127_seq_ocoren"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("ligacaorecebedor", sa.Column("demo_publica", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "uso_demo",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tipo", sa.String(), nullable=False),
        sa.Column("visitante", sa.String(), nullable=False, server_default=""),
        sa.Column("alvo", sa.String(), nullable=False, server_default=""),
        sa.Column("em", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_uso_demo_tipo", "uso_demo", ["tipo"])
    op.create_index("ix_uso_demo_em", "uso_demo", ["em"])


def downgrade() -> None:
    op.drop_index("ix_uso_demo_em", table_name="uso_demo")
    op.drop_index("ix_uso_demo_tipo", table_name="uso_demo")
    op.drop_table("uso_demo")
    op.drop_column("ligacaorecebedor", "demo_publica")
