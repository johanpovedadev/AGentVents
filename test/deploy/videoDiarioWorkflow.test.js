const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const yml = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'video-diario.yml'), 'utf8');

test('video diario en la nube: hora de Bogotá fuera de las horas de descanso y solo lectura', () => {
  assert.match(yml, /cron: '17 9 \* \* \*'\n\s+timezone: 'America\/Bogota'/);
  assert.match(yml, /permissions:\n\s+contents: read/);
  assert.match(yml, /node scripts\/videoDelDia\.js --nube/);
});

test('video diario en la nube: el material privado no queda expuesto en el repo público', () => {
  assert.doesNotMatch(yml, /upload-artifact/, 'nada de artefactos: en un repo público cualquiera los descarga');
  assert.match(yml, /repository: \$\{\{ secrets\.ARCHIVO_REPO \}\}/);
  assert.match(yml, /persist-credentials: false/);
  assert.doesNotMatch(yml, /ALLOW_REAL_AI: '1'/, 'la IA real solo se enciende si hay llave');
  for (const s of ['HERMES_BOT_TOKEN', 'HERMES_CHAT_ID', 'ARCHIVO_REPO', 'ARCHIVO_TOKEN', 'GOOGLE_TTS_API_KEY']) {
    assert.match(yml, new RegExp(`secrets\\.${s}`));
  }
});
