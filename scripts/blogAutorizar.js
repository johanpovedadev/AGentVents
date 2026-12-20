require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { execFile } = require('node:child_process');
const googleAuth = require('../services/blog/googleAuth');

/**
 * Conecta Google para el blog UNA vez, desde tu PC (ADR-019). Lo llama scripts\windows\autorizar_google_blog.bat.
 *
 * En fácil: abre Google en tu navegador, tú aceptas con tu cuenta del blog, y la llave queda escrita en el .env de
 * AGentVents (no se muestra en pantalla). Después el .bat sube ese .env al servidor.
 * Técnico: OAuth 2.0 con redirección a 127.0.0.1 (loopback). Primero revisa que el puerto esté libre (regla de Johan).
 * Puerto: BLOG_OAUTH_PUERTO (por defecto 8765). Si Google dice redirect_uri_mismatch, en Google Cloud > Credenciales,
 * en el cliente OAuth de YouTube agrega http://127.0.0.1:8765/ como URI de redirección autorizada.
 */

const ENV_FILE = path.join(__dirname, '..', '.env');

function puertoLibre(puerto) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen(puerto, '127.0.0.1');
  });
}

/** Reemplaza o agrega CLAVE=valor en el .env, sin tocar las demás líneas. */
function escribirEnEnv(archivo, clave, valor) {
  const lineas = fs.existsSync(archivo) ? fs.readFileSync(archivo, 'utf8').split(/\r?\n/) : [];
  const otras = lineas.filter((l) => !l.startsWith(`${clave}=`));
  while (otras.length && otras[otras.length - 1] === '') otras.pop();
  otras.push(`${clave}=${valor}`, '');
  fs.writeFileSync(archivo, otras.join('\n'));
}

/** Lo que pasa cuando Google te devuelve a 127.0.0.1 con el código. */
async function manejarRegreso(url, { state, redirectUri, env, fetchImpl, envFile }) {
  const q = new URL(url, redirectUri).searchParams;
  if (q.get('error')) return { listo: true, ok: false, texto: `Google dijo: ${q.get('error')}. No se guardó nada.` };
  if (!q.get('code')) return { listo: false };
  if (q.get('state') !== state) return { listo: true, ok: false, texto: 'La respuesta no corresponde a este intento (state distinto). No se guardó nada.' };
  const t = await googleAuth.canjearCodigo(q.get('code'), { env, redirectUri, fetchImpl });
  escribirEnEnv(envFile, 'GOOGLE_BLOG_REFRESH_TOKEN', t.refreshToken);
  const faltan = googleAuth.SCOPES.filter((s) => !t.scope.includes(s)).map((s) => s.split('/').pop());
  return {
    listo: true,
    ok: true,
    texto: faltan.length
      ? `Guardado, pero no diste estos permisos: ${faltan.join(', ')}. Esas partes del reporte quedan sin datos.`
      : 'Listo: Google del blog quedó conectado y la llave quedó en el .env (no se muestra).'
  };
}

function abrirNavegador(url) {
  if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', url]);
  else if (process.platform === 'darwin') execFile('open', [url]);
}

async function main({ env = process.env, fetchImpl = globalThis.fetch, envFile = ENV_FILE, abrir = abrirNavegador, log = console.log, esperaMs = 5 * 60 * 1000 } = {}) {
  const puerto = Number(env.BLOG_OAUTH_PUERTO || 8765);
  if (!(await puertoLibre(puerto))) return { ok: false, texto: `El puerto ${puerto} está ocupado. Cierra lo que lo usa o pon otro en BLOG_OAUTH_PUERTO.` };
  const redirectUri = `http://127.0.0.1:${puerto}/`;
  const state = crypto.randomBytes(16).toString('hex');
  const enlace = googleAuth.urlAutorizacion({ env, redirectUri, state });

  return new Promise((resolve) => {
    let fin = null;
    const server = http.createServer(async (req, res) => {
      try {
        const r = await manejarRegreso(req.url, { state, redirectUri, env, fetchImpl, envFile });
        if (!r.listo) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<p>${r.texto}</p><p>Ya puedes cerrar esta pestaña.</p>`);
        clearTimeout(fin);
        server.close();
        resolve({ ok: r.ok, texto: r.texto });
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(e.message);
        clearTimeout(fin);
        server.close();
        resolve({ ok: false, texto: e.message });
      }
    });
    server.listen(puerto, '127.0.0.1', () => {
      log('Se va a abrir Google. Entra con la cuenta dueña del blog y acepta los permisos.');
      log(`Si no se abre solo, copia este enlace en el navegador:\n${enlace}`);
      abrir(enlace);
    });
    fin = setTimeout(() => { server.close(); resolve({ ok: false, texto: 'Pasaron 5 minutos sin respuesta de Google. Vuelve a intentarlo.' }); }, esperaMs);
  });
}

if (require.main === module) {
  main().then((r) => { console.log(r.texto); if (!r.ok) process.exitCode = 1; });
}

module.exports = { main, escribirEnEnv, manejarRegreso, puertoLibre };
