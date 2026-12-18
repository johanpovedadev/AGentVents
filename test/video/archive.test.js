const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const archive = require('../../services/video/archive');

function carpeta() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archivo-'));
  fs.mkdirSync(path.join(dir, 'Cartagena'));
  for (const f of ['playa.MP4', 'Cartagena/murallas.mov', 'Cartagena/atardecer.jpg', 'foto.png', 'notas.txt', '.oculto.mp4']) fs.writeFileSync(path.join(dir, f), 'x');
  return dir;
}

test('listMedia: videos y fotos de todas las subcarpetas, sin ocultos ni otros archivos', () => {
  const dir = carpeta();
  const items = archive.listMedia(dir);
  assert.deepEqual(items.map((i) => [path.relative(dir, i.path).replace(/\\/g, '/'), i.tipo]), [
    ['Cartagena/atardecer.jpg', 'foto'], ['Cartagena/murallas.mov', 'video'], ['foto.png', 'foto'], ['playa.MP4', 'video']
  ]);
  assert.throws(() => archive.listMedia(path.join(dir, 'no-existe')), /No encuentro la carpeta/);
  assert.throws(() => archive.listMedia(''), /No encuentro la carpeta/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pickClips: videos primero, repetible con la misma semilla y deja de últimas las tomas usadas', () => {
  const items = [
    { path: 'v1', tipo: 'video' }, { path: 'v2', tipo: 'video' }, { path: 'v3', tipo: 'video' },
    { path: 'f1', tipo: 'foto' }, { path: 'f2', tipo: 'foto' }
  ];
  const a = archive.pickClips(items, { count: 4, seed: '2026-12-18' });
  const b = archive.pickClips(items, { count: 4, seed: '2026-12-18' });
  assert.deepEqual(a, b);
  assert.deepEqual(a.slice(0, 3).map((i) => i.tipo), ['video', 'video', 'video']);
  assert.equal(a[3].tipo, 'foto');
  const evitando = archive.pickClips(items, { count: 3, seed: 's', avoid: ['v1', 'v2'] });
  assert.equal(evitando[0].path, 'v3');
  assert.deepEqual(archive.pickClips(items).length, 4);
  assert.equal(archive.tipoDe('x.webm'), 'video');
  assert.equal(archive.tipoDe('x.pdf'), null);
});
