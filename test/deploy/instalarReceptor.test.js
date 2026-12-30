// Instalador del receptor (ADR-062/069): se corre el script de verdad con Docker, PM2, sudo, pip y curl de mentira.
// El Docker falso imita al de verdad: Redis corre con otro usuario y no arranca si su archivo de configuración no se
// puede leer (lo que pasó en Oracle el 30 dic 2026: el contenedor quedó reiniciándose).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '..', '..', 'deploy', 'oracle', 'instalar_receptor.sh');

function montar({ envAgv = 'SOCIAL_TENANT_ID=7\n', envStack = 'ESCUCHA_313_WEBHOOK=hook313\n' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instalar-receptor-'));
  const home = path.join(dir, 'home');
  const bin = path.join(dir, 'bin');
  const agv = path.join(dir, 'agv');
  const log = path.join(dir, 'log.txt');
  const estado = path.join(dir, 'redis_estado');
  for (const d of [home, bin, agv, path.join(home, '.venvs', 'receptor', 'bin')]) fs.mkdirSync(d, { recursive: true });
  const ejecutable = (f, cuerpo) => { fs.writeFileSync(f, `#!/usr/bin/env bash\n${cuerpo}\n`); fs.chmodSync(f, 0o755); };
  ejecutable(path.join(home, '.venvs', 'receptor', 'bin', 'python'), 'exit 0');
  ejecutable(path.join(home, '.venvs', 'receptor', 'bin', 'pip'), `echo "pip $*" >> "${log}"`);
  ejecutable(path.join(bin, 'sudo'), '[ "$1" = -n ] && shift; exec "$@"');
  ejecutable(path.join(bin, 'pm2'), `echo "pm2 $*" >> "${log}"`);
  ejecutable(path.join(bin, 'curl'), 'echo \'{"ok":true}\'');
  // Docker: "run" deja el contenedor corriendo solo si el archivo montado lo puede leer cualquiera (como el uid 999).
  ejecutable(path.join(bin, 'docker'), `echo "docker $*" >> "${log}"
case "$1" in
  inspect) [ -f "${estado}" ] && cat "${estado}" || exit 1 ;;
  rm) rm -f "${estado}" ;;
  run) conf=$(printf '%s\\n' "$@" | sed -n 's#^\\(.*redis.conf\\):/usr/local.*#\\1#p'); m=$(stat -c %a "$conf"); [ "\${m: -1}" -ge 4 ] && echo running > "${estado}" || echo restarting > "${estado}"; echo abc ;;
  logs) echo "Fatal error, can't open config file: Permission denied" ;;
  stop) echo exited > "${estado}" ;;
esac`);
  fs.writeFileSync(path.join(agv, '.env'), envAgv);
  const stack = path.join(dir, 'stack.env');
  fs.writeFileSync(stack, envStack);
  const correr = () => spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: home, AGENTVENTS_DIR: agv, LION_STACK_ENV: stack },
  });
  return {
    correr, home, estado,
    conf: path.join(home, 'lion-redis', 'redis.conf'),
    env: () => fs.readFileSync(path.join(agv, '.env'), 'utf8'),
    log: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''),
  };
}

test('instalación nueva: Redis arranca porque su configuración se puede leer, y las llaves quedan en el .env', () => {
  const m = montar();
  const r = m.correr();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.strictEqual((fs.statSync(m.conf).mode & 0o777).toString(8), '644', 'Redis corre con otro usuario: tiene que poder leerlo');
  assert.strictEqual((fs.statSync(path.dirname(m.conf)).mode & 0o777).toString(8), '700', 'la carpeta solo la abre este usuario');
  assert.strictEqual(fs.readFileSync(m.estado, 'utf8').trim(), 'running');
  const env = m.env();
  for (const k of ['REDIS_URL', 'RECEPTOR_ADMIN_TOKEN', 'RECEPTOR_TOKEN_313', 'RECEPTOR_RUTAS']) assert.match(env, new RegExp(`^${k}=`, 'm'));
  assert.match(env, /"tenant_id":7/);
  assert.match(env, /8099\/evolution\/hook313/);
  const clave = fs.readFileSync(m.conf, 'utf8').match(/^requirepass (\S+)/m)[1];
  assert.ok(!r.stdout.includes(clave) && !r.stderr.includes(clave), 'nunca muestra la clave de Redis');
  assert.match(m.log(), /pm2 start deploy\/oracle\/ecosystem.oracle.config.js --only agentvents-receptor/);
});

test('arregla lo que quedó del 30 dic: configuración en 600 y lion-redis reiniciándose', () => {
  const m = montar();
  fs.mkdirSync(path.dirname(m.conf), { recursive: true, mode: 0o700 });
  fs.writeFileSync(m.conf, 'requirepass vieja\nappendonly yes\n', { mode: 0o600 });
  fs.writeFileSync(m.estado, 'restarting');
  const r = m.correr();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /lion-redis estaba 'restarting': lo creo de nuevo/);
  assert.match(m.log(), /docker rm -f lion-redis[\s\S]*docker run -d --name lion-redis/);
  assert.strictEqual(fs.readFileSync(m.estado, 'utf8').trim(), 'running');
  assert.match(fs.readFileSync(m.conf, 'utf8'), /requirepass vieja/, 'no cambia la clave que ya había');
});

test('si Redis igual no arranca, lo dice, lo detiene para que no quede reiniciándose y no prende el receptor', () => {
  const m = montar();
  const conf = m.conf;
  fs.mkdirSync(path.dirname(conf), { recursive: true });
  fs.writeFileSync(conf, 'requirepass x\n');
  // chmod falso: el archivo queda ilegible aunque el script lo intente.
  const bin = path.join(path.dirname(m.home), 'bin');
  fs.writeFileSync(path.join(bin, 'chmod'), '#!/usr/bin/env bash\ncase "$2" in *redis.conf) /bin/chmod 600 "$2";; *) /bin/chmod "$@";; esac\n');
  fs.chmodSync(path.join(bin, 'chmod'), 0o755);
  const r = m.correr();
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /Redis no arrancó \(estado 'restarting'\)/);
  assert.match(r.stdout, /Permission denied/);
  assert.strictEqual(fs.readFileSync(m.estado, 'utf8').trim(), 'exited');
  assert.doesNotMatch(m.log(), /pm2 start/);
});

test('sin SOCIAL_TENANT_ID dice qué falta en vez de salirse sin decir nada', () => {
  const m = montar({ envAgv: 'OTRA=1\n' });
  const r = m.correr();
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /Falta SOCIAL_TENANT_ID/);
});
