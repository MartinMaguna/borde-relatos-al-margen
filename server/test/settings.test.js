import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createEditor, loginAgent, postData, startTestDb } from './helpers.js';

let db;
let app;
let agent;
before(async () => {
  db = await startTestDb();
});
after(() => db.stop());
beforeEach(async () => {
  await db.reset();
  await createEditor(db.models.User);
  app = db.createApp();
  agent = await loginAgent(app);
});

test('textos del sitio: mensajes de secciones vacías, redes y orden se editan desde el panel', async () => {
  const initial = (await request(app).get('/api/settings')).body.data;
  assert.equal(initial.empty.poesia, 'Las primeras publicaciones están a punto de escribirse.');
  assert.equal(initial.empty.cuentos, 'Las primeras publicaciones están a punto de escribirse.');
  assert.equal(initial.empty.convocatorias, 'En este momento no hay convocatorias abiertas.');
  assert.deepEqual(initial.social, { instagram: '', youtube: '' });
  assert.deepEqual(initial.sectionOrder, ['poesia', 'cuentos', 'talleres', 'convocatorias']);

  assert.equal((await request(app).put('/api/admin/settings').send({})).status, 401);
  const saved = await agent.put('/api/admin/settings').send({
    poesiaEmpty: 'Pronto, poemas.',
    convocatoriasEmpty: '',
    instagramUrl: 'https://www.instagram.com/relatosalmargen',
    youtubeUrl: '',
    sectionOrder: ['talleres', 'cuentos', 'poesia', 'convocatorias'],
  });
  assert.equal(saved.status, 200);
  const pub = (await request(app).get('/api/settings')).body.data;
  assert.equal(pub.empty.poesia, 'Pronto, poemas.');
  assert.equal(pub.empty.convocatorias, 'En este momento no hay convocatorias abiertas.', 'vacío = texto por defecto');
  assert.deepEqual(pub.social, { instagram: 'https://www.instagram.com/relatosalmargen', youtube: '' });
  assert.deepEqual(pub.sectionOrder, ['talleres', 'cuentos', 'poesia', 'convocatorias']);

  const admin = (await agent.get('/api/admin/settings')).body.data;
  assert.equal(admin.poesiaEmpty, 'Pronto, poemas.');
  assert.equal(admin.defaults.empty.poesia, 'Las primeras publicaciones están a punto de escribirse.');
});

test('valida las redes y el orden de las secciones', async () => {
  const res = await agent.put('/api/admin/settings').send({
    instagramUrl: 'https://otro-sitio.com/x',
    youtubeUrl: 'no-es-un-enlace',
    sectionOrder: ['poesia', 'poesia', 'talleres', 'convocatorias'],
  });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body.error.details.map((d) => d.field).sort(), ['instagramUrl', 'sectionOrder', 'youtubeUrl']);
});

test('los talleres tienen un bloque de información destacada (en el detalle, no en los listados); otras categorías no', async () => {
  const create = async (data) => (await agent.post('/api/admin/posts').send(postData(data))).body.data;
  const workshop = await create({ title: 'Taller', category: 'talleres', highlight: 'Se desarrolla **entre marzo y junio**.' });
  const pub = (await request(app).get(`/api/posts/talleres/${workshop.slug}`)).body.data;
  assert.equal(pub.highlightHtml, '<p>Se desarrolla <strong>entre marzo y junio</strong>.</p>');
  assert.equal(pub.highlight, undefined, 'el público recibe solo el HTML');
  const list = (await request(app).get('/api/posts?category=talleres')).body.data;
  assert.equal(list[0].highlightHtml, undefined);

  const story = await create({ title: 'Cuento', category: 'cuentos', highlight: 'No va' });
  assert.equal(story.highlight, '');
  assert.equal(story.highlightHtml, '');
});

test('secciones habilitadas: se deshabilitan desde el panel; al menos una queda habilitada', async () => {
  assert.deepEqual((await request(app).get('/api/settings')).body.data.hiddenSections, []);
  const saved = await agent.put('/api/admin/settings').send({ hiddenSections: ['convocatorias'] });
  assert.equal(saved.status, 200);
  assert.deepEqual((await request(app).get('/api/settings')).body.data.hiddenSections, ['convocatorias']);
  assert.deepEqual((await agent.get('/api/admin/settings')).body.data.hiddenSections, ['convocatorias']);

  const all = await agent.put('/api/admin/settings').send({ hiddenSections: ['poesia', 'cuentos', 'talleres', 'convocatorias'] });
  assert.equal(all.status, 400);
  assert.match(all.body.error.details[0].message, /al menos una sección en el menú/);
  assert.equal((await agent.put('/api/admin/settings').send({ hiddenSections: ['otra'] })).status, 400);
});

test('menú y portada por separado: una sección puede quedar en el menú pero no en la portada', async () => {
  assert.deepEqual((await request(app).get('/api/settings')).body.data.homeHiddenSections, []);
  const saved = await agent.put('/api/admin/settings').send({ homeHiddenSections: ['poesia', 'cuentos'], hiddenSections: ['convocatorias'] });
  assert.equal(saved.status, 200);
  const pub = (await request(app).get('/api/settings')).body.data;
  assert.deepEqual(pub.homeHiddenSections, ['poesia', 'cuentos']);
  assert.deepEqual(pub.hiddenSections, ['convocatorias']);
  assert.deepEqual((await agent.get('/api/admin/settings')).body.data.homeHiddenSections, ['poesia', 'cuentos']);
  // Todas fuera de la portada es válido (queda la presentación).
  assert.equal((await agent.put('/api/admin/settings').send({ homeHiddenSections: ['poesia', 'cuentos', 'talleres', 'convocatorias'] })).status, 200);
  assert.equal((await agent.put('/api/admin/settings').send({ homeHiddenSections: ['poesia', 'poesia'] })).status, 400);
});
