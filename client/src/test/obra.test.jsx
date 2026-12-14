import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, fail, mockApi, ok, renderRoute } from './utils.jsx';
import { CICLO_S, INICIO_FORMA_S, VERSOS, enColectiva, enLectura, enLsu, faseDelCiclo, proximaLectura, versoEn, versoEnGrabacion } from '../obra/poema.js';
import { ReproductorVideos } from '../obra/videosColectivos.js';
import { aBraille, aUnicode } from '../obra/braille.js';
import { LectorColectivo, SIN_VERSOS } from '../obra/colectiva.js';
import { vozEnEspanol } from '../obra/sonido.js';

// Las capas generativas (hydra + p5: WebGL y canvas) y el audio se prueban en navegador real.
// `permitido`: si el navegador deja sonar el audio (con un gesto de la persona, sí; sin gesto, en la sala, no).
const sonido = vi.hoisted(() => ({ creados: 0, iniciados: 0, permitido: false }));
vi.mock('../obra/cargar.js', () => ({
  cargarMotor: async () => ({
    iniciarMotor: async () => ({ conHydra: false, pausar() {}, reanudar() {}, redibujar() {}, destruir() {} }),
  }),
  cargarSonido: async () => ({
    Sonido: class {
      constructor() {
        sonido.creados += 1;
      }
      iniciar = async () => {
        sonido.iniciados += 1;
        return sonido.permitido;
      };
      actualizar() {}
      decir() {
        return null;
      }
      detener() {}
      destruir() {}
      sonando = false;
    },
  }),
  cargarQr: async () => ({ default: { toString: async () => '<svg xmlns="http://www.w3.org/2000/svg"/>' } }),
}));

const VERSOS_API = [
  { id: 'a1', text: 'Mis manos también dicen poesía', createdAt: '2026-12-10T21:00:00Z' },
  { id: 'a2', text: 'La rayuela ahora es un río', createdAt: '2026-12-10T21:01:00Z' },
];

describe('reloj de la obra', () => {
  // Hora local (los ciclos arrancan en minutos múltiplos de 5).
  const a = (h, m, s) => new Date(2026, 11, 10, h, m, s).getTime();

  test('ciclo de 5 minutos en cuatro momentos: LSU, «La forma de las cadenas», videos y versos escritos', () => {
    const fase = (h, m, s) => faseDelCiclo(a(h, m, s));
    expect(fase(18, 0, 0)).toBeCloseTo(0);
    expect(CICLO_S).toBe(300);
    // 1. La intérprete: desde el inicio del ciclo, lo que dura su video.
    expect(enLsu(fase(18, 0, 0))).toBe(true);
    expect(enLsu(fase(18, 2, 6))).toBe(true);
    expect(enLsu(fase(18, 2, 7))).toBe(false);
    // 2. La voz: 76 s, desde 2:08 (un segundo de silencio después de la intérprete).
    expect(INICIO_FORMA_S).toBe(128);
    expect(enLectura(fase(18, 2, 7))).toBe(false);
    expect(enLectura(fase(18, 2, 8))).toBe(true);
    expect(enLectura(fase(18, 3, 23))).toBe(true);
    expect(enLectura(fase(18, 3, 24))).toBe(false);
    // 3 y 4. La poesía colectiva: desde 3:26 hasta el final del ciclo.
    expect(enColectiva(fase(18, 3, 25))).toBe(false);
    expect(enColectiva(fase(18, 3, 26))).toBe(true);
    expect(enColectiva(fase(18, 4, 59))).toBe(true);
    expect(enColectiva(fase(18, 5, 0))).toBe(false);
    expect(proximaLectura(a(18, 1, 0)).getTime()).toBe(a(18, 2, 8));
    expect(proximaLectura(a(18, 4, 0)).getTime()).toBe(a(18, 7, 8));
  });

  test('versos sincronizados con la voz', () => {
    const L = INICIO_FORMA_S;
    expect(versoEn(L + 0.5).indice).toBe(-1);
    expect(versoEn(L + 1.4).indice).toBe(0);
    expect(versoEn(L + 1.4).progreso).toBeCloseTo(0);
    expect(VERSOS[versoEn(L + 31.5).indice].texto).toBe('Escribamos entonces, que es nuestro deber decir,');
    // Tiempos medidos sobre la grabación: el cuarto verso empieza a los 11 s.
    expect(VERSOS[versoEn(L + 11.2).indice].texto).toBe('somos niños tristes que juegan a la rayuela.');
    expect(versoEn(L + 74).indice).toBe(VERSOS.length - 1);
    expect(versoEn(100).indice).toBe(-1);
    // En la grabación: el texto aparece 0,15 s antes que la voz y la cursiva se completa
    // cuando el verso termina de decirse (no cuando empieza el siguiente).
    expect(versoEnGrabacion(VERSOS[1].t - 0.1).indice).toBe(1);
    expect(versoEnGrabacion(VERSOS[1].t - 0.3).indice).toBe(0);
    expect(versoEnGrabacion(VERSOS[0].fin).progreso).toBe(1);
    expect(versoEnGrabacion((VERSOS[0].t + VERSOS[0].fin) / 2).progreso).toBeCloseTo(0.5);
    for (let i = 1; i < VERSOS.length; i++) expect(VERSOS[i].t).toBeGreaterThanOrEqual(VERSOS[i - 1].fin);
  });
});

test('poesía colectiva: se lee completa una vez por ciclo, con voz si hay sonido; si no entra, sigue en el próximo', () => {
  expect(new LectorColectivo().actualizar(0, [], null)).toMatchObject({ texto: SIN_VERSOS, terminado: true });

  const dichos = [];
  const decir = (t) => {
    dichos.push(t);
    return new Promise(() => {}); // la voz todavía no terminó
  };
  const lista = ['uno', 'dos', 'tres'];
  const lector = new LectorColectivo();
  // Una pausa corta después de «La forma de las cadenas».
  expect(lector.actualizar(0, lista, decir)).toMatchObject({ texto: '', terminado: false });
  expect(lector.actualizar(2500, lista, decir).texto).toBe('uno');
  expect(lector.actualizar(3500, lista, decir).progreso).toBeCloseTo(0.4);
  // Mientras la voz habla, el verso no cambia aunque pase su tiempo estimado.
  expect(lector.actualizar(7000, lista, decir).texto).toBe('uno');
  expect(lector.actualizar(12_000, lista, decir).texto).toBe('dos');
  expect(dichos).toEqual(['uno', 'dos']);

  // Sin sonido avanza por tiempo; después del último verso, queda escrito y en silencio.
  const l2 = new LectorColectivo();
  const textos = [0, 2500, 6600, 10_700, 14_800, 60_000].map((t) => l2.actualizar(t, lista, null));
  expect(textos.map((r) => r.texto)).toEqual(['', 'uno', 'dos', 'tres', '', '']);
  expect(textos.at(-1)).toMatchObject({ terminado: true, previos: ['uno', 'dos', 'tres'] });

  // Próximo ciclo: vuelve a empezar desde el primero.
  l2.pausar();
  expect([0, 2500].map((t) => l2.actualizar(t, lista, null).texto)).toEqual(['', 'uno']);
  // Si el ciclo se corta a mitad del poema, el siguiente sigue desde donde quedó.
  l2.pausar();
  expect([0, 2500].map((t) => l2.actualizar(t, lista, null).texto)).toEqual(['', 'dos']);
});

test('la lectura escrita se puede cortar para dar lugar a los videos; el próximo ciclo sigue desde ahí', () => {
  const lista = ['uno', 'dos', 'tres'];
  const lector = new LectorColectivo();
  lector.actualizar(0, lista, null);
  expect(lector.actualizar(2500, lista, null).texto).toBe('uno');
  lector.terminar();
  expect(lector.terminado).toBe(true);
  lector.pausar();
  expect([0, 2500].map((t) => lector.actualizar(t, lista, null).texto)).toEqual(['', 'uno']);
  // Cortada antes de empezar: no arranca en ese ciclo.
  const otro = new LectorColectivo();
  otro.terminar();
  expect(otro.terminado).toBe(true);
});

test('videos del público: uno detrás de otro, una vez por ciclo; si uno se traba, pasa al siguiente', () => {
  const video = new EventTarget();
  video.play = vi.fn(() => Promise.resolve());
  video.pause = vi.fn();
  const rep = new ReproductorVideos(video);
  const lista = [{ url: '/a' }, { url: '/b' }];
  expect(rep.actualizar(lista, 0)).toBe(true);
  expect(video.src).toBe('/a');
  video.dispatchEvent(new Event('ended'));
  expect(rep.actualizar(lista, 9000)).toBe(true);
  expect(video.src).toBe('/b');
  // Trabado más de 18 s (un video dura hasta 15): se termina la ronda.
  expect(rep.actualizar(lista, 20_000)).toBe(true);
  expect(rep.actualizar(lista, 28_000)).toBe(false);
  expect(rep.actualizar(lista, 28_500)).toBe(false);
  // Próximo ciclo: empieza de nuevo.
  rep.pausar();
  expect(rep.actualizar(lista, 30_000)).toBe(true);
  expect(video.src).toBe('/a');
  expect(rep.actualizar([], 30_500)).toBe(false);
  // Cortada a mitad de un video (al terminar el ciclo): el próximo ciclo lo vuelve a mostrar.
  rep.terminar();
  rep.pausar();
  rep.actualizar(lista, 40_000);
  expect(video.src).toBe('/a');
  rep.terminar();
  expect(rep.terminado).toBe(true);
  expect(rep.actualizar(lista, 41_000)).toBe(false);
  rep.pausar();
  rep.actualizar(lista, 50_000);
  expect(video.src).toBe('/a');
});

test('voz de la poesía colectiva: la más natural en español, y entre iguales la de Uruguay', () => {
  const voces = [
    { name: 'Microsoft Helena - Spanish (Spain)', lang: 'es-ES' },
    { name: 'Google español', lang: 'es-ES' },
    { name: 'Microsoft Elena Online (Natural) - Spanish (Argentina)', lang: 'es-AR' },
    { name: 'Microsoft Valentina Online (Natural) - Spanish (Uruguay)', lang: 'es-UY' },
    { name: 'Microsoft Aria Online (Natural) - English', lang: 'en-US' },
  ];
  expect(vozEnEspanol(voces).name).toMatch(/Valentina/);
  expect(vozEnEspanol(voces.slice(0, 2)).name).toBe('Google español');
  expect(vozEnEspanol([{ name: 'English', lang: 'en-US' }])).toBeNull();
});

test('braille español: letras, tildes, ñ, mayúsculas y números', () => {
  expect(aUnicode('cadena')).toBe('⠉⠁⠙⠑⠝⠁');
  expect(aUnicode('niño')).toBe('⠝⠊⠻⠕');
  expect(aUnicode('poesía')).toBe('⠏⠕⠑⠎⠌⠁');
  expect(aUnicode('El')).toBe('⠨⠑⠇');
  expect(aUnicode('10')).toBe('⠼⠁⠚');
  expect(aBraille('a b')).toEqual([[1], [], [1, 2]]);
});

describe('La obra', () => {
  test('/obra: con el encabezado del sitio, «Cuerpo, relato y poesía», solo el botón de sonido, sin enlaces ni «Leer el poema»', async () => {
    sonido.creados = 0;
    sonido.permitido = false; // el navegador espera un gesto
    mockApi({ '/verses': ok(VERSOS_API) });
    await renderRoute('/obra');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Cuerpo, relato y poesía' })).toBeInTheDocument();
    expect(screen.getByText('Presentación del Laboratorio:')).toBeInTheDocument();
    // No está en el menú.
    expect(within(screen.getByRole('navigation', { name: 'Principal' })).queryByRole('link', { name: /Cuerpo|obra/i, hidden: true })).toBeNull();

    const obra = document.querySelector('.obra');
    expect(within(obra).queryAllByRole('link')).toEqual([]);
    expect(within(obra).getAllByRole('button').map((b) => b.textContent)).toEqual(['Sonido']);
    expect(within(obra).queryByRole('slider')).toBeNull();
    expect(screen.queryByText('Leer el poema')).toBeNull();
    // Título de lo que se está leyendo, debajo de la imagen.
    expect(within(obra).getByText(/^(La forma de las cadenas|Poesía colectiva)$/)).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.dataset.tema).toBe('claro'));

    // Sonido encendido desde el inicio: el navegador lo bloquea hasta el primer gesto.
    const boton = within(obra).getByRole('button', { name: 'Sonido' });
    await waitFor(() => expect(sonido.creados).toBe(1));
    expect(boton).toHaveAttribute('aria-pressed', 'false');
    sonido.permitido = true;
    const user = userEvent.setup();
    await user.click(screen.getByRole('heading', { level: 1 }));
    await waitFor(() => expect(boton).toHaveAttribute('aria-pressed', 'true'));
    // El botón lo apaga, y otro toque en la página no lo vuelve a encender.
    await user.click(boton);
    expect(boton).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(boton).toHaveAttribute('aria-pressed', 'false');
    await user.click(boton);
    await waitFor(() => expect(boton).toHaveAttribute('aria-pressed', 'true'));
    expect(await axeViolations()).toEqual([]);
  });

  test('/sala: pantalla completa con sonido, la obra sola (sin muro ni interruptor); si el navegador bloquea el sonido, ofrece iniciarlo', async () => {
    sonido.creados = 0;
    sonido.permitido = false;
    mockApi({ '/verses': ok(VERSOS_API) });
    const { router } = await renderRoute('/sala');
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    const iniciar = await screen.findByRole('button', { name: 'Iniciar la obra con sonido' });
    sonido.permitido = true;
    await userEvent.setup().click(iniciar);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sonido' })).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByRole('button', { name: 'Iniciar la obra con sonido' })).toBeNull();
    expect(sonido.creados).toBe(1);
    expect(await axeViolations()).toEqual([]);

    // La dirección anterior de la sala lleva a /sala.
    await router.navigate('/obra?sala=1');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sala'));
  });

  test('/monitor: la obra y el muro «Escribamos entonces» con QR, sin sonido', async () => {
    sonido.creados = 0;
    mockApi({ '/verses': ok(VERSOS_API) });
    await renderRoute('/monitor');
    expect(screen.queryByRole('banner')).toBeNull();
    const muro = await screen.findByRole('complementary', { name: 'Escribamos entonces' });
    await waitFor(() => expect(within(muro).getAllByRole('listitem').map((li) => li.textContent)).toEqual(VERSOS_API.map((v) => v.text)));
    expect(within(muro).getByText('Poesía colectiva')).toBeInTheDocument();
    expect(await within(muro).findByRole('img', { name: 'Código QR hacia Escribamos entonces' })).toBeInTheDocument();
    // Sin sonido: ni botón, ni aviso para iniciarlo, y no se crea el reproductor.
    expect(screen.queryByRole('button', { name: 'Sonido' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Iniciar la obra con sonido' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(sonido.creados).toBe(0);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Escribamos entonces', () => {
  test('solo los textos pedidos, contador, envío y el verso aparece en el poema', async () => {
    const nuevo = { id: 'n1', text: 'Escribo con el cuerpo entero', createdAt: '2026-12-10T21:05:00Z' };
    const calls = mockApi({ '/verses': ok(VERSOS_API), 'POST /verses': { status: 201, body: { ok: true, data: nuevo } } });
    await renderRoute('/escribamos-entonces');
    expect(screen.getByRole('heading', { level: 1, name: 'Escribamos entonces' })).toBeInTheDocument();
    expect(screen.getByText('Poesía colectiva')).toBeInTheDocument();
    const campo = screen.getByRole('textbox', { name: 'Esta poesía necesita de tus versos.' });
    expect(campo).toHaveAccessibleDescription('140 caracteres disponibles');
    expect(screen.getByRole('heading', { level: 2, name: 'El poema, hasta ahora' })).toBeInTheDocument();
    expect(await screen.findByText('Mis manos también dicen poesía')).toBeInTheDocument();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(await axeViolations()).toEqual([]);

    const user = userEvent.setup();
    await user.type(campo, 'Escribo con el cuerpo entero');
    expect(screen.getByText(/112 caracteres/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar verso' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('Tu verso ya es parte del poema.'));
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ text: 'Escribo con el cuerpo entero', website: '' });
    expect(campo).toHaveValue('');
    expect(campo).toHaveFocus();
    const lista = screen.getByRole('list');
    expect(within(lista).getAllByRole('listitem').at(-1)).toHaveTextContent('Escribo con el cuerpo entero');
  });

  test('errores: muy corto, con enlace, y el límite de 20 segundos del servidor', async () => {
    mockApi({
      '/verses': ok([]),
      'POST /verses': fail(429, 'Ya enviaste un verso. Esperá 20 segundos para enviar otro.', { code: 'RATE_LIMITED' }),
    });
    await renderRoute('/escribamos-entonces');
    expect(await screen.findByText('El primer verso puede ser el tuyo.')).toBeInTheDocument();
    const campo = screen.getByRole('textbox', { name: 'Esta poesía necesita de tus versos.' });
    const user = userEvent.setup();

    await user.type(campo, 'ab');
    await user.click(screen.getByRole('button', { name: 'Enviar verso' }));
    expect(campo).toHaveFocus();
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription(/Error: El verso tiene que tener al menos 3 caracteres/);

    await user.clear(campo);
    await user.type(campo, 'seguime en @poeta');
    await user.click(screen.getByRole('button', { name: 'Enviar verso' }));
    expect(campo).toHaveAccessibleDescription(/no pueden llevar enlaces, correos ni cuentas/);

    await user.clear(campo);
    await user.type(campo, 'un verso válido{Enter}');
    expect(await screen.findByText(/Esperá 20 segundos/)).toBeInTheDocument();
    expect(campo).toHaveValue('un verso válido');
  });
});

describe('Panel · Versos', () => {
  test('ocultar y volver a mostrar un verso', async () => {
    const verso = { id: 'v1', text: 'Un verso para moderar', hidden: false, createdAt: '2026-12-10T21:00:00Z' };
    const calls = mockApi({
      '/auth/me': ok({ user: { id: 'u1', name: 'Editora', email: 'e@x.uy', role: 'editor' } }),
      '/admin/verses': ok([verso]),
      'PATCH /admin/verses/v1': (body) => ok({ ...verso, hidden: body.hidden }),
    });
    await renderRoute('/panel/versos');
    expect(screen.getByRole('navigation', { name: 'Panel' })).toHaveTextContent('Versos');
    expect(screen.getByText('1 verso, 0 ocultos. Los más nuevos, primero.')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Ocultar el verso «Un verso para moderar»' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('Se ocultó el verso.'));
    expect(calls.find((c) => c.method === 'PATCH').body).toEqual({ hidden: true });
    expect(screen.getByText('Oculto')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mostrar el verso «Un verso para moderar»' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('El verso volvió a mostrarse.'));
  });

  test('vaciar el poema: confirma, oculta todos los versos y lo anuncia', async () => {
    const versos = [
      { id: 'v1', text: 'uno', hidden: false, createdAt: '2026-12-10T21:00:00Z' },
      { id: 'v2', text: 'dos', hidden: false, createdAt: '2026-12-10T21:01:00Z' },
    ];
    const calls = mockApi({
      '/auth/me': ok({ user: { id: 'u1', name: 'Editora', email: 'e@x.uy', role: 'editor' } }),
      '/admin/verses': ok(versos),
      'POST /admin/verses/vaciar': ok({ hidden: 2 }),
    });
    await renderRoute('/panel/versos');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Vaciar el poema' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Vaciar el poema?' });
    expect(dialogo).toHaveTextContent('Se ocultan los 2 versos visibles');
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, vaciar el poema' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('El poema quedó en cero: se ocultaron 2 versos.'));
    expect(calls.some((c) => c.method === 'POST' && c.path === '/admin/verses/vaciar')).toBe(true);
    expect(screen.getByText('2 versos, 2 ocultos. Los más nuevos, primero.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vaciar el poema' })).toBeNull();
  });
});
