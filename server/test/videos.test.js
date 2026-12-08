import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createEditor, loginAgent, startTestDb } from './helpers.js';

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

/** Un "WebM" mínimo: la firma EBML y relleno. */
const webm = (bytes = 2000) => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(bytes, 7)]);
/** Un "MP4" mínimo: la caja ftyp al principio. */
const mp4 = (bytes = 2000) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom', 'latin1'), Buffer.alloc(bytes, 3)]);

const enviar = (agent, body, { mime = 'video/webm', duracion = '8.2' } = {}) =>
  agent.post('/api/videos').set('Content-Type', mime).set('X-Duracion', duracion).send(body);

test('un video llega pendiente: no se muestra hasta que el equipo lo aprueba', async () => {
  const res = await enviar(request.agent(app), webm());
  assert.equal(res.status, 201);
  assert.equal(res.body.data.status, 'pendiente');
  assert.deepEqual((await request(app).get('/api/videos')).body.data, []);
  assert.equal((await request(app).get(`/api/videos/${res.body.data.id}/archivo`)).status, 404, 'el archivo tampoco');

  const editor = await loginAgent(app);
  const [pendiente] = (await editor.get('/api/admin/videos')).body.data;
  assert.equal(pendiente.status, 'pendiente');
  assert.equal(pendiente.data, undefined, 'el listado no trae el archivo');
  assert.equal(pendiente.duration, 8.2);
  assert.equal((await editor.get(`/api/admin/videos/${pendiente.id}/archivo`)).status, 200, 'el equipo lo puede ver para revisarlo');

  assert.equal((await editor.patch(`/api/admin/videos/${pendiente.id}`).send({ status: 'aprobado' })).status, 200);
  const publicos = (await request(app).get('/api/videos')).body.data;
  assert.deepEqual(publicos.map((v) => v.url), [`/api/videos/${pendiente.id}/archivo`]);
});

test('el archivo se sirve con su tipo, caché y rangos (Safari los necesita)', async () => {
  const id = (await enviar(request.agent(app), mp4(5000), { mime: 'video/mp4' })).body.data.id;
  const editor = await loginAgent(app);
  await editor.patch(`/api/admin/videos/${id}`).send({ status: 'aprobado' });

  const completo = await request(app).get(`/api/videos/${id}/archivo`).buffer(true).parse((r, cb) => {
    const partes = [];
    r.on('data', (c) => partes.push(c));
    r.on('end', () => cb(null, Buffer.concat(partes)));
  });
  assert.equal(completo.status, 200);
  assert.equal(completo.headers['content-type'], 'video/mp4');
  assert.match(completo.headers['cache-control'], /public/);
  assert.equal(completo.body.length, 5012);

  const parte = await request(app).get(`/api/videos/${id}/archivo`).set('Range', 'bytes=0-99');
  assert.equal(parte.status, 206);
  assert.equal(parte.headers['content-range'], 'bytes 0-99/5012');
  assert.equal((await request(app).get(`/api/videos/${id}/archivo`).set('Range', 'bytes=9999-')).status, 416);
});

test('solo videos de verdad, de hasta 10 segundos y no demasiado pesados', async () => {
  const agent = request.agent(app);
  // Un archivo que dice ser video pero no lo es.
  assert.equal((await enviar(agent, Buffer.from('<html>hola</html>'.repeat(10)))).status, 415);
  assert.equal((await enviar(agent, webm(), { mime: 'video/quicktime' })).status, 415);
  const largo = await enviar(agent, webm(), { duracion: '25' });
  assert.equal(largo.status, 400);
  assert.match(largo.body.error.message, /hasta 10 segundos/);
  const pesado = await enviar(agent, webm(3.5 * 1024 * 1024));
  assert.equal(pesado.status, 413);
  assert.match(pesado.body.error.message, /demasiado pesado/);
  // Los rechazos no hacen esperar: el siguiente envío correcto entra.
  assert.equal((await enviar(agent, webm())).status, 201);
});

test('un video por minuto por conexión; otra persona de la misma red puede enviar', async () => {
  const a = request.agent(app);
  assert.equal((await enviar(a, webm())).status, 201);
  const otra = await enviar(a, webm());
  assert.equal(otra.status, 429);
  assert.match(otra.body.error.message, /Esperá 60 segundos/);
  assert.equal((await enviar(request.agent(app), webm())).status, 201);
});

test('con demasiados videos esperando revisión, deja de recibir y lo dice', async () => {
  const { VideoClip } = await import('../src/models/VideoClip.js');
  await VideoClip.insertMany(Array.from({ length: 60 }, () => ({ data: webm(), mime: 'video/webm', size: 2004, duration: 5 })));
  const res = await enviar(request.agent(app), webm());
  assert.equal(res.status, 503);
  assert.match(res.body.error.message, /no estamos recibiendo más videos/);
});

test('moderación: solo con sesión; ocultar lo saca y eliminar libera el espacio', async () => {
  const id = (await enviar(request.agent(app), webm())).body.data.id;
  assert.equal((await request(app).get('/api/admin/videos')).status, 401);
  assert.equal((await request(app).patch(`/api/admin/videos/${id}`).send({ status: 'aprobado' })).status, 401);

  const editor = await loginAgent(app);
  await editor.patch(`/api/admin/videos/${id}`).send({ status: 'aprobado' });
  await editor.patch(`/api/admin/videos/${id}`).send({ status: 'oculto' });
  assert.deepEqual((await request(app).get('/api/videos')).body.data, []);
  assert.equal((await editor.patch(`/api/admin/videos/${id}`).send({ status: 'otro' })).status, 400);

  const lista = await editor.get('/api/admin/videos');
  assert.equal(lista.body.meta.bytes, 2004);
  assert.equal((await editor.delete(`/api/admin/videos/${id}`)).status, 200);
  assert.equal((await editor.get('/api/admin/videos')).body.meta.bytes, 0);
});
