-- La oficina de agentes vista desde Lion Platform (20 dic 2026, ADR-025).
-- 1) Catálogo de agentes: lo escribe AGentVents al instalarse (scripts/registrarAgentes.js) desde
--    deploy/oracle/ecosystem.oracle.config.js, así la hora vive en un solo lugar. Lion Platform solo lo lee.
CREATE TABLE IF NOT EXISTS social.agente (
    job         VARCHAR(40)  PRIMARY KEY,
    orden       INTEGER      NOT NULL,
    nombre      VARCHAR(80)  NOT NULL,
    rol         VARCHAR(200) NOT NULL,
    -- Lo que se ve debajo del botsito mientras trabaja ("armando el video con Lion").
    haciendo    VARCHAR(200) NOT NULL,
    pm2         VARCHAR(60),
    cron        VARCHAR(40),
    activo      BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- 2) Cada corrida ya queda en social.job_run (el recolector y los mensajes lo hacían desde el inicio). Ahora también
--    las de la oficina, con un resumen corto en palabras de negocio (nunca textos de clientes) y si algo quedó
--    esperando el ✅ de Johan.
ALTER TABLE social.job_run ADD COLUMN IF NOT EXISTS tenant_id         BIGINT;
ALTER TABLE social.job_run ADD COLUMN IF NOT EXISTS resumen           VARCHAR(300);
ALTER TABLE social.job_run ADD COLUMN IF NOT EXISTS espera_aprobacion BOOLEAN NOT NULL DEFAULT FALSE;
-- 3) Lion, el jefe, revisa cada trabajo antes de que llegue a Johan: aprobado o devuelto, con el motivo.
ALTER TABLE social.job_run ADD COLUMN IF NOT EXISTS revision          VARCHAR(10) CHECK (revision IN ('aprobado', 'devuelto'));
ALTER TABLE social.job_run ADD COLUMN IF NOT EXISTS revision_motivo   VARCHAR(300);
CREATE INDEX IF NOT EXISTS job_run_job_idx ON social.job_run (job, started_at DESC);
