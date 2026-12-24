#!/usr/bin/env node
'use strict';
/**
 * Del guion al plan del reel de Lion en 3D.
 * Uso: node scripts/planLion3d.js tools/lion3d/guion-mensaje-ausencia.json <carpeta_salida>
 * Deja <carpeta>/plan.json (lo lee Blender y el armado) y <carpeta>/lineas-voz.json (para ponerle la voz en el PC).
 */
const fs = require('node:fs');
const path = require('node:path');
const { planDesdeGuion, lineasVoz } = require('../services/video/lion3d');

function main(argv = process.argv.slice(2)) {
  const [guionRuta, salida] = argv;
  if (!guionRuta || !salida) {
    console.error('Uso: node scripts/planLion3d.js <guion.json> <carpeta_salida>');
    return 1;
  }
  const plan = planDesdeGuion(JSON.parse(fs.readFileSync(guionRuta, 'utf8')));
  fs.mkdirSync(salida, { recursive: true });
  fs.writeFileSync(path.join(salida, 'plan.json'), JSON.stringify(plan));
  fs.writeFileSync(path.join(salida, 'lineas-voz.json'), JSON.stringify(lineasVoz(plan), null, 1));
  console.log(`Plan listo: ${plan.cuadros} cuadros (${plan.duracion} s), ${plan.frases.length} frases → ${salida}`);
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
