-- Respuestas del agente de comentarios (Johan, 12 dic 2026: "cada vez que comenten, de una vez respondan a la
-- persona, con algo que tenga que ver con lo que dijo, para que escriban más comentarios").
-- Una fila por comentario atendido (respondido o saltado): así el agente nunca responde dos veces el mismo.
CREATE TABLE IF NOT EXISTS social.comment_reply (
    id            BIGSERIAL PRIMARY KEY,
    platform      VARCHAR(20)  NOT NULL CHECK (platform IN ('instagram', 'facebook', 'youtube')),
    comment_id    VARCHAR(200) NOT NULL,
    post_id       VARCHAR(200),
    author        VARCHAR(200),
    comment_text  TEXT,
    action        VARCHAR(20)  NOT NULL CHECK (action IN ('REPLIED', 'SKIPPED', 'FAILED')),
    keyword       VARCHAR(20),
    reply_text    TEXT,
    private_sent  BOOLEAN      NOT NULL DEFAULT false,
    reason        VARCHAR(300),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (platform, comment_id)
);
CREATE INDEX IF NOT EXISTS comment_reply_created_idx ON social.comment_reply (created_at DESC);
