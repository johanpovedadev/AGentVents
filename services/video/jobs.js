/**
 * Registro de los videos del día en social.video_job (la "cola de trabajos" del plan: idea → armado → esperando tu ✅
 * → publicado → medido).
 *
 * En fácil: cuando das ✅ y el video sale en Instagram, aquí se anota cuándo salió y con qué número lo identifica
 * Instagram. Con ese número el analista encuentra después sus vistas.
 */

async function registrarPublicacion({ jobId, igMediaId = null, fbPostId = null, tiktokPublishId = null, youtubeVideoId = null }, { db = require('../social/db'), now = () => new Date() } = {}) {
  // COALESCE: si una red no vino en esta publicación, se conserva lo que ya estaba anotado.
  await db.query(
    `UPDATE social.video_job SET estado = 'publicado', publicado_at = $2, ig_media_id = COALESCE($3, ig_media_id),
       fb_post_id = COALESCE($4, fb_post_id), tiktok_publish_id = COALESCE($5, tiktok_publish_id),
       youtube_video_id = COALESCE($6, youtube_video_id), updated_at = now()
     WHERE id = $1`,
    [jobId, now().toISOString(), igMediaId, fbPostId, tiktokPublishId, youtubeVideoId]
  );
}

/**
 * El video ya está como BORRADOR en TikTok o como Short PRIVADO en YouTube, pero nadie lo ve todavía (ADR-027): queda
 * "esperando_aprobacion" con sus ids. Cuando Johan lo publique en la app, el analista lo encuentra y lo pasa a
 * "publicado" (analista.enlazarTiktok). No toca un video que ya estaba publicado o medido.
 */
async function registrarBorradores({ jobId, tiktokPublishId = null, youtubeVideoId = null }, { db = require('../social/db') } = {}) {
  await db.query(
    `UPDATE social.video_job SET tiktok_publish_id = COALESCE($2, tiktok_publish_id), youtube_video_id = COALESCE($3, youtube_video_id),
       estado = CASE WHEN estado = 'armado' THEN 'esperando_aprobacion' ELSE estado END, updated_at = now()
     WHERE id = $1`,
    [jobId, tiktokPublishId, youtubeVideoId]
  );
}

/** Los publicados hace más de 7 días ya quedan medidos (el analista ya los contó). */
async function marcarMedidos(tenantId, { db, now = () => new Date() }) {
  const corte = new Date(now().getTime() - 7 * 24 * 3600 * 1000).toISOString();
  return db.query(
    `UPDATE social.video_job SET estado = 'medido', medido_at = now(), updated_at = now()
     WHERE tenant_id = $1 AND estado = 'publicado' AND publicado_at < $2 RETURNING id`,
    [tenantId, corte]
  );
}

module.exports = { registrarPublicacion, registrarBorradores, marcarMedidos };
