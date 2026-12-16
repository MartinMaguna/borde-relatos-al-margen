import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createEditor, loginAgent, startTestDb } from './helpers.js';
import { faststart } from '../src/utils/faststart.js';

let db;
let app;
before(async () => {
  db = await startTestDb();
});
after(() => db.stop());
beforeEach(async () => {
  await db.reset();
  await createEditor(db.models.User);
  app = db.createApp();
});

const PARTE = 2 * 1024 * 1024;
const caja = (tipo, datos) => {
  const b = Buffer.alloc(8);
  b.writeUInt32BE(8 + datos.length, 0);
  b.write(tipo, 4, 'latin1');
  return Buffer.concat([b, datos]);
};
/** MP4 de prueba con "moov" al final y una tabla stco que apunta al inicio de los datos. */
function mp4ConMoovAlFinal(bytesDatos) {
  const ftyp = caja('ftyp', Buffer.from('isom\0\0\0\0', 'latin1'));
  const mdat = caja('mdat', Buffer.alloc(bytesDatos, 9));
  const stco = Buffer.alloc(12);
  stco.writeUInt32BE(1, 4);
  stco.writeUInt32BE(ftyp.length + 8, 8);
  const moov = caja('moov', caja('trak', caja('mdia', caja('minf', caja('stbl', caja('stco', stco))))));
  return Buffer.concat([ftyp, mdat, moov]);
}

async function subir(agent, archivo, { mime = 'video/mp4', name = 'info.mp4' } = {}) {
  const inicio = await agent.post('/api/admin/lsu-videos').send({ name, mime, size: archivo.length });
  assert.equal(inicio.status, 201, JSON.stringify(inicio.body));
  const { id, partes } = inicio.body.data;
  for (let n = 0; n < partes; n++) {
    const r = await agent
      .put(`/api/admin/lsu-videos/${id}/partes/${n}`)
      .set('Content-Type', 'application/octet-stream')
      .send(archivo.subarray(n * PARTE, (n + 1) * PARTE));
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  return { id, listo: await agent.post(`/api/admin/lsu-videos/${id}/listo`) };
}

test('se sube en partes, se reordena (faststart) y se sirve por rangos de hasta 2 MB', async () => {
  const editor = await loginAgent(app);
  const original = mp4ConMoovAlFinal(5 * 1024 * 1024);
  const { id, listo } = await subir(editor, original);
  assert.equal(listo.status, 200);
  assert.equal(listo.body.data.url, `/api/lsu-videos/${id}`);

  // Antes de terminar no se veía; ahora sí. Sin rango, la primera parte.
  const primera = await request(app).get(`/api/lsu-videos/${id}`).buffer(true).parse((res, cb) => {
    const c = [];
    res.on('data', (d) => c.push(d)).on('end', () => cb(null, Buffer.concat(c)));
  });
  assert.equal(primera.status, 206);
  assert.equal(primera.headers['content-range'], `bytes 0-${PARTE - 1}/${original.length}`);
  assert.equal(primera.headers['content-type'], 'video/mp4');

  // Reconstruido por rangos, es el MP4 con moov al principio.
  const trozos = [];
  for (let desde = 0; desde < original.length; desde += PARTE) {
    const r = await request(app)
      .get(`/api/lsu-videos/${id}`)
      .set('Range', `bytes=${desde}-`)
      .buffer(true)
      .parse((res, cb) => {
        const c = [];
        res.on('data', (d) => c.push(d)).on('end', () => cb(null, Buffer.concat(c)));
      });
    assert.equal(r.status, 206);
    assert.ok(r.body.length <= PARTE);
    trozos.push(r.body);
  }
  const servido = Buffer.concat(trozos);
  assert.deepEqual(servido, faststart(original));
  assert.equal(servido.toString('latin1', 4, 8), 'ftyp');
  assert.ok(servido.indexOf('moov') < servido.indexOf('mdat'), 'moov antes que mdat');

  const lista = await editor.get('/api/admin/lsu-videos');
  assert.equal(lista.body.data.length, 1);
  assert.equal(lista.body.meta.bytes, original.length);

  assert.equal((await editor.delete(`/api/admin/lsu-videos/${id}`)).status, 200);
  assert.equal((await request(app).get(`/api/lsu-videos/${id}`)).status, 404);
  const { LsuVideoParte } = await import('../src/models/LsuVideo.js');
  assert.equal(await LsuVideoParte.countDocuments(), 0, 'se borran sus partes');
});

test('faststart corrige los desplazamientos de la tabla stco', () => {
  const original = mp4ConMoovAlFinal(100);
  const ordenado = faststart(original);
  const moovEn = ordenado.indexOf('moov') - 4;
  const moovTam = ordenado.readUInt32BE(moovEn);
  const stco = ordenado.indexOf('stco') + 4;
  assert.equal(ordenado.readUInt32BE(stco + 8), original.indexOf('mdat') + 4 + moovTam);
  assert.equal(faststart(ordenado), ordenado, 'si ya está bien, no cambia');
});

test('rechaza archivos que no son video, demasiado grandes o sin sesión', async () => {
  const editor = await loginAgent(app);
  const { listo } = await subir(editor, Buffer.alloc(3000, 1), { name: 'falso.mp4' });
  assert.equal(listo.status, 415);
  assert.equal((await editor.get('/api/admin/lsu-videos')).body.data.length, 0, 'el archivo falso se descarta');

  const grande = await editor.post('/api/admin/lsu-videos').send({ name: 'g.mp4', mime: 'video/mp4', size: 41 * 1024 * 1024 });
  assert.equal(grande.status, 400);
  const mov = await editor.post('/api/admin/lsu-videos').send({ name: 'a.mov', mime: 'video/quicktime', size: 10 });
  assert.equal(mov.status, 400);

  const anonimo = await request(app).post('/api/admin/lsu-videos').send({ name: 'a.mp4', mime: 'video/mp4', size: 10 });
  assert.equal(anonimo.status, 401);
});

test('una parte de otro tamaño se rechaza; no se puede terminar con partes faltantes', async () => {
  const editor = await loginAgent(app);
  const inicio = await editor.post('/api/admin/lsu-videos').send({ name: 'a.mp4', mime: 'video/mp4', size: PARTE + 10 });
  const { id } = inicio.body.data;
  const mala = await editor.put(`/api/admin/lsu-videos/${id}/partes/0`).set('Content-Type', 'application/octet-stream').send(Buffer.alloc(5));
  assert.equal(mala.status, 400);
  const fin = await editor.post(`/api/admin/lsu-videos/${id}/listo`);
  assert.equal(fin.status, 400);
  assert.equal((await request(app).get(`/api/lsu-videos/${id}`)).status, 404, 'sin terminar no se sirve');
});
