import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axeViolations, mockApi, ok, renderRoute } from './utils.jsx';
import { poem, story } from './fixtures.js';

const AUDIO = 'https://archive.org/download/borde/orilla.mp3';
const VIDEO_ID = 'dQw4w9WgXcQ';
const withMedia = {
  ...poem,
  audio: { url: AUDIO, label: 'Lectura de la autora' },
  signVideoUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
  signVideoId: VIDEO_ID,
};
const meta = { page: 1, limit: 10, total: 2, totalPages: 1 };

// jsdom no reproduce audio: simulamos play/pause con sus eventos.
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play() {
    Object.defineProperty(this, 'paused', { value: false, configurable: true });
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function pause() {
    Object.defineProperty(this, 'paused', { value: true, configurable: true });
    this.dispatchEvent(new Event('pause'));
  });
});

describe('Tarjetas con audio y lengua de señas', () => {
  test('muestran "Escuchar" y "Lengua de señas" con el título en el nombre; sin medios, no', async () => {
    mockApi({ '/posts?category=poesia&page=1&limit=10': ok([withMedia, { ...story, category: 'poesia' }], meta) });
    await renderRoute('/poesia');

    expect(screen.getByRole('button', { name: 'Escuchar «Orilla»' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lengua de Señas Uruguaya «Orilla»' })).toHaveAttribute('href', '/poesia/orilla#lengua-de-senas');
    expect(screen.queryByRole('button', { name: /Escuchar «El último colectivo»/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Lengua de Señas Uruguaya «El último colectivo»/ })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  test('el botón alterna Escuchar / Pausar y suena un solo audio a la vez', async () => {
    const other = { ...withMedia, id: 'p2', slug: 'otro', title: 'Otro', audio: { url: 'https://ejemplo.com/otro.mp3', label: 'x' } };
    mockApi({ '/posts?category=poesia&page=1&limit=10': ok([withMedia, other], meta) });
    await renderRoute('/poesia');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Escuchar «Orilla»' }));
    expect(screen.getByRole('button', { name: 'Pausar «Orilla»' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Escuchar «Otro»' }));
    expect(screen.getByRole('button', { name: 'Pausar «Otro»' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escuchar «Orilla»' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pausar «Otro»' }));
    expect(screen.getByRole('button', { name: 'Escuchar «Otro»' })).toBeInTheDocument();
  });

  test('si el audio no se puede reproducir, se avisa con texto y en la región viva', async () => {
    HTMLMediaElement.prototype.play.mockImplementation(() => Promise.reject(new DOMException('no', 'NotSupportedError')));
    mockApi({ '/posts?category=poesia&page=1&limit=10': ok([withMedia], meta) });
    await renderRoute('/poesia');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Escuchar «Orilla»' }));
    expect(await screen.findByText('No se pudo reproducir el audio.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('announcer-assertive')).toHaveTextContent('No se pudo reproducir el audio de «Orilla».'),
    );
  });
});

describe('Detalle con audio y lengua de señas', () => {
  test('reproductor nativo con nombre, video insertado sin cookies y con título; secciones en la lista de encabezados', async () => {
    mockApi({ '/posts/poesia/orilla': ok(withMedia) });
    const { container } = await renderRoute('/poesia/orilla');

    const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent.trim());
    expect(h2).toContain('Escuchar');
    expect(h2).toContain('Lengua de Señas Uruguaya');

    const audio = container.querySelector('audio[controls]');
    expect(audio).toHaveAttribute('src', AUDIO);
    expect(audio).toHaveAttribute('preload', 'none');

    const iframe = screen.getByTitle('Versión en Lengua de Señas Uruguaya de «Orilla» (video de YouTube)');
    expect(iframe).toHaveAttribute('src', `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`);
    // Sin enlaces extra: ni "Ver en YouTube" ni "Abrir o descargar el audio".
    expect(screen.queryByRole('link', { name: /Ver en YouTube/ })).toBeNull();
    expect(screen.queryByText(/Abrir o descargar el audio/)).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  test('al llegar desde "Lengua de señas", el foco va a esa sección', async () => {
    mockApi({
      '/posts?category=poesia&page=1&limit=10': ok([withMedia], { ...meta, total: 1 }),
      '/posts/poesia/orilla': ok(withMedia),
    });
    await renderRoute('/poesia');
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Lengua de Señas Uruguaya «Orilla»' }));
    const section = await screen.findByRole('heading', { level: 2, name: 'Lengua de Señas Uruguaya' });
    await waitFor(() => expect(section).toHaveFocus());
  });
});

describe('Videos en lengua de señas por apartado', () => {
  test('cada video va debajo de su apartado: información destacada, títulos del texto y formulario', async () => {
    const taller = {
      ...withMedia,
      slug: 'lab',
      title: 'Laboratorio',
      category: 'talleres',
      audio: null,
      signVideoId: null,
      signVideoUrl: null,
      highlightHtml: '<p>Marzo a junio.</p>',
      bodyHtml: '<h3>Sobre la propuesta</h3><p>Texto A.</p><h3>¿Cómo postularte?</h3><p>Texto B.</p><h3>Otro</h3><p>Texto C.</p>',
      sectionVideos: [
        { section: 'Información destacada', url: '/lsu/informacion.mp4' },
        { section: 'Sobre la propuesta', url: '/lsu/sobre-la-propuesta.mp4' },
        { section: 'Cómo postularte', url: `https://www.youtube.com/watch?v=${VIDEO_ID}` },
      ],
    };
    mockApi({ '/posts/talleres/lab': ok(taller) });
    const { container } = await renderRoute('/talleres/lab');

    const destacado = screen.getByRole('region', { name: 'Información destacada' });
    expect(within(destacado).getByLabelText('«Información destacada» en Lengua de Señas Uruguaya')).toHaveAttribute('src', '/lsu/informacion.mp4');

    const video = screen.getByLabelText('«Sobre la propuesta» en Lengua de Señas Uruguaya');
    expect(video.tagName).toBe('VIDEO');
    expect(video).toHaveAttribute('preload', 'metadata');
    // Justo después de su título y antes del texto que sigue.
    const titulo = screen.getByRole('heading', { name: 'Sobre la propuesta' });
    expect(titulo.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(video.compareDocumentPosition(screen.getByText('Texto A.')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Sin tildes ni signos: «Cómo postularte» coincide con «¿Cómo postularte?».
    expect(screen.getByTitle('«¿Cómo postularte?» en Lengua de Señas Uruguaya (video de YouTube)')).toBeInTheDocument();
    expect(container.querySelectorAll('video, iframe')).toHaveLength(3);
    expect(screen.getByText('Texto C.')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Formulario: enlaces de audio y lengua de señas', () => {
  const ME = { '/auth/me': ok({ user: { id: 'u1', name: 'Ed', email: 'e@x.test', role: 'editor' } }) };

  test('con un enlace de audio válido aparece el reproductor de prueba; se envían audio y video', async () => {
    const calls = mockApi({
      ...ME,
      'POST /admin/posts': (body) => ok({ ...body, id: 'n1', slug: 'nuevo' }),
      '/admin/posts?page=1&limit=10': ok([], { ...meta, total: 0 }),
    });
    await renderRoute('/panel/publicaciones/nueva');
    const user = userEvent.setup();

    const group = screen.getByRole('group', { name: 'Audio y lengua de señas' });
    await user.type(within(group).getByLabelText('Enlace al audio (opcional)'), 'https://soundcloud.com/autora');
    expect(within(group).getByText(/todavía no parece un archivo de audio/)).toBeInTheDocument();

    await user.clear(within(group).getByLabelText('Enlace al audio (opcional)'));
    await user.type(within(group).getByLabelText('Enlace al audio (opcional)'), AUDIO);
    expect(within(group).getByText('Probá que se escuche antes de guardar:')).toBeInTheDocument();

    await user.type(within(group).getByLabelText('Descripción del audio (opcional)'), 'Lectura de la autora');
    await user.type(within(group).getByLabelText('Video en lengua de señas (YouTube) (opcional)'), `https://youtu.be/${VIDEO_ID}`);

    await user.type(screen.getByLabelText('Título'), 'Con medios');
    await user.type(screen.getByLabelText('Autor o autora'), 'Ana');
    await user.type(screen.getByLabelText('Texto'), 'verso');
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }));

    await screen.findByText(/Se guardó el borrador/);
    const sent = calls.find((c) => c.method === 'POST').body;
    expect(sent.audio).toEqual({ url: AUDIO, label: 'Lectura de la autora' });
    expect(sent.signVideoUrl).toBe(`https://youtu.be/${VIDEO_ID}`);
  });

  test('sin enlaces se envía audio null y video vacío; los errores de la API se muestran en su campo', async () => {
    const calls = mockApi({
      ...ME,
      'POST /admin/posts': {
        status: 400,
        body: {
          ok: false,
          error: {
            message: 'Hay datos inválidos.',
            code: 'VALIDATION_ERROR',
            details: [{ field: 'signVideoUrl', message: 'Tiene que ser un enlace a un video de YouTube' }],
          },
        },
      },
    });
    await renderRoute('/panel/publicaciones/nueva');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }));
    const field = await screen.findByLabelText('Video en lengua de señas (YouTube) (opcional)');
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    expect(field).toHaveAccessibleDescription(/Error: Tiene que ser un enlace a un video de YouTube/);

    const sent = calls.find((c) => c.method === 'POST').body;
    expect(sent.audio).toBeNull();
    expect(sent.signVideoUrl).toBe('');
  });

  test('videos por apartado: se sube el archivo en partes y su dirección queda en el enlace', async () => {
    const ID = 'a'.repeat(24);
    const calls = mockApi({
      ...ME,
      'POST /admin/lsu-videos': ok({ id: ID, partes: 2, parteBytes: 4 }, undefined),
      [`PUT /admin/lsu-videos/${ID}/partes/0`]: ok({ n: 0 }),
      [`PUT /admin/lsu-videos/${ID}/partes/1`]: ok({ n: 1 }),
      [`POST /admin/lsu-videos/${ID}/listo`]: ok({ id: ID, url: `/api/lsu-videos/${ID}` }),
      'POST /admin/posts': (body) => ok({ ...body, id: 'n1', slug: 'nuevo' }),
      '/admin/posts?page=1&limit=10': ok([], { ...meta, total: 0 }),
    });
    await renderRoute('/panel/publicaciones/nueva');
    const user = userEvent.setup();

    const group = screen.getByRole('group', { name: 'Videos en lengua de señas por apartado' });
    await user.click(within(group).getByRole('button', { name: 'Agregar un video' }));
    await user.type(within(group).getByLabelText('Apartado del video 1'), 'Sobre la propuesta');
    expect(within(group).getByText('Subir video').closest('button')).toHaveTextContent('Subir video para el video 1');
    expect(group.querySelector('input[type="file"]')).toHaveAttribute('accept', 'video/mp4,video/webm,.mp4,.webm');

    const archivo = new File(['12345678'], 'sobre.mp4', { type: 'video/mp4' });
    await user.upload(group.querySelector('input[type="file"]'), archivo);
    await within(group).findByText('Listo: se subió «sobre.mp4». Guardá la publicación para que aparezca.');
    expect(within(group).getByLabelText('Enlace del video 1')).toHaveValue(`/api/lsu-videos/${ID}`);
    const partes = calls.filter((c) => c.method === 'PUT');
    expect(partes.map((c) => c.body.size)).toEqual([4, 4]);
    expect(calls.find((c) => c.path === '/admin/lsu-videos').body).toEqual({ name: 'sobre.mp4', mime: 'video/mp4', size: 8 });

    await user.type(screen.getByLabelText('Título'), 'Con videos');
    await user.type(screen.getByLabelText('Autor o autora'), 'Ana');
    await user.type(screen.getByLabelText('Texto'), '### Sobre la propuesta');
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }));
    await screen.findByText(/Se guardó el borrador/);
    expect(calls.find((c) => c.path === '/admin/posts' && c.method === 'POST').body.sectionVideos).toEqual([
      { section: 'Sobre la propuesta', url: `/api/lsu-videos/${ID}` },
    ]);
  });

  test('un archivo .mov se rechaza con un mensaje claro, sin subir nada', async () => {
    const calls = mockApi({ ...ME, '/admin/posts?page=1&limit=10': ok([], { ...meta, total: 0 }) });
    await renderRoute('/panel/publicaciones/nueva');
    const user = userEvent.setup({ applyAccept: false });
    const group = screen.getByRole('group', { name: 'Videos en lengua de señas por apartado' });
    await user.click(within(group).getByRole('button', { name: 'Agregar un video' }));
    await user.upload(group.querySelector('input[type="file"]'), new File(['x'], 'a.mov', { type: 'video/quicktime' }));
    expect(await within(group).findByRole('alert')).toHaveTextContent(/MP4 o WebM.*exportalo como MP4/);
    expect(calls.some((c) => c.path.startsWith('/admin/lsu-videos'))).toBe(false);
  });
});
