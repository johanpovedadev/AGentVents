-- Salón de pruebas de Instagram (20 dic 2026, ADR-028).
-- Un experimento = el mismo video de Lion en varias versiones (6 estilos con el mismo gancho, o un estilo con varios
-- ganchos), subidas como reels de prueba (solo las ve gente que no te sigue) con UN ✅ para todo el lote.
-- A las 72 h se miden y queda anotado qué estilo o qué gancho ganó.
CREATE TABLE IF NOT EXISTS social.experimento (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       BIGINT        NOT NULL,
    ronda           VARCHAR(20)   NOT NULL CHECK (ronda IN ('estilos', 'ganchos')),
    maestro_job_id  BIGINT,
    estado          VARCHAR(30)   NOT NULL DEFAULT 'armando'
                    CHECK (estado IN ('armando', 'esperando_aprobacion', 'aprobado', 'publicado', 'medido', 'descartado', 'error')),
    versiones       JSONB         NOT NULL DEFAULT '[]'::jsonb,
    resultados      JSONB,
    ganador_estilo  VARCHAR(30),
    ganador_gancho  VARCHAR(40),
    veredicto       VARCHAR(500),
    error           VARCHAR(500),
    aprobado_at     TIMESTAMPTZ,
    publicado_at    TIMESTAMPTZ,
    medido_at       TIMESTAMPTZ,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experimento_tenant_idx ON social.experimento (tenant_id, estado);

-- Cada versión es una fila de social.video_job (así el publicador y el analista la ven como cualquier video).
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS experimento_id BIGINT;
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS estilo         VARCHAR(30);
ALTER TABLE social.video_job ADD COLUMN IF NOT EXISTS gancho_id      VARCHAR(40);
CREATE INDEX IF NOT EXISTS video_job_experimento_idx ON social.video_job (experimento_id);
