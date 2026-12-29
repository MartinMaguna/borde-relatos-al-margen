const PREFERIDAS = ['es-UY', 'es-AR', 'es-419', 'es-US', 'es-MX', 'es-ES'];

/**
 * La voz en español más natural del dispositivo. Primero las voces neuronales
 * («Natural» / «Online»: Edge trae, gratis, Valentina y Mateo de Uruguay), después las
 * de Google, y entre iguales, la variante más cercana (Uruguay, Río de la Plata…).
 */
export function vozEnEspanol(voces = globalThis.speechSynthesis?.getVoices?.() ?? []) {
  const puntaje = (v) => {
    const nombre = v.name ?? '';
    const lang = (v.lang ?? '').toLowerCase();
    const cercania = PREFERIDAS.findIndex((l) => l.toLowerCase() === lang);
    return (
      (/natural|online|neural/i.test(nombre) ? 100 : 0) +
      (/google/i.test(nombre) ? 50 : 0) +
      (cercania >= 0 ? PREFERIDAS.length - cercania : 0)
    );
  };
  const es = voces.filter((v) => v.lang?.toLowerCase().startsWith('es'));
  return es.sort((x, y) => puntaje(y) - puntaje(x))[0] ?? null;
}
