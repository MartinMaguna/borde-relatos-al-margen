import { afterEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, mockApi, ok, renderRoute } from './utils.jsx';

/** Cámara y grabador simulados: jsdom no tiene getUserMedia ni MediaRecorder. */
function simularCamara({ permiso = true } = {}) {
  const pista = { stop: vi.fn() };
  const flujo = { getTracks: () => [pista] };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => {
        if (!permiso) throw Object.assign(new Error('denegado'), { name: 'NotAllowedError' });
        return flujo;
      }),
    },
  });
  class GrabadorFalso {
    static isTypeSupported = (t) => t === 'video/webm';
    constructor(_flujo, opciones) {
      this.opciones = opciones;
      this.mimeType = opciones.mimeType;
      this.state = 'inactive';
      GrabadorFalso.ultimo = this;
    }
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable({ data: new Blob([new Uint8Array(2000)], { type: 'video/webm' }) });
      this.onstop();
    }
  }
  window.MediaRecorder = GrabadorFalso;
  URL.createObjectURL = vi.fn(() => 'blob:video');
  URL.revokeObjectURL = vi.fn();
  return { pista, GrabadorFalso };
}

afterEach(() => {
  delete navigator.mediaDevices;
  delete window.MediaRecorder;
});

describe('Escribamos entonces · verso en lengua de señas', () => {
  test('grabar (calidad baja, sin audio), revisar y enviar; la cámara se apaga al terminar', async () => {
    const { pista, GrabadorFalso } = simularCamara();
    const calls = mockApi({ '/verses': ok([]), 'POST /videos': { status: 201, body: { ok: true, data: { id: 'v1', status: 'pendiente' } } } });
    await renderRoute('/escribamos-entonces');
    const seccion = screen.getByRole('region', { name: 'Tu verso en lengua de señas' });
    expect(seccion).toHaveTextContent('hasta 10 segundos');
    expect(seccion).toHaveTextContent('el equipo lo revisa');

    const user = userEvent.setup();
    await user.click(within(seccion).getByRole('button', { name: 'Abrir la cámara' }));
    const pedido = navigator.mediaDevices.getUserMedia.mock.calls[0][0];
    expect(pedido.audio).toBe(false);
    expect(pedido.video.width.ideal).toBe(480);

    const grabar = await within(seccion).findByRole('button', { name: 'Empezar a grabar' });
    expect(grabar).toHaveFocus();
    await user.click(grabar);
    expect(GrabadorFalso.ultimo.opciones).toMatchObject({ mimeType: 'video/webm', videoBitsPerSecond: 500_000 });
    await user.click(within(seccion).getByRole('button', { name: /Detener/ }));
    expect(pista.stop).toHaveBeenCalled();
    expect(within(seccion).getByLabelText('Tu video grabado (sin sonido)')).toBeInTheDocument();

    await user.click(within(seccion).getByRole('button', { name: 'Enviar video' }));
    expect(await within(seccion).findByText(/Tu video llegó/)).toBeInTheDocument();
    const envio = calls.find((c) => c.method === 'POST' && c.path === '/videos');
    expect(envio).toBeTruthy();
    expect(within(seccion).getByRole('button', { name: 'Grabar otro video' })).toHaveFocus();
    expect(await axeViolations()).toEqual([]);
  });

  test('sin permiso para la cámara, lo explica', async () => {
    simularCamara({ permiso: false });
    mockApi({ '/verses': ok([]) });
    await renderRoute('/escribamos-entonces');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Abrir la cámara' }));
    const seccion = screen.getByRole('region', { name: 'Tu verso en lengua de señas' });
    expect(await within(seccion).findByRole('alert')).toHaveTextContent('no se dio el permiso');
  });

  test('un navegador que no puede grabar ofrece escribir el verso', async () => {
    mockApi({ '/verses': ok([]) });
    await renderRoute('/escribamos-entonces');
    expect(screen.getByRole('region', { name: 'Tu verso en lengua de señas' })).toHaveTextContent('no permite grabar video');
    expect(screen.queryByRole('button', { name: 'Abrir la cámara' })).toBeNull();
  });
});

describe('Panel · Videos', () => {
  test('aprobar, ocultar y eliminar (con confirmación), con el espacio usado', async () => {
    const video = { id: 'v1', status: 'pendiente', duration: 8.5, size: 600000, createdAt: '2026-12-10T21:00:00Z' };
    const calls = mockApi({
      '/auth/me': ok({ user: { id: 'u1', name: 'Editora', email: 'e@x.uy', role: 'editor' } }),
      '/admin/videos': ok([video], { bytes: 600000, maxBytes: 200 * 1024 * 1024 }),
      'PATCH /admin/videos/v1': (body) => ok({ ...video, status: body.status }),
      'DELETE /admin/videos/v1': ok({ id: 'v1' }),
    });
    await renderRoute('/panel/videos');
    expect(screen.getByRole('navigation', { name: 'Panel' })).toHaveTextContent('Videos');
    expect(screen.getByText(/1 esperando revisión, 0 aprobados\. Espacio usado: 0,6 de 200 MB\./)).toBeInTheDocument();
    expect(screen.getByText('Esperando revisión')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Aprobar el video 1' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('Video aprobado'));
    expect(screen.getByText('Aprobado: se ve en la obra')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ocultar el video 1' }));
    await waitFor(() => expect(screen.getByText('Oculto')).toBeInTheDocument());
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body.status)).toEqual(['aprobado', 'oculto']);

    await user.click(screen.getByRole('button', { name: 'Eliminar el video 1' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Eliminar este video?' });
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(screen.getByTestId('announcer-polite')).toHaveTextContent('Video eliminado.'));
  });
});
