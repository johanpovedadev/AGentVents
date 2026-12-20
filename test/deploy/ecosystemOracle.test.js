const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const config = require('../../deploy/oracle/ecosystem.oracle.config.js');

test('el servidor corre los 3 informes, las tareas de redes y el receptor de webhooks, cada uno a su hora', () => {
  const byName = Object.fromEntries(config.apps.map((a) => [a.name, a]));
  assert.deepStrictEqual(Object.keys(byName).sort(), [
    'agentvents-analista', 'agentvents-blog-agente', 'agentvents-blog-reporte', 'agentvents-marketing', 'agentvents-redes-mensajes', 'agentvents-redes-metricas', 'agentvents-referentes', 'agentvents-seguimientos', 'agentvents-ventas',
    'agentvents-ventas-envio', 'agentvents-webhooks', 'agentvents-youtube-comentarios',
  ]);
  assert.strictEqual(byName['agentvents-ventas-envio'].cron_restart, '35 9 * * 1-5', 'ventas por WhatsApp: lunes a viernes, después del plan');
  assert.strictEqual(byName['agentvents-youtube-comentarios'].cron_restart, '*/15 7-22 * * *', 'YouTube no tiene webhook: cada 15 min de día');
  assert.strictEqual(byName['agentvents-seguimientos'].cron_restart, '0 6 * * 1-6');
  assert.strictEqual(byName['agentvents-redes-mensajes'].cron_restart, '43 */2 * * *');
  assert.strictEqual(byName['agentvents-redes-metricas'].cron_restart, '47 6 * * *', 'el resumen de redes va en la mañana');
  assert.strictEqual(byName['agentvents-analista'].cron_restart, '30 7 * * 1', 'el analista corre el lunes, después de la foto de métricas');
  assert.strictEqual(byName['agentvents-analista'].args, '--telegram');
  assert.strictEqual(byName['agentvents-blog-reporte'].cron_restart, '50 5 * * 4', 'reporte del blog: jueves, como la tarea de Cowork');
  assert.strictEqual(byName['agentvents-blog-agente'].cron_restart, '10 6 * * 5', 'borrador del blog: viernes');
  assert.strictEqual(byName['agentvents-referentes'].cron_restart, '0 8 * * 0', 'referentes: domingo 8:00');
  assert.strictEqual(byName['agentvents-referentes'].args, '--telegram');
});

test('cada tarea termina sola, en hora de Bogotá, y su script existe en el repo', () => {
  const root = path.resolve(__dirname, '..', '..');
  for (const app of config.apps) {
    const servicio = config.servicios.some((s) => s.name === app.name);
    assert.strictEqual(app.autorestart, servicio, `${app.name}: solo los servicios siempre prendidos se reinician solos`);
    if (servicio) assert.strictEqual(app.cron_restart, undefined, `${app.name}: un servicio no tiene hora`);
    assert.strictEqual(app.env.TZ, 'America/Bogota', app.name);
    assert.strictEqual(app.cwd, root, app.name);
    assert.ok(fs.existsSync(path.join(root, app.script)), `${app.name}: ${app.script}`);
  }
});

test('el importador de chats de WhatsApp NO se muda (lee archivos del PC)', () => {
  assert.ok(!config.apps.some((a) => /importWhatsappChats/.test(a.script)));
});
