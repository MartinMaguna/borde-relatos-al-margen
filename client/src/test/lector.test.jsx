import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, mockApi, ok, renderRoute } from './utils.jsx';
import { poem } from './fixtures.js';
import { frasesDe } from '../lib/lector.js';

const taller = { ...poem, id: 't1', category: 'talleres', slug: 'taller', title: 'Cuerpo, relato y poesía' };
const RUTA = '/posts/talleres/taller/lectura';
const segmentos = (audio) => [
  { id: 'a', texto: 'Cuerpo, relato y poesía. Por el equipo.', audio: audio && '/api/lecturas/a' },
  { id: 'b', texto: 'Sobre la propuesta.', audio: audio && '/api/lecturas/b' },
];

let dichos;
const terminarFrase = () =>
  act(() => {
    dichos.at(-1).onstart();
    dichos.at(-1).onend();
  });
beforeEach(() => {
  dichos = [];
  window.SpeechSynthesisUtterance = class {
    constructor(texto) {
      this.text = texto;
    }
  };
  window.speechSynthesis = {
    getVoices: () => [{ name: 'Google español', lang: 'es-ES' }, { name: 'Microsoft Valentina Online (Natural)', lang: 'es-UY' }],
    speak: vi.fn((d) => dichos.push(d)),
    cancel: vi.fn(),
  };
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
});

describe('Escuchar esta página', () => {
  test('con la voz del dispositivo: lee frase por frase, se pausa, sigue donde quedó y termina', async () => {
    mockApi({ '/posts/talleres/taller': ok(taller), [RUTA]: ok({ segmentos: segmentos(false) }) });
    await renderRoute('/talleres/taller');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Escuchar esta página' }));
    expect(dichos.at(-1).text).toBe('Cuerpo, relato y poesía.');
    expect(dichos.at(-1).voice.lang).toBe('es-UY');
    expect(screen.getByText('Parte 1 de 2')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    terminarFrase();
    expect(dichos.at(-1).text).toBe('Por el equipo.');
    await user.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
    const antes = dichos.length;
    terminarFrase(); // el aviso de una frase cancelada no hace avanzar
    expect(dichos).toHaveLength(antes);

    await user.click(screen.getByRole('button', { name: 'Seguir escuchando' }));
    expect(dichos.at(-1).text).toBe('Por el equipo.');
    await user.click(screen.getByRole('button', { name: 'Siguiente parte' }));
    expect(dichos.at(-1).text).toBe('Sobre la propuesta.');
    terminarFrase();
    expect(screen.getByRole('button', { name: 'Escuchar esta página' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('Terminó la lectura'));
  });

  test('con audio neuronal lo reproduce; si falla, sigue con la voz del dispositivo', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    mockApi({ '/posts/talleres/taller': ok(taller), [RUTA]: ok({ segmentos: segmentos(true) }) });
    await renderRoute('/talleres/taller');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Escuchar esta página' }));
    const audio = play.mock.contexts.at(-1);
    expect(audio.src).toContain('/api/lecturas/a');
    expect(dichos).toHaveLength(0);
    act(() => audio.onended());
    expect(audio.src).toContain('/api/lecturas/b');
    expect(screen.getByText('Parte 2 de 2')).toBeInTheDocument();
    act(() => audio.onerror());
    expect(dichos.at(-1).text).toBe('Sobre la propuesta.');
  });

  test('si el dispositivo no dice nada, lo avisa en lugar de darlo por leído', async () => {
    mockApi({ '/posts/talleres/taller': ok(taller), [RUTA]: ok({ segmentos: segmentos(false) }) });
    await renderRoute('/talleres/taller');
    window.speechSynthesis.speak.mockImplementation((d) => d.onend());
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Escuchar esta página' }));
    expect(screen.getByText('No se pudo reproducir la voz en este dispositivo.')).toBeInTheDocument();
  });

  test('sin voz posible, o si la publicación ya tiene su audio, el botón no aparece', async () => {
    delete window.speechSynthesis;
    const calls = mockApi({ '/posts/talleres/taller': ok(taller), [RUTA]: ok({ segmentos: segmentos(false) }) });
    const { unmount } = await renderRoute('/talleres/taller');
    await waitFor(() => expect(calls.some((c) => c.path === RUTA)).toBe(true));
    expect(screen.queryByRole('button', { name: 'Escuchar esta página' })).toBeNull();
    unmount();

    const conAudio = mockApi({ '/posts/talleres/taller': ok({ ...taller, audio: { url: 'https://ejemplo.com/a.mp3' } }) });
    await renderRoute('/talleres/taller');
    expect(conAudio.some((c) => c.path === RUTA)).toBe(false);
  });

  test('las frases largas se cortan sin perder palabras', () => {
    const texto = `${'palabra '.repeat(60)}fin. Otra frase.`;
    const frases = frasesDe(texto);
    expect(Math.max(...frases.map((f) => f.length))).toBeLessThanOrEqual(200);
    expect(frases.join(' ')).toBe(texto);
  });
});
