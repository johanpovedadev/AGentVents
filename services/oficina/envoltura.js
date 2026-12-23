const { spawn } = require('node:child_process');
const { conRegistro } = require('./registro');

/**
 * Envoltura para anotar en social.job_run las corridas de tareas que no lo hacen solas (blog, ventas del 313,
 * referentes, comentarios de YouTube, informes), sin tocar su código (ADR-026).
 *
 * En fácil: es un "reloj de tarjeta" que se pone en la puerta: la tarea entra, trabaja como siempre y, al salir,
 * queda anotado si le fue bien o mal y la primera frase de lo que dijo. Para ventas solo se anota "bien" o "falló",
 * porque su mensaje puede traer nombres de clientes.
 *
 * Técnico: corre el script como proceso hijo con el mismo Node, reenvía su salida y toma el código de salida (0 = OK).
 */
function correrScript(script, args = [], { spawnImpl = spawn, salida = process.stdout } = {}) {
  return new Promise((resolve) => {
    const hijo = spawnImpl(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    let texto = '';
    hijo.stdout.on('data', (d) => { texto += d; salida.write(d); });
    hijo.on('error', (error) => resolve({ success: false, error: error.message, texto }));
    hijo.on('close', (code) => resolve(code === 0 ? { success: true, texto } : { success: false, error: `terminó con código ${code}`, texto }));
  });
}

/** modo 'salida': la primera línea de lo que imprimió; 'estado': solo bien o falló (para no guardar nombres). */
function resumenDe(r, modo) {
  if (modo === 'estado') return r.success ? 'Terminó bien' : `Falló: ${r.error}`;
  return r.texto && r.texto.trim() ? r.texto : (r.success ? 'Terminó bien' : `Falló: ${r.error}`);
}

async function correrConRegistro({ job, script, args = [], modo = 'salida' }, { db, correr = correrScript } = {}) {
  return conRegistro({ db, job }, () => correr(script, args), { resumen: (r) => resumenDe(r, modo) });
}

module.exports = { correrScript, correrConRegistro, resumenDe };
