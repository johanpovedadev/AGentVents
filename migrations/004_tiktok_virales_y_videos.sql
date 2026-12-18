-- Agente de TikTok y productor de video (Johan, 18 dic 2026: "TikTok y el armado de los videos").
-- Multi-tenant: las dos tablas llevan tenant_id y toda lectura filtra por él.

-- Videos virales encontrados por el buscador (de cualquier autor, no solo cuentas seguidas).
-- Los números salen de TikTok; NULL = TikTok no lo entregó (nunca 0).
CREATE TABLE IF NOT EXISTS social.viral_video (
    id                BIGSERIAL PRIMARY KEY,
    tenant_id         BIGINT        NOT NULL,
    platform          VARCHAR(20)   NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube')),
    platform_media_id VARCHAR(100)  NOT NULL,
    author_handle     VARCHAR(100),
    author_followers  BIGINT,
    caption           TEXT,
    permalink         TEXT,
    published_at      TIMESTAMPTZ,
    duration_s        INTEGER,
    views             BIGINT,
    likes             BIGINT,
    comments          BIGINT,
    shares            BIGINT,
    saves             BIGINT,
    score             NUMERIC(10, 2),
    base              VARCHAR(10)   CHECK (base IN ('autor', 'lote')),
    search_terms      VARCHAR(300),
    explicacion       JSONB,
    first_seen        TIMESTAMPTZ   NOT NULL DEFAULT now(),
    last_seen         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, platform, platform_media_id)
);
CREATE INDEX IF NOT EXISTS viral_video_tenant_idx ON social.viral_video (tenant_id, first_seen DESC);

-- Cola de videos del productor (el "orquestador con cola de trabajos" del plan): cada video es una fila que avanza
-- idea → armado → esperando_aprobacion → publicado → medido. El productor deja la fila en esperando_aprobacion;
-- publicar sigue pidiendo el ✅ de Johan.
CREATE TABLE IF NOT EXISTS social.video_job (
    id            BIGSERIAL PRIMARY KEY,
    tenant_id     BIGINT        NOT NULL,
    estado        VARCHAR(30)   NOT NULL DEFAULT 'idea'
                  CHECK (estado IN ('idea', 'armado', 'esperando_aprobacion', 'publicado', 'medido', 'error')),
    -- personaje (el león), avatar (Johan, uno por semana) o viajes (solo tomas)
    formato       VARCHAR(20)   CHECK (formato IN ('personaje', 'avatar', 'viajes')),
    titular       VARCHAR(200),
    texto         TEXT,
    voz           VARCHAR(20),
    archivo       TEXT,
    duracion_s    NUMERIC(8, 2),
    clips         JSONB,
    error         VARCHAR(500),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS video_job_tenant_idx ON social.video_job (tenant_id, estado);
