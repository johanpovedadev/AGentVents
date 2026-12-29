-- Receptor de avisos (29 dic 2026, ADR-062). Johan: "si explota algún video viral, van a ser un poco de mensajes".
-- En fácil: la libreta del portero. Cada aviso que llega (hoy, los mensajes de WhatsApp que manda Evolution) se anota
-- aquí ANTES de entregarlo, así un reinicio no lo pierde. Técnico: bandeja de entrada durable (inbox pattern) con
-- estados, reintentos con espera (backoff) y bandeja de fallidos (dead-letter).
--   PENDIENTE  = anotado, falta entregarlo
--   ENTREGANDO = el mensajero lo tomó (si se cae, a los 2 min otro lo retoma)
--   ENTREGADO  = llegó a su destino; el texto (payload) se borra (regla 18: no guardar lo que escriben los clientes)
--   FALLIDO    = falló; se reintenta en proximo_intento
--   MUERTO     = falló 5 veces: queda para revisión o para reintentar a mano
CREATE TABLE IF NOT EXISTS social.evento_entrante (
    id               BIGSERIAL    PRIMARY KEY,
    tenant_id        BIGINT       NOT NULL,
    fuente           VARCHAR(30)  NOT NULL,
    instancia        VARCHAR(80)  NOT NULL,
    clave            VARCHAR(200) NOT NULL,
    payload          JSONB,
    estado           VARCHAR(20)  NOT NULL DEFAULT 'PENDIENTE'
                     CHECK (estado IN ('PENDIENTE', 'ENTREGANDO', 'ENTREGADO', 'FALLIDO', 'MUERTO')),
    intentos         INT          NOT NULL DEFAULT 0,
    proximo_intento  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    ultimo_error     VARCHAR(300),
    recibido_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizado_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    entregado_at     TIMESTAMPTZ,
    UNIQUE (fuente, instancia, clave)
);
CREATE INDEX IF NOT EXISTS evento_entrante_fila_idx ON social.evento_entrante (estado, proximo_intento)
    WHERE estado IN ('PENDIENTE', 'ENTREGANDO', 'FALLIDO');
CREATE INDEX IF NOT EXISTS evento_entrante_tenant_idx ON social.evento_entrante (tenant_id, recibido_at DESC);
