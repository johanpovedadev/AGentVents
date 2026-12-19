-- Banco de ganchos (Johan, 19 dic 2026: "que se validen los videos de la competencia y también de cuentas grandes").
-- Cada fila es el gancho (los primeros segundos: título del Short o primera línea del reel) de un video que el buscador
-- de virales midió contra lo normal de SU creador. validado = rindió 2× o más de ese normal. Multi-tenant: tenant_id.
CREATE TABLE IF NOT EXISTS social.hook_bank (
    id                BIGSERIAL PRIMARY KEY,
    tenant_id         BIGINT        NOT NULL,
    platform          VARCHAR(20)   NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube')),
    platform_media_id VARCHAR(100)  NOT NULL,
    author_handle     VARCHAR(100),
    author_followers  BIGINT,
    -- competencia (negocios de citas, automatización con IA) o cuenta_grande (creadores grandes de referencia)
    segmento          VARCHAR(20)   NOT NULL CHECK (segmento IN ('competencia', 'cuenta_grande')),
    texto             VARCHAR(200)  NOT NULL,
    tipo              VARCHAR(30)   NOT NULL,
    score             NUMERIC(10, 2),
    base              VARCHAR(10)   CHECK (base IN ('autor', 'lote')),
    views             BIGINT,
    permalink         TEXT,
    validado          BOOLEAN       NOT NULL DEFAULT false,
    first_seen        TIMESTAMPTZ   NOT NULL DEFAULT now(),
    last_seen         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, platform, platform_media_id)
);
CREATE INDEX IF NOT EXISTS hook_bank_tenant_idx ON social.hook_bank (tenant_id, validado, last_seen DESC);

-- Reparto del video maestro: id de cada red, para no publicar dos veces lo mismo al reintentar.
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS tiktok_publish_id VARCHAR(100);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS youtube_video_id  VARCHAR(100);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS es_prueba_de      BIGINT;
