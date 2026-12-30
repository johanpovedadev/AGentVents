// Vigilante del receptor (ADR-063): se prueba el script de verdad con curl, pm2 y los dos scripts de cambio de
// mentira en el PATH. Nada sale a la red ni toca PM2 ni Evolution.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'vigilar_receptor.sh');

function montar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vigilante-'));
  const bin = path.join(dir, 'bin');
  const estado = path.join(dir, 'estado');
  fs.mkdirSync(bin);
  const log = path.join(dir, 'log.txt');
  const escribir = (nombre, cuerpo) => { fs.writeFileSync(path.join(bin, nombre), `#!/usr/bin/env bash\n${cuerpo}\n`); fs.chmodSync(path.join(bin, nombre), 0o755); };
  // curl: /salud contesta solo si existe el archivo "sano".
  escribir('curl', `[ -f "${dir}/sano" ]`);
  // pm2: jlist dice el estado guardado en "pm2_estado"; lo demás se anota.
  escribir('pm2', `case "$1" in jlist) e=$(cat "${dir}/pm2_estado" 2>/dev/null); [ -n "$e" ] && echo "[{\\"name\\":\\"agentvents-receptor\\",\\"pm2_env\\":{\\"status\\":\\"$e\\"}}]" || echo '[]';; *) echo "pm2 $*" >> "${log}";; esac`);
  escribir('instalar.sh', `echo instalar >> "${log}"; [ -f "${dir}/instalar_falla" ] && { echo "   Redis no arrancó (estado 'restarting')."; exit 1; }; echo online > "${dir}/pm2_estado"; : > "${dir}/venv_python"; chmod +x "${dir}/venv_python"`);
  escribir('cambiar.sh', `echo "cambiar $1" >> "${log}"; [ -f "${dir}/cambiar_falla" ] && exit 1; exit 0`);
  const conf = path.join(dir, 'receptor.conf');
  const correr = (modo) => {
    fs.writeFileSync(conf, `# prueba\nRECEPTOR_MODO=${modo}\n`);
    const r = spawnSync('bash', [SCRIPT], {
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`, HOME: dir,
        RECEPTOR_CONF: conf, RECEPTOR_ESTADO_DIR: estado,
        RECEPTOR_INSTALAR: path.join(bin, 'instalar.sh'), RECEPTOR_CAMBIAR: path.join(bin, 'cambiar.sh'),
        RECEPTOR_PYTHON: path.join(dir, 'venv_python'),
      },
    });
    assert.strictEqual(r.status, 0, r.stderr);
    return r.stdout;
  };
  return {
    dir, correr,
    log: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''),
    limpiarLog: () => fs.rmSync(log, { force: true }),
    ruta: () => fs.readFileSync(path.join(estado, 'receptor_ruta'), 'utf8').trim(),
    poner: (archivo, contenido = '') => fs.writeFileSync(path.join(dir, archivo), contenido),
    quitar: (archivo) => fs.rmSync(path.join(dir, archivo), { force: true }),
    yaInstalado: () => { fs.writeFileSync(path.join(dir, 'venv_python'), ''); fs.chmodSync(path.join(dir, 'venv_python'), 0o755); fs.writeFileSync(path.join(dir, 'pm2_estado'), 'online'); },
  };
}

test('apagado (lo que viene en el repo): no instala, no cambia nada y no avisa', () => {
  const v = montar();
  assert.strictEqual(v.correr('apagado'), '');
  assert.strictEqual(v.log(), '');
});

test('el interruptor del repo tiene un modo válido (30 dic 2026: instalado)', () => {
  const conf = fs.readFileSync(path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'receptor.conf'), 'utf8');
  assert.match(conf, /^RECEPTOR_MODO=(apagado|instalado|prendido)$/m);
  assert.strictEqual(conf.match(/^RECEPTOR_MODO=/gm).length, 1, 'una sola línea de modo');
});

test('instalado: lo instala una vez y deja el WhatsApp directo', () => {
  const v = montar();
  v.poner('sano');
  const salida = v.correr('instalado');
  assert.match(salida, /^RESUMEN: receptor instalado/m);
  assert.strictEqual(v.log(), 'instalar\n');
  v.limpiarLog();
  assert.strictEqual(v.correr('instalado'), '', 'la segunda vuelta no hace nada');
  assert.strictEqual(v.log(), '');
});

test('prendido y sano: pasa el WhatsApp por el receptor, avisa una vez y lo vuelve a poner en cada vuelta', () => {
  const v = montar();
  v.yaInstalado();
  v.poner('sano');
  assert.match(v.correr('prendido'), /^AVISO: el WhatsApp del 313 ahora pasa por el receptor/m);
  assert.strictEqual(v.ruta(), 'receptor');
  v.limpiarLog();
  assert.strictEqual(v.correr('prendido'), '', 'sin aviso repetido');
  assert.strictEqual(v.log(), 'cambiar receptor\n', 'se corrige solo si escucha_313.sh lo devolvió a directo');
});

test('prendido y el receptor se cae: aguanta una falla, a la segunda devuelve el WhatsApp a directo, avisa y reinicia', () => {
  const v = montar();
  v.yaInstalado();
  v.poner('sano');
  v.correr('prendido');
  v.quitar('sano');
  v.limpiarLog();
  assert.strictEqual(v.correr('prendido'), '', 'una falla sola puede ser un reinicio normal');
  assert.strictEqual(v.ruta(), 'receptor');
  const salida = v.correr('prendido');
  assert.match(salida, /^AVISO: el receptor no contestó 2 revisiones seguidas: devolví el WhatsApp del 313 a la ruta directa/m);
  assert.strictEqual(v.ruta(), 'directo');
  assert.match(v.log(), /cambiar directo\npm2 restart agentvents-receptor/);
  assert.doesNotMatch(v.correr('prendido'), /AVISO/, 'no repite el aviso mientras siga caído');
  v.poner('sano');
  assert.match(v.correr('prendido'), /ahora pasa por el receptor/, 'cuando vuelve, lo pasa otra vez');
  assert.strictEqual(v.ruta(), 'receptor');
});

test('apagar con un PR: devuelve el WhatsApp a directo y detiene el receptor', () => {
  const v = montar();
  v.yaInstalado();
  v.poner('sano');
  v.correr('prendido');
  v.limpiarLog();
  const salida = v.correr('apagado');
  assert.match(salida, /^AVISO: interruptor en apagado: el WhatsApp del 313 volvió a la ruta directa/m);
  assert.match(salida, /^RESUMEN: receptor detenido/m);
  assert.strictEqual(v.ruta(), 'directo');
  assert.match(v.log(), /cambiar directo\npm2 stop agentvents-receptor\npm2 save/);
});

test('bajar de prendido a instalado: WhatsApp directo y el receptor sigue para pruebas', () => {
  const v = montar();
  v.yaInstalado();
  v.poner('sano');
  v.correr('prendido');
  assert.match(v.correr('instalado'), /volvió a la ruta directa \(el receptor sigue prendido/);
  assert.strictEqual(v.ruta(), 'directo');
});

test('si la instalación falla, avisa una sola vez y lo reintenta en la siguiente vuelta', () => {
  const v = montar();
  v.poner('instalar_falla');
  assert.match(v.correr('prendido'), /^AVISO: no pude instalar el receptor/m);
  assert.strictEqual(v.correr('prendido'), '', 'no repite el aviso');
  assert.strictEqual(v.log(), 'instalar\ninstalar\n');
  v.quitar('instalar_falla');
  v.poner('sano');
  const salida = v.correr('prendido');
  assert.match(salida, /RESUMEN: receptor instalado/);
  assert.match(salida, /ahora pasa por el receptor/);
});

test('si Evolution no acepta el cambio, lo dice y no marca la ruta como cambiada', () => {
  const v = montar();
  v.yaInstalado();
  v.poner('sano');
  v.poner('cambiar_falla');
  assert.match(v.correr('prendido'), /no pude pasarle el WhatsApp del 313; sigue por la ruta directa/);
  assert.strictEqual(fs.existsSync(path.join(v.dir, 'estado', 'receptor_ruta')), false);
});

test('un modo mal escrito no hace nada y avisa', () => {
  const v = montar();
  assert.match(v.correr('prendid'), /^AVISO: receptor.conf tiene un modo desconocido/m);
  assert.strictEqual(v.log(), '');
});

test('el vigilante nunca imprime llaves', () => {
  const sh = fs.readFileSync(SCRIPT, 'utf8');
  assert.doesNotMatch(sh, /TOKEN|APIKEY|REDIS_URL/, 'no lee llaves: eso lo hacen los scripts que llama');
});

test('si la instalación falló y PM2 lo muestra en línea pero no contesta, vuelve a instalar (30 dic 2026)', () => {
  const v = montar();
  v.yaInstalado(); // venv y PM2 "online": como en Oracle, con Redis reiniciándose
  v.poner('instalar_falla');
  fs.mkdirSync(path.join(v.dir, 'estado'), { recursive: true });
  fs.writeFileSync(path.join(v.dir, 'estado', 'receptor_instalar_fallo'), '');
  assert.strictEqual(v.correr('instalado'), '', 'sigue fallando: no repite el aviso');
  assert.strictEqual(v.log(), 'instalar\n', 'pero sí lo intenta otra vez');
  v.quitar('instalar_falla');
  v.poner('sano');
  assert.match(v.correr('instalado'), /RESUMEN: el receptor ya quedó instalado y contesta/);
  v.limpiarLog();
  assert.strictEqual(v.correr('instalado'), '', 'sin aviso repetido');
  assert.strictEqual(v.log(), '', 'ya sano, no se vuelve a instalar');
});

test('el aviso de instalación fallida trae la última línea del instalador', () => {
  const v = montar();
  v.poner('instalar_falla');
  assert.match(v.correr('instalado'), /Última línea: Redis no arrancó \(estado 'restarting'\)\./);
});
