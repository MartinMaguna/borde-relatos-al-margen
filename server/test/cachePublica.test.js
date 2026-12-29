import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { borrarCache, borrarCacheAlGuardar, segundosHastaCambio } from '../src/middleware/cachePublica.js';
import { createEditor, loginAgent, postData, startTestDb } from './helpers.js';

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

const CDN = 'vercel-cdn-cache-control';

test('las lecturas públicas se guardan en la red de Vercel, no en el navegador; los errores y el panel, nunca', async () => {
  const agent = await loginAgent(app);
  for (const ruta of ['/api/settings', '/api/posts/latest', '/api/posts?category=poesia', '/api/supporters']) {
    const res = await request(app).get(ruta);
    assert.equal(res.status, 200, ruta);
    assert.equal(res.headers['cache-control'], 'no-store', ruta);
    assert.equal(res.headers[CDN], 'max-age=60, stale-while-revalidate=86400', ruta);
    assert.equal(res.headers['vercel-cache-tag'], 'contenido', ruta);
    assert.equal(res.headers['set-cookie'], undefined, ruta);
  }
  for (const ruta of ['/api/posts/poesia/no-existe', '/api/posts?category=mala', '/api/auth/me', '/api/verses', '/api/health']) {
    assert.equal((await request(app).get(ruta)).headers[CDN], undefined, ruta);
  }
  assert.equal((await agent.get('/api/admin/posts')).headers[CDN], undefined);
});

test('una copia no pasa de la próxima apertura o cierre', async () => {
  const agent = await loginAgent(app);
  const creada = await agent.post('/api/admin/posts').send(postData({ category: 'convocatorias', status: 'published', deadline: '2999-01-01' }));
  assert.equal(creada.status, 201);
  await db.models.Post.updateOne({ _id: creada.body.data.id }, { deadline: new Date(Date.now() + 600_000) });
  const res = await request(app).get('/api/posts/latest');
  const [, fresca, vieja] = /^max-age=(\d+), stale-while-revalidate=(\d+)$/.exec(res.headers[CDN]);
  assert.equal(fresca, '60');
  assert.ok(Number(vieja) > 500 && Number(vieja) <= 540, vieja);

  const ahora = Date.parse('2026-12-28T00:00:00Z');
  assert.equal(segundosHastaCambio([{ slug: 'a', opensAt: '2026-12-28T00:00:30Z', deadline: '2026-12-27T00:00:00Z' }], ahora), 30);
  assert.equal(segundosHastaCambio({ poesia: [{ slug: 'b' }] }, ahora), Infinity);
});

test('al guardar en el panel se borra la caché antes de responder; al leer o si falla, no', async () => {
  const pasos = [];
  const prueba = express();
  prueba.use(borrarCacheAlGuardar(async () => pasos.push('borrada')));
  prueba.get('/', (_req, res) => res.json({}));
  prueba.put('/', (_req, res) => res.json({ ok: true }));
  prueba.post('/', (_req, res) => res.status(400).json({ ok: false }));
  await request(prueba).get('/');
  await request(prueba).post('/');
  assert.deepEqual(pasos, []);
  assert.deepEqual((await request(prueba).put('/')).body, { ok: true });
  assert.deepEqual(pasos, ['borrada']);
});

test('en Vercel, el borrado llega a la red con la etiqueta (con el paquete real); si no hay acceso, avisa', async () => {
  const contexto = Symbol.for('@vercel/request-context');
  const borradas = [];
  const avisos = [];
  const { warn } = console;
  console.warn = (...a) => avisos.push(a.join(' '));
  process.env.VERCEL = '1';
  try {
    globalThis[contexto] = { get: () => ({ purge: { dangerouslyDeleteByTag: async (etiqueta) => borradas.push(etiqueta) } }) };
    await borrarCache();
    assert.deepEqual(borradas, ['contenido']);
    assert.deepEqual(avisos, []);
    globalThis[contexto] = { get: () => ({}) };
    await borrarCache();
    assert.match(avisos[0], /no tiene acceso/);
  } finally {
    delete process.env.VERCEL;
    delete globalThis[contexto];
    console.warn = warn;
  }
});
