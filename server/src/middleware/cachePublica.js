/**
 * Caché de las lecturas públicas en la red de Vercel (CDN).
 *
 * Cuando nadie entró por un rato, la función tarda unos 5 s en despertar. Con
 * esto la red responde enseguida con la última versión guardada y la renueva
 * por detrás. El navegador no guarda nada (Cache-Control sigue en no-store).
 *
 * - Al guardar algo en el panel se borra lo guardado (borrarCacheAlGuardar):
 *   los cambios se ven enseguida, y lo que se despublica deja de estar.
 * - Si ese borrado fallara, la copia se renueva igual pasados FRESCA_S segundos.
 */
export const ETIQUETA = 'contenido';
const FRESCA_S = 60;
const VIEJA_S = 24 * 60 * 60;

/** Segundos hasta la próxima apertura o cierre: ninguna copia puede pasar de ahí (cambia «Abierta»/«Cerrada»). */
export function segundosHastaCambio(datos, ahora = Date.now()) {
  let min = Infinity;
  const recorrer = (v) => {
    if (Array.isArray(v)) return v.forEach(recorrer);
    if (!v || typeof v !== 'object') return;
    if ('slug' in v) {
      for (const fecha of [v.opensAt, v.deadline]) {
        const faltan = fecha ? (new Date(fecha).getTime() - ahora) / 1000 : 0;
        if (faltan > 0) min = Math.min(min, faltan);
      }
    } else Object.values(v).forEach(recorrer); // { poesia: [...], talleres: [...] }
  };
  recorrer(JSON.parse(JSON.stringify(datos ?? null))); // tal como sale en la respuesta
  return Math.floor(min);
}

/** Para rutas GET públicas, iguales para todo el mundo. Solo se guardan las respuestas correctas (200). */
export function cachePublica(req, res, next) {
  if (req.method !== 'GET') return next();
  const json = res.json.bind(res);
  res.json = (cuerpo) => {
    if (res.statusCode === 200 && cuerpo?.ok) {
      const tope = segundosHastaCambio(cuerpo.data);
      const fresca = Math.min(FRESCA_S, tope);
      const vieja = Math.min(VIEJA_S, tope - fresca);
      if (fresca > 0) {
        res.set({
          'Vercel-CDN-Cache-Control': `max-age=${fresca}${vieja > 0 ? `, stale-while-revalidate=${vieja}` : ''}`,
          'Vercel-Cache-Tag': ETIQUETA,
        });
      }
    }
    return json(cuerpo);
  };
  next();
}

/** Borra de la red de Vercel las lecturas guardadas. Fuera de Vercel no hace nada. */
export async function borrarCache() {
  if (!process.env.VERCEL) return;
  try {
    const { dangerouslyDeleteByTag } = await import('@vercel/functions');
    // Sin este acceso, dangerouslyDeleteByTag no hace nada y no avisa.
    if (!globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.purge) throw new Error('la función no tiene acceso al borrado');
    await Promise.race([
      dangerouslyDeleteByTag(ETIQUETA),
      new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('tardó demasiado')), 3000).unref()),
    ]);
  } catch (err) {
    console.warn(`⚠️  No se pudo borrar la caché pública (se renueva sola en ${FRESCA_S} s):`, err.message);
  }
}

/** Para rutas del panel que cambian contenido público: borra la caché antes de responder. */
export function borrarCacheAlGuardar(borrar = borrarCache) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const json = res.json.bind(res);
    res.json = (cuerpo) => {
      if (res.statusCode >= 400) return json(cuerpo);
      borrar().finally(() => json(cuerpo));
      return res;
    };
    next();
  };
}
