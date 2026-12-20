-- Analista con TikTok (20 dic 2026, ADR-020).
-- El video del día guarda el id de su video publicado en tu TikTok (el que sale de la Display API), para que el
-- analista encuentre sus vistas. tiktok_publish_id (migración 006) es el id del BORRADOR y no sirve para medir:
-- el video publicado tiene otro id.
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS tiktok_media_id VARCHAR(100);
CREATE INDEX IF NOT EXISTS video_job_tiktok_media_idx ON social.video_job (tenant_id, tiktok_media_id);
