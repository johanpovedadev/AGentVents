-- Publicador y analista del video diario (dic 2026, ADR-011).
-- El video del día guarda de qué tema y de qué viral salió, cuándo se publicó y con qué id en cada red,
-- para que el analista lo cruce con sus métricas y con los chats que llegaron después.
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS tema            VARCHAR(80);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS viral_permalink TEXT;
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS publicado_at    TIMESTAMPTZ;
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS ig_media_id     VARCHAR(100);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS fb_post_id      VARCHAR(100);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS medido_at       TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS video_job_publicado_idx ON social.video_job (tenant_id, publicado_at);
