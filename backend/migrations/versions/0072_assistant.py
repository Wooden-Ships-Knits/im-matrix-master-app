"""The assistant's conversations, and the changes it hands over to be saved.

31 Dec 2026: "let's put AI agent claude based in this dev app".

`assistant_chats.messages` is the conversation exactly as Claude is sent it,
because it has to be sent back unchanged. `assistant_cards` is a list of
changes a person is asked to save: `edits` is what was asked for, `rows` the
"was -> now" they read, `status` what they did with it.

Revision ID: 0072_assistant
Revises: 0071_collection_part
Create Date: 2026-12-31
"""
from alembic import op

revision = "0072_assistant"
down_revision = "0071_collection_part"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE assistant_chats (
            id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            username      text NOT NULL,
            title         text NOT NULL,
            messages      jsonb NOT NULL DEFAULT '[]',
            -- Which skill and tools the messages were made with.
            made_with     text NOT NULL DEFAULT '',
            -- How much of the conversation Claude read last time.
            context_tokens integer NOT NULL DEFAULT 0,
            input_tokens  bigint NOT NULL DEFAULT 0,
            cached_tokens bigint NOT NULL DEFAULT 0,
            output_tokens bigint NOT NULL DEFAULT 0,
            created_at    timestamptz NOT NULL DEFAULT now(),
            updated_at    timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX assistant_chats_mine ON assistant_chats (username, updated_at DESC);
        CREATE TABLE assistant_cards (
            id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            chat_id     bigint NOT NULL REFERENCES assistant_chats(id) ON DELETE CASCADE,
            tool_use_id text NOT NULL,
            edits       jsonb NOT NULL,
            rows        jsonb NOT NULL,
            status      text NOT NULL DEFAULT 'waiting'
                        CHECK (status IN ('waiting', 'saved', 'declined')),
            -- Has Claude been told what became of it?
            told        boolean NOT NULL DEFAULT false,
            created_at  timestamptz NOT NULL DEFAULT now(),
            answered_at timestamptz
        );
        CREATE INDEX assistant_cards_chat ON assistant_cards (chat_id);
    """)


def downgrade() -> None:
    op.execute("DROP TABLE assistant_cards; DROP TABLE assistant_chats;")
