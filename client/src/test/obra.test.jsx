import { describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, fail, mockApi, ok, renderRoute } from './utils.jsx';
import { CICLO_S, VERSOS, enLectura, faseDelCiclo, proximaLectura, versoEn } from '../obra/poema.js';
import { aBraille, aUnicode } from '../obra/braille.js';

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
      setVolumen() {}
      detener() {}
      destruir() {}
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

  test('cada 3 minutos se lee el poema durante 76 s', () => {
    expect(faseDelCiclo(a(18, 0, 0))).toBeCloseTo(0);
    expect(enLectura(faseDelCiclo(a(18, 1, 15)))).toBe(true);
    expect(enLectura(faseDelCiclo(a(18, 1, 17)))).toBe(false);
    expect(faseDelCiclo(a(18, 3, 30))).toBeCloseTo(30);
    expect(CICLO_S).toBe(180);
    expect(proximaLectura(a(18, 1, 0)).getTime()).toBe(a(18, 3, 0));
  });

  test('versos sincronizados con la voz', () => {
    expect(versoEn(0.5).indice).toBe(-1);
    expect(versoEn(1.4)).toEqual({ indice: 0, progreso: 0 });
    expect(VERSOS[versoEn(31.5).indice].texto).toBe('Escribamos entonces, que es nuestro deber decir,');
    expect(versoEn(74).indice).toBe(VERSOS.length - 1);
    expect(versoEn(100).indice).toBe(-1);
  });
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
  test('página suelta: sin cabecera ni pie del sitio, sonido apagado hasta que la persona lo enciende, poema en texto y un único enlace', async () => {
    sonido.creados = 0;
    sonido.permitido = true;
    mockApi({ '/verses': ok(VERSOS_API) });
    await renderRoute('/obra');
    expect(screen.getByRole('heading', { level: 1, name: 'Relatos al margen' })).toBeInTheDocument();
    expect(screen.getByText('Presentación del Laboratorio:')).toBeInTheDocument();
    expect(screen.getByText('Cuerpo, relato y poesía')).toBeInTheDocument();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    // Sonido: apagado, y sin descargar audio, hasta que la persona lo enciende.
    const botonSonido = screen.getByRole('button', { name: 'Sonido' });
    expect(botonSonido).toHaveAttribute('aria-pressed', 'false');
    expect(sonido.creados).toBe(0);
    const user = userEvent.setup();
    await user.click(botonSonido);
    await waitFor(() => expect(botonSonido).toHaveAttribute('aria-pressed', 'true'));
    expect(sonido.creados).toBe(1);
    await user.click(botonSonido);
    expect(botonSonido).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('slider', { name: 'Volumen' })).toBeInTheDocument();

    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Escribamos entonces']);
    expect(links[0]).toHaveAttribute('href', '/escribamos-entonces');

    // Movimiento: se puede pausar (WCAG 2.2.2).
    const pausa = screen.getByRole('button', { name: 'Pausar movimiento' });
    expect(pausa).toHaveAttribute('aria-pressed', 'false');
    await user.click(pausa);
    expect(pausa).toHaveAttribute('aria-pressed', 'true');

    expect(screen.getByText('Leer el poema')).toBeInTheDocument();
    expect(screen.getByText(/somos niños tristes que juegan a la rayuela/)).toBeInTheDocument();
    expect(screen.getByText(/Lectura del poema en curso|Próxima lectura a las \d\d:\d\d/)).toBeInTheDocument();
    expect(document.documentElement.dataset.tema).toBe('claro');
    expect(await axeViolations()).toEqual([]);
  });

  test('modo sala: muro de versos, QR y controles de sonido; si el navegador bloquea el sonido, ofrece iniciarlo', async () => {
    sonido.creados = 0;
    sonido.permitido = false; // sin gesto (y sin la opción de quiosco), el navegador bloquea
    mockApi({ '/verses': ok(VERSOS_API) });
    await renderRoute('/obra?sala=1');
    const muro = await screen.findByRole('complementary', { name: 'Escribamos entonces' });
    await waitFor(() => expect(within(muro).getAllByRole('listitem').map((li) => li.textContent)).toEqual(VERSOS_API.map((v) => v.text)));
    expect(within(muro).getByText('Poesía colectiva')).toBeInTheDocument();
    expect(await within(muro).findByRole('img', { name: 'Código QR hacia Escribamos entonces' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sonido' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('slider', { name: 'Volumen' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Iniciar la obra con sonido' })).toBeInTheDocument();
    expect(sonido.creados).toBe(1);
    // Con el gesto de la persona, arranca.
    sonido.permitido = true;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Iniciar la obra con sonido' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sonido' })).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByRole('button', { name: 'Iniciar la obra con sonido' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Escribamos entonces' })).toBeNull();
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
