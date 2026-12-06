import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, fail, mockApi, ok, renderRoute } from './utils.jsx';
import { CICLO_S, VERSOS, enLectura, faseDelCiclo, proximaLectura, versoEn } from '../obra/poema.js';
import { aBraille, aUnicode } from '../obra/braille.js';
import { LectorColectivo, SIN_VERSOS } from '../obra/colectiva.js';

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
  // Hora local: 18:00:00 en punto (los ciclos arrancan en minutos múltiplos de 3).
  const a = (h, m, s) => new Date(2026, 11, 10, h, m, s).getTime();

  test('cada 5 minutos se lee el poema durante 76 s', () => {
    expect(faseDelCiclo(a(18, 0, 0))).toBeCloseTo(0);
    expect(enLectura(faseDelCiclo(a(18, 1, 15)))).toBe(true);
    expect(enLectura(faseDelCiclo(a(18, 1, 17)))).toBe(false);
    expect(faseDelCiclo(a(18, 5, 30))).toBeCloseTo(30);
    expect(CICLO_S).toBe(300);
    expect(proximaLectura(a(18, 1, 0)).getTime()).toBe(a(18, 5, 0));
  });

  test('versos sincronizados con la voz', () => {
    expect(versoEn(0.5).indice).toBe(-1);
    expect(versoEn(1.4)).toEqual({ indice: 0, progreso: 0 });
    expect(VERSOS[versoEn(31.5).indice].texto).toBe('Escribamos entonces, que es nuestro deber decir,');
    // Tiempos medidos sobre la grabación: el cuarto verso empieza a los 11 s.
    expect(VERSOS[versoEn(11.2).indice].texto).toBe('somos niños tristes que juegan a la rayuela.');
    expect(versoEn(74).indice).toBe(VERSOS.length - 1);
    expect(versoEn(100).indice).toBe(-1);
  });
});

test('poesía colectiva: un verso por vez, en orden, con voz si hay sonido; sin versos, la invitación', () => {
  const lector = new LectorColectivo();
  const sinVoz = lector.actualizar(0, [], null);
  expect(sinVoz.texto).toBe(SIN_VERSOS);

  const dichos = [];
  const decir = (t) => {
    dichos.push(t);
    return new Promise(() => {}); // la voz todavía no terminó
  };
  const lista = ['uno', 'dos', 'tres'];
  const l2 = new LectorColectivo();
  expect(l2.actualizar(0, lista, decir).texto).toBe('uno');
  expect(l2.actualizar(1000, lista, decir).progreso).toBeCloseTo(0.4);
  // Mientras la voz habla, el verso no cambia aunque pase su tiempo estimado.
  expect(l2.actualizar(4500, lista, decir).texto).toBe('uno');
  expect(l2.actualizar(10_000, lista, decir).texto).toBe('dos');
  expect(dichos).toEqual(['uno', 'dos']);
  // Sin sonido, avanza por tiempo; al llegar al final vuelve a empezar.
  const l3 = new LectorColectivo();
  expect([0, 4100, 8200, 12_300].map((t) => l3.actualizar(t, lista, null).texto)).toEqual(['uno', 'dos', 'tres', 'uno']);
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
    expect(document.documentElement.dataset.tema).toBe('claro');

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

  test('/sala: pantalla completa con muro de versos y QR; si el navegador bloquea el sonido, ofrece iniciarlo', async () => {
    sonido.creados = 0;
    sonido.permitido = false;
    mockApi({ '/verses': ok(VERSOS_API) });
    const { router } = await renderRoute('/sala');
    expect(screen.queryByRole('banner')).toBeNull();
    const muro = await screen.findByRole('complementary', { name: 'Escribamos entonces' });
    await waitFor(() => expect(within(muro).getAllByRole('listitem').map((li) => li.textContent)).toEqual(VERSOS_API.map((v) => v.text)));
    expect(await within(muro).findByRole('img', { name: 'Código QR hacia Escribamos entonces' })).toBeInTheDocument();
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
});

describe('Escribamos entonces', () => {
  test('solo los textos pedidos, contador, envío y el verso aparece en el poema', async () => {
    const nuevo = { id: 'n1', text: 'Escribo con el cuerpo entero', createdAt: '2026-12-10T21:05:00Z' };
    const calls = mockApi({ '/verses': ok(VERSOS_API), 'POST /verses': { status: 201, body: { ok: true, data: nuevo } } });
    await renderRoute('/escribamos-entonces');
    expect(screen.getByRole('heading', { level: 1, name: 'Escribamos entonces' })).toBeInTheDocument();
    expect(screen.getByText('Poesía colectiva')).toBeInTheDocument();
    const campo = screen.getByRole('textbox', { name: 'Esta poesía necesita de tus versos.' });
    expect(campo).toHaveAccessibleDescription('240 caracteres disponibles');
    expect(screen.getByRole('heading', { level: 2, name: 'El poema, hasta ahora' })).toBeInTheDocument();
    expect(await screen.findByText('Mis manos también dicen poesía')).toBeInTheDocument();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(await axeViolations()).toEqual([]);

    const user = userEvent.setup();
    await user.type(campo, 'Escribo con el cuerpo entero');
    expect(screen.getByText(/212 caracteres/)).toBeInTheDocument();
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
});
