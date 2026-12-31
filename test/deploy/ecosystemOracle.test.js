const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const config = require('../../deploy/oracle/ecosystem.oracle.config.js');

test('el servidor corre los 3 informes, las tareas de redes y el receptor de webhooks, cada uno a su hora', () => {
  const byName = Object.fromEntries(config.apps.map((a) => [a.name, a]));
  assert.deepStrictEqual(Object.keys(byName).sort(), [
    'agentvents-analista', 'agentvents-blog-agente', 'agentvents-blog-reporte', 'agentvents-carruseles', 'agentvents-ganadores', 'agentvents-kaizen', 'agentvents-marketing', 'agentvents-oficina', 'agentvents-poner-voz', 'agentvents-redes-mensajes', 'agentvents-redes-metricas', 'agentvents-reels-programados', 'agentvents-referentes', 'agentvents-salon', 'agentvents-seguimientos', 'agentvents-selector-reels', 'agentvents-ventas',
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
  assert.strictEqual(byName['agentvents-referentes'].args, 'referentes scripts/reporteReferentes.js --telegram');
  assert.strictEqual(byName['agentvents-oficina'].cron_restart, '0 9 * * *', 'oficina de contenido: todos los días 9:00');
  assert.strictEqual(byName['agentvents-oficina'].args, '--telegram', 'el video llega a Telegram: Jarvis no ve la carpeta del servidor');
  assert.strictEqual(byName['agentvents-salon'].cron_restart, '*/15 7-22 * * *', 'salón de pruebas: cada 15 min de día, sube lo aprobado y mide');
  assert.strictEqual(byName['agentvents-carruseles'].cron_restart, '30 12-15 * * *', 'carruseles: 12:30, y las otras vueltas solo reintentan');
  assert.strictEqual(byName['agentvents-carruseles'].args, 'carruseles scripts/carruselDelDia.js --telegram');
  assert.strictEqual(byName['agentvents-reels-programados'].cron_restart, '*/15 7-20 * * *', 'reels de prueba: cada 15 min de día');
  assert.strictEqual(byName['agentvents-reels-programados'].args, 'reels-programados scripts/reelsProgramados.js --telegram');
  assert.strictEqual(byName['agentvents-salon'].args, 'salon scripts/salonPruebas.js --telegram');
  assert.strictEqual(byName['agentvents-selector-reels'].cron_restart, '40 6 * * *', 'escogedor de reels: antes del reel de las 7');
  assert.strictEqual(byName['agentvents-selector-reels'].args, 'selector-reels scripts/selectorReels.js --telegram');
  assert.strictEqual(byName['agentvents-selector-reels'].env.SELECTOR_REELS, 'aplicar', 'Johan eligió que la agenda salga con lo escogido (30 dic)');
  assert.strictEqual(byName['agentvents-kaizen'].cron_restart, '45 20 * * *', 'Kaizen: 8:45 p. m., después de los ganadores');
  assert.strictEqual(byName['agentvents-kaizen'].args, 'kaizen scripts/informeKaizen.js --telegram --guardar');
  assert.strictEqual(byName['agentvents-ganadores'].cron_restart, '30 20 * * *', 'ganadores: 8:30 p. m., después del último reel del día');
  assert.strictEqual(byName['agentvents-ganadores'].args, 'ganadores scripts/ganadores.js --telegram');
  assert.strictEqual(byName['agentvents-ganadores'].env.GANADORES_REELS, 'avisar', 'Johan dijo sí solo al aviso (30 dic, ADR-070)');
  assert.strictEqual(byName['agentvents-ganadores'].env.GANADORES_SEMILLA, undefined, 'la semilla del video del día sigue apagada');
  assert.strictEqual(byName['agentvents-reels-programados'].env.REELS_PRUEBA_GRADUACION, undefined, 'la agenda sigue en MANUAL hasta su sí');
  assert.deepStrictEqual(byName['agentvents-oficina'].env, { NODE_ENV: 'production', TZ: 'America/Bogota', VIDEO_VOZ: 'google', ALLOW_REAL_TTS: '1' },
    'la oficina sale con la voz de Lion sin prender el resto de la IA');
  assert.strictEqual(byName['agentvents-poner-voz'].cron_restart, '*/15 7-22 * * *', 'voz para videos ya armados: cada 15 min de día');
  assert.deepStrictEqual(byName['agentvents-poner-voz'].env, { NODE_ENV: 'production', TZ: 'America/Bogota', VIDEO_VOZ: 'google', ALLOW_REAL_TTS: '1' },
    'la fila de voz usa la voz de Lion sin prender el resto de la IA');
  assert.strictEqual(byName['agentvents-analista'].env.ALLOW_REAL_TTS, undefined, 'solo la oficina y la fila de voz usan la voz real');
});

test('el instalador registra y para la oficina, y avisa si falta FFmpeg sin instalarlo', () => {
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  assert.match(sh, /pm2 delete \$TAREAS/);
  assert.match(sh, /pm2 stop \$TAREAS/, 'todas las tareas esperan su hora, también la oficina y la fila de voz');
  assert.match(sh, /command -v ffmpeg/);
  assert.match(sh, /GOOGLE_TTS_API_KEY=\.\+/, 'avisa si falta la llave de la voz');
  assert.doesNotMatch(sh, /echo[^\n]*\$\(grep[^\n]*GOOGLE_TTS/, 'nunca muestra la llave');
  assert.doesNotMatch(sh, /^\s*sudo apt-get/m, 'no instala nada en el servidor por su cuenta');
  assert.match(sh, /poner WA_ESTADOS_DIR "\$ESTADOS313"/, 'la carpeta de estados del 313 se pone sola');
  assert.match(sh, /lion-stack\/saas-bot\/bot-wasap\/data\/estados\/service_store_vip\/pendientes/);
  assert.match(sh, /\[ -w "\$ESTADOS313" \]/, 'solo si se puede escribir ahí');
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

test('el instalador registra el catálogo de la oficina después de las migraciones', () => {
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  assert.ok(sh.indexOf('scripts/registrarAgentes.js') > sh.indexOf('scripts/migrate.js'));
});

test('las tareas sin registro propio pasan por scripts/conRegistro.js con su job; ventas sin guardar su mensaje', () => {
  const byName = Object.fromEntries(config.apps.map((a) => [a.name, a]));
  const root = path.resolve(__dirname, '..', '..');
  for (const name of ['agentvents-seguimientos', 'agentvents-ventas', 'agentvents-marketing', 'agentvents-ventas-envio', 'agentvents-blog-reporte', 'agentvents-blog-agente', 'agentvents-referentes', 'agentvents-youtube-comentarios']) {
    const app = byName[name];
    assert.strictEqual(app.script, 'scripts/conRegistro.js', name);
    const partes = app.args.split(' ');
    const script = partes[1] === '--solo-estado' ? partes[2] : partes[1];
    assert.ok(fs.existsSync(path.join(root, script)), `${name}: ${script}`);
    assert.strictEqual(app.job, undefined, 'job no se le pasa a PM2');
  }
  assert.match(byName['agentvents-ventas-envio'].args, /^ventas-313 --solo-estado scripts\/enviarPlanVentas\.js$/);
  assert.strictEqual(byName['agentvents-seguimientos'].args, 'seguimientos scripts/runScheduledReport.js seguimientos');
  assert.strictEqual(byName['agentvents-redes-metricas'].script, 'scripts/collectSocial.js', 'el recolector ya anota solo');
});

test('el instalador saca la lista de tareas del config: ninguna corre al actualizar (24 dic 2026)', () => {
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  assert.match(sh, /TAREAS=\$\(cd "\$NUEVO" && node -e "console\.log\(require\('\.\/deploy\/oracle\/ecosystem\.oracle\.config\.js'\)\.tareas\.map/);
  assert.doesNotMatch(sh, /pm2 stop agentvents-/, 'sin listas escritas a mano, que se quedan atrás');
  const nombres = config.tareas.map((t) => t.name);
  for (const n of ['agentvents-referentes', 'agentvents-youtube-comentarios', 'agentvents-oficina', 'agentvents-poner-voz']) assert.ok(nombres.includes(n), n);
});

test('el instalador conserva las llaves que solo están en el servidor, sin mostrarlas', () => {
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  const i = sh.indexOf('done < "$DEST/.env"');
  assert.ok(i > 0, 'lee el .env que ya está en el servidor');
  assert.ok(i < sh.indexOf('mv "$NUEVO" "$DEST"'), 'antes de cambiar de versión');
  assert.match(sh, /grep -qE "\^\$k=" "\$NUEVO\/\.env"/, 'si la llave ya viene del PC, gana la del PC');
  assert.doesNotMatch(sh, /echo[^\n]*\$linea/, 'nunca muestra una llave');
});

test('el instalador reinicia Caddy después de cambiar la carpeta, para que los videos no den 404 (28 dic 2026)', () => {
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  const reinicio = sh.indexOf('docker restart lion-stack-caddy-1');
  assert.ok(reinicio > sh.indexOf('mv "$NUEVO" "$DEST"'), 'después del cambio de carpeta');
  assert.ok(reinicio < sh.indexOf('== 6. Tareas en PM2'), 'antes de arrancar las tareas');
  assert.match(sh, /sudo -n docker restart lion-stack-caddy-1[^\n]*\|\| echo "AVISO/, 'si falla, avisa y sigue');
});

test('el receptor de Python (ADR-062) solo se registra cuando su entorno está instalado', () => {
  const ruta = require.resolve('../../deploy/oracle/ecosystem.oracle.config.js');
  const cargar = (python) => {
    delete require.cache[ruta];
    const antes = process.env.RECEPTOR_PYTHON;
    process.env.RECEPTOR_PYTHON = python;
    try { return require(ruta); } finally {
      if (antes === undefined) delete process.env.RECEPTOR_PYTHON; else process.env.RECEPTOR_PYTHON = antes;
      delete require.cache[ruta];
    }
  };
  const sin = cargar('/no/existe/python');
  assert.ok(!sin.apps.some((a) => a.name === 'agentvents-receptor'), 'sin entorno de Python no aparece en PM2');
  const con = cargar(process.execPath);
  const receptor = con.apps.find((a) => a.name === 'agentvents-receptor');
  assert.ok(receptor, 'con el entorno instalado queda como servicio');
  assert.strictEqual(receptor.args, '-m receptor');
  assert.strictEqual(receptor.interpreter, 'none');
  assert.strictEqual(receptor.autorestart, true);
  assert.deepStrictEqual(receptor.stop_exit_codes, [78], 'puerto ocupado o sin configuración: no se reinicia en bucle');
});

test('mientras el instalador registra las tareas, las que pasan por conRegistro no trabajan', () => {
  const os = require('node:os');
  const { registrando } = require('../../scripts/conRegistro');
  const sh = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_agentvents.sh'), 'utf8');
  assert.match(sh, /touch "\$DEST\/\.registrando"\npm2 start [^\n]+\n[^\n]+\npm2 stop \$TAREAS[^\n]+\nrm -f "\$DEST\/\.registrando"/);
  const marca = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'marca-')), '.registrando');
  assert.strictEqual(registrando(marca), false, 'sin marca corre normal');
  fs.writeFileSync(marca, '');
  assert.strictEqual(registrando(marca), true);
  assert.strictEqual(registrando(marca, Date.now() + 6 * 60 * 1000), false, 'una marca olvidada no apaga las tareas');
});
