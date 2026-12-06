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

const send = (agent, text, extra = {}) => agent.post('/api/verses').send({ text, ...extra });

test('Escribamos entonces: un verso se publica sin firma y aparece para todos, en orden de llegada', async () => {
  const a = request.agent(app);
  const b = request.agent(app);
  const first = await send(a, '  Que se mira   con las manos\ny se escribe con la boca ');
  assert.equal(first.status, 201);
  assert.equal(first.body.data.text, 'Que se mira con las manos y se escribe con la boca', 'una sola línea');
  assert.deepEqual(Object.keys(first.body.data).sort(), ['createdAt', 'id', 'text']);
  assert.equal((await send(b, 'y el agua oxida el hierro')).status, 201);

  const list = (await request(app).get('/api/verses')).body.data;
  assert.deepEqual(
    list.map((v) => v.text),
    ['Que se mira con las manos y se escribe con la boca', 'y el agua oxida el hierro'],
  );
});

test('largo: de 3 a 240 caracteres', async () => {
  const agent = request.agent(app);
  const short = await send(agent, ' ab ');
  assert.equal(short.status, 400);
  assert.equal(short.body.error.details[0].field, 'text');
  assert.match(short.body.error.details[0].message, /al menos 3/);
  assert.equal((await send(agent, 'x'.repeat(241))).status, 400);
  assert.equal((await send(agent, 'a'.repeat(240))).status, 201);
});

test('sin enlaces, correos ni cuentas', async () => {
  const agent = request.agent(app);
  for (const text of [
    'mirá https://ejemplo.com',
    'entrá a www.algo.uy',
    'seguime en instagram.com/alguien',
    'escribime a nombre@correo.com',
    'seguime @poeta_del_margen',
    'buscame en mi sitio punto com',
  ]) {
    const res = await send(agent, text);
    assert.equal(res.status, 400, text);
    assert.match(res.body.error.details[0].message, /enlaces, correos ni cuentas/);
  }
  assert.equal((await send(agent, 'Hasta inundar los palacios. Y mojar los zapatos.')).status, 201, 'los puntos no son enlaces');
});

test('filtro de insultos: con tildes, mayúsculas, letras repetidas, números o letras separadas', async () => {
  const agent = request.agent(app);
  for (const text of ['sos un IDIOTA', 'qué mogólico', 'p.u.t.a la cadena', 'PUUUUTO el que lee', 'm1erd4 de mundo', 'retrasados todos']) {
    const res = await send(agent, text);
    assert.equal(res.status, 400, text);
    assert.match(res.body.error.details[0].message, /palabras que no publicamos/);
  }
  // Palabras que contienen otras no se marcan.
  assert.equal((await send(agent, 'la computadora disputa el idioma de las manos')).status, 201);
});

test('un verso cada 20 segundos por conexión; otra conexión de la misma red puede escribir', async () => {
  const a = request.agent(app);
  const b = request.agent(app);
  assert.equal((await send(a, 'primer verso')).status, 201);
  const again = await send(a, 'segundo verso');
  assert.equal(again.status, 429);
  assert.match(again.body.error.message, /Esperá 20 segundos/);
  assert.equal((await send(b, 'verso de otra persona en la sala')).status, 201);
  // Un verso rechazado no consume el turno.
  const c = request.agent(app);
  assert.equal((await send(c, 'no')).status, 400);
  assert.equal((await send(c, 'ahora sí')).status, 201);
});

test('campo trampa: el bot recibe un 201 pero el verso no se guarda', async () => {
  const res = await send(request.agent(app), 'verso de un bot', { website: 'http://spam.example' });
  assert.equal(res.status, 201);
  assert.deepEqual((await request(app).get('/api/verses')).body.data, []);
});

test('moderación: solo con sesión; un verso oculto desaparece de la lista pública y puede volver', async () => {
  const created = (await send(request.agent(app), 'verso a moderar')).body.data;
  assert.equal((await request(app).get('/api/admin/verses')).status, 401);
  assert.equal((await request(app).patch(`/api/admin/verses/${created.id}`).send({ hidden: true })).status, 401);

  const editor = await loginAgent(app);
  const hide = await editor.patch(`/api/admin/verses/${created.id}`).send({ hidden: true });
  assert.equal(hide.status, 200);
  assert.equal(hide.body.data.hidden, true);
  assert.deepEqual((await request(app).get('/api/verses')).body.data, []);
  const all = (await editor.get('/api/admin/verses')).body.data;
  assert.equal(all.length, 1);
  assert.equal(all[0].hidden, true);

  await editor.patch(`/api/admin/verses/${created.id}`).send({ hidden: false });
  assert.equal((await request(app).get('/api/verses')).body.data.length, 1);
  assert.equal((await editor.patch('/api/admin/verses/aaaaaaaaaaaaaaaaaaaaaaaa').send({ hidden: true })).status, 404);
});

test('vaciar el poema: oculta todos los versos (sin borrarlos) y el poema público queda en cero', async () => {
  await send(request.agent(app), 'primer verso del poema');
  await send(request.agent(app), 'segundo verso del poema');
  assert.equal((await request(app).post('/api/admin/verses/vaciar')).status, 401);

  const editor = await loginAgent(app);
  const res = await editor.post('/api/admin/verses/vaciar');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.hidden, 2);
  assert.deepEqual((await request(app).get('/api/verses')).body.data, []);
  const all = (await editor.get('/api/admin/verses')).body.data;
  assert.equal(all.length, 2, 'siguen guardados');
  assert.ok(all.every((v) => v.hidden));
  // Después se sigue escribiendo desde cero.
  assert.equal((await send(request.agent(app), 'un poema nuevo')).status, 201);
  assert.deepEqual((await request(app).get('/api/verses')).body.data.map((v) => v.text), ['un poema nuevo']);
});
