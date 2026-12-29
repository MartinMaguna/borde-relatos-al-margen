import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { postData, startTestDb } from './helpers.js';

let db, app, voz, LecturaAudio, segmentosDe;
before(async () => {
  db = await startTestDb();
  voz = await import('../src/utils/voz.js');
  ({ segmentosDe } = await import('../src/utils/lectura.js'));
  ({ LecturaAudio } = await import('../src/models/LecturaAudio.js'));
});
after(() => db.stop());
beforeEach(async () => {
  await db.reset();
  voz.reiniciarVoz();
  app = db.createApp();
});

const crear = (extra = {}) =>
  db.models.Post.create({
    ...postData({ category: 'talleres', title: 'Cuerpo, relato y poesía', slug: 'lab', body: '### Sobre la propuesta\n\nTe **invitamos** a «crear» & escribir.\n\n- Uno\n- Dos' }),
    acceptsApplications: true,
    opensAt: new Date('2020-12-03T03:00:00Z'),
    deadline: new Date('2999-03-01T02:59:59Z'),
    ...extra,
  });
const RUTA = '/api/posts/talleres/lab/lectura';
const WAV = Buffer.from('RIFF0000WAVEfmt 0123456789');

test('lee la página en orden: título, fechas, cuerpo y formulario, sin HTML', async () => {
  await crear({ highlight: 'Es **gratis**.' });
  const res = await request(app).get(RUTA);
  assert.equal(res.status, 200);
  const { segmentos } = res.body.data;
  const todo = segmentos.map((s) => s.texto).join(' ');
  const orden = ['Cuerpo, relato y poesía. Por Autora Test.', 'Información destacada. Es gratis.', 'Inscripción abierta.', 'Sobre la propuesta. Te invitamos a «crear» & escribir. Uno. Dos.', 'Postulate.', 'Nombre y apellido.', 'enviar'];
  let desde = -1;
  for (const t of orden) {
    const i = todo.indexOf(t, desde + 1);
    assert.ok(i > desde, `falta o está desordenado: ${t}\n${todo}`);
    desde = i;
  }
  assert.match(todo, /Cierre: 28 de febrero de 2999\./);
  assert.doesNotMatch(todo, /<|&amp;|Artigas/);
  assert.ok(segmentos.every((s) => s.texto.length <= 600 && s.audio === null));
});

test('solo publicaciones publicadas de Laboratorio y Convocatorias', async () => {
  await crear({ status: 'draft' });
  assert.equal((await request(app).get(RUTA)).status, 404);
  assert.equal((await request(app).get('/api/posts/poesia/lab/lectura')).status, 404);
});

test('los párrafos largos se parten sin perder texto', () => {
  const largo = Array.from({ length: 80 }, (_, i) => `Oración número ${i}.`).join(' ');
  const segs = segmentosDe({ title: 'T', author: 'A', category: 'talleres', bodyHtml: `<p>${largo}</p>` });
  assert.ok(segs.length > 2 && segs.every((s) => s.texto.length <= 600));
  assert.ok(segs.map((s) => s.texto).join(' ').includes(largo));
});

test('genera cada audio una sola vez, borra los de textos viejos y se sirven por rangos', async () => {
  const post = await crear();
  const segmentos = segmentosDe(post);
  const dichos = [];
  const decir = async (texto) => { dichos.push(texto); return WAV; };
  await LecturaAudio.create({ _id: 'f'.repeat(24), post: post._id, data: WAV, size: WAV.length });
  // Dos visitas a la vez.
  await Promise.all([voz.generarFaltantes(post._id, segmentos, 'token', decir), voz.generarFaltantes(post._id, segmentos, 'token', decir)]);
  assert.deepEqual([...dichos].sort(), segmentos.map((s) => s.texto).sort());
  assert.equal(await LecturaAudio.countDocuments({ _id: 'f'.repeat(24) }), 0);

  const { segmentos: conAudio } = (await request(app).get(RUTA)).body.data;
  assert.ok(conAudio.every((s) => s.audio === `/api/lecturas/${s.id}`));
  const audio = await request(app).get(conAudio[0].audio);
  assert.equal(audio.status, 200);
  assert.equal(audio.headers['content-type'], 'audio/wav');
  const parte = await request(app).get(conAudio[0].audio).set('Range', 'bytes=4-7');
  assert.equal(parte.status, 206);
  assert.equal(parte.headers['content-range'], `bytes 4-7/${WAV.length}`);
  assert.equal((await request(app).get(`/api/lecturas/${'a'.repeat(24)}`)).status, 404);
});

test('si la voz falla no insiste por un rato y no deja audios a medias; sin token no intenta', async () => {
  const post = await crear();
  const segmentos = segmentosDe(post);
  let intentos = 0;
  const falla = async () => { intentos++; throw new Error('403 customer_verification_required'); };
  const { warn } = console;
  console.warn = () => {};
  try {
    await voz.generarFaltantes(post._id, segmentos, undefined, falla);
    assert.equal(intentos, 0);
    await voz.generarFaltantes(post._id, segmentos, 'token', falla);
    assert.ok(intentos >= 1 && intentos <= 3);
    const antes = intentos;
    await voz.generarFaltantes(post._id, segmentos, 'token', falla);
    assert.equal(intentos, antes);
  } finally {
    console.warn = warn;
  }
  assert.equal(await LecturaAudio.countDocuments(), 0);
  assert.ok((await request(app).get(RUTA)).body.data.segmentos.every((s) => s.audio === null));
});
