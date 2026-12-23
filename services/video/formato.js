const path = require('node:path');

/**
 * Formato del video del día (decisión de Johan, 18 dic 2026): uno por semana con su avatar y los demás con un
 * personaje animado, el león.
 *
 * En fácil: el lunes (o el día que escojas) sale el video "con tu cara"; los otros días habla el león encima de
 * tus tomas de viaje. Si toca avatar pero no hay video del avatar, sale el león y te avisa.
 *
 * Técnico: funciones puras. `formatoDelDia` decide por día de la semana en hora de Bogotá; `resolverFormato`
 * aplica lo que pidas por línea de comandos y el respaldo cuando falta el archivo del avatar.
 */

const FORMATOS = ['auto', 'personaje', 'avatar', 'viajes'];
const DIAS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
const PERSONAJES_DIR = path.join(__dirname, '..', '..', 'assets', 'personajes');

/** Día de la semana en Bogotá (UTC-5, sin horario de verano). */
function diaBogota(date) {
  return new Date(date.getTime() - 5 * 3600 * 1000).getUTCDay();
}

/** Número de día a partir de "lunes", "1", etc. Por defecto lunes. */
function diaAvatarDe(valor) {
  if (valor === undefined || valor === null || valor === '') return 1;
  const texto = String(valor).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (texto in DIAS) return DIAS[texto];
  const n = Number(texto);
  if (Number.isInteger(n) && n >= 0 && n <= 6) return n;
  throw new Error(`Día del avatar no válido: ${valor}. Usa lunes, martes... o 0 a 6.`);
}

function formatoDelDia(date, { diaAvatar = 1 } = {}) {
  return diaBogota(date) === diaAvatar ? 'avatar' : 'personaje';
}

/** Devuelve { formato, aviso } listo para el productor. */
function resolverFormato({ formato = 'auto', avatar, date, diaAvatar }) {
  if (!FORMATOS.includes(formato)) throw new Error(`Formato no válido: ${formato}. Usa ${FORMATOS.join(', ')}.`);
  const elegido = formato === 'auto' ? formatoDelDia(date, { diaAvatar: diaAvatarDe(diaAvatar) }) : formato;
  if (elegido === 'avatar' && !avatar) {
    if (formato === 'avatar') throw new Error('El formato avatar necesita el video del avatar (--avatar).');
    return { formato: 'personaje', aviso: 'Hoy tocaba el video con tu avatar, pero no hay archivo del avatar; salió con el león.' };
  }
  return { formato: elegido, aviso: null };
}

/** Las dos poses (boca cerrada y abierta) de un personaje guardado en assets/personajes/<nombre>/. */
function posesDe(nombre = 'leon', { fs = require('node:fs'), dir = PERSONAJES_DIR } = {}) {
  const carpeta = path.join(dir, nombre);
  const poses = { cerrada: path.join(carpeta, 'cerrada.png'), abierta: path.join(carpeta, 'abierta.png') };
  if (!fs.existsSync(poses.cerrada) || !fs.existsSync(poses.abierta)) {
    throw new Error(`No encuentro el personaje "${nombre}" (necesita cerrada.png y abierta.png en ${carpeta}).`);
  }
  return poses;
}

module.exports = { FORMATOS, formatoDelDia, resolverFormato, diaAvatarDe, diaBogota, posesDe, PERSONAJES_DIR };
