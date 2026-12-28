import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { api } from '../api/client.js';
import { quitarInicio } from '../lib/inicio.js';
import { homeLoader, postLoader } from '../routes/loaders.js';
import { siteLoader } from '../lib/siteSettings.js';
import { mockApi, ok } from './utils.jsx';

const html = readFileSync('index.html', 'utf8');
/** Corre el script de index.html como si se abriera `pathname`. */
function abrir(pathname) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const ventana = {};
  new Function('location', 'window', script)({ pathname }, ventana);
  globalThis.__previas = ventana.__previas;
}
const request = { signal: new AbortController().signal, url: 'http://localhost/' };

afterEach(() => {
  delete globalThis.__previas;
  document.body.innerHTML = '';
});

describe('Pantalla de inicio', () => {
  test('los datos pedidos desde index.html son los que usan los loaders: no se piden dos veces', async () => {
    const calls = mockApi({ '/settings': ok({ empty: {} }), '/posts/latest?perCategory=3': ok({}), '/posts/talleres/lab': ok({ slug: 'lab' }) });
    abrir('/');
    await Promise.all([siteLoader({ request }), homeLoader({ request })]);
    expect(calls.map((c) => c.path).sort()).toEqual(['/posts/latest?perCategory=3', '/settings']);

    calls.length = 0;
    abrir('/talleres/lab/');
    await Promise.all([siteLoader({ request }), postLoader('talleres')({ request, params: { slug: 'lab' } })]);
    expect(calls.map((c) => c.path).sort()).toEqual(['/posts/talleres/lab', '/settings']);

    // Una sola vez: la próxima lectura vuelve a la API.
    await api('/settings');
    expect(calls).toHaveLength(3);

    calls.length = 0;
    abrir('/panel');
    expect(calls).toEqual([]);
  });

  test('si el pedido anticipado falló, se vuelve a pedir', async () => {
    const calls = mockApi({ '/settings': ok({ empty: {} }) });
    globalThis.__previas = { '/settings': Promise.resolve(null) };
    expect((await api('/settings')).data).toEqual({ empty: {} });
    expect(calls).toHaveLength(1);
  });

  test('se va cuando la primera vista tiene sus datos', async () => {
    document.body.innerHTML = '<div id="inicio"></div>';
    let avisar;
    const dejar = vi.fn();
    const router = { state: { initialized: false }, subscribe: (fn) => ((avisar = fn), dejar) };
    quitarInicio(router);
    avisar({ initialized: false });
    expect(document.getElementById('inicio')).not.toHaveClass('inicio--fin');
    avisar({ initialized: true });
    expect(dejar).toHaveBeenCalled();
    await waitFor(() => expect(document.getElementById('inicio')).toBeNull());
  });
});
