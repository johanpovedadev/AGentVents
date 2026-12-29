-- Comentarios sin perder (29 dic 2026, Johan: "si explota algún video viral, van a ser un poco de mensajes").
-- Antes: un comentario cuya respuesta falló quedaba FAILED para siempre (nunca se reintentaba) y uno que estaba en
-- proceso cuando el programa se reiniciaba se perdía. Ahora la tabla es también la fila de trabajo (cola en Postgres):
--   PENDING = apuntado, falta contestarle (o alguien lo está atendiendo)
--   FAILED  = falló, se vuelve a intentar en next_try_at (espera que crece: backoff)
--   DEAD    = falló 3 veces: bandeja de fallidos (dead-letter); se le avisa a Johan
ALTER TABLE social.comment_reply DROP CONSTRAINT IF EXISTS comment_reply_action_check;
ALTER TABLE social.comment_reply ADD CONSTRAINT comment_reply_action_check
    CHECK (action IN ('PENDING', 'REPLIED', 'SKIPPED', 'FAILED', 'DEAD'));
ALTER TABLE social.comment_reply ADD COLUMN IF NOT EXISTS attempts    INT         NOT NULL DEFAULT 0;
ALTER TABLE social.comment_reply ADD COLUMN IF NOT EXISTS next_try_at TIMESTAMPTZ;
ALTER TABLE social.comment_reply ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ NOT NULL DEFAULT now();
-- Los FAILED viejos: los de las últimas 24 h se reintentan ya; los más viejos van a la bandeja de fallidos
-- (contestar un comentario de hace días se ve raro).
UPDATE social.comment_reply SET attempts = 1, next_try_at = now() WHERE action = 'FAILED' AND created_at > now() - interval '24 hours';
UPDATE social.comment_reply SET attempts = 1, action = 'DEAD' WHERE action = 'FAILED' AND created_at <= now() - interval '24 hours';
CREATE INDEX IF NOT EXISTS comment_reply_fila_idx ON social.comment_reply (action, next_try_at) WHERE action IN ('PENDING', 'FAILED');
