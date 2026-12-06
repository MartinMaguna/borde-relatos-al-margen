/**
 * Filtros de «Escribamos entonces»: sin enlaces ni cuentas, sin insultos.
 *
 * El texto se normaliza antes de comparar (minúsculas, sin tildes, números
 * usados como letras, letras repetidas, letras sueltas separadas: "p.u.t.a"),
 * y se compara palabra por palabra para no marcar palabras inocentes que
 * contienen otra (por ejemplo, "computadora").
 *
 * La lista es deliberadamente corta: lo que se escape lo oculta la moderación
 * desde el panel (/panel/versos). Se escribe ya normalizada (sin tildes, sin
 * letras dobles).
 */

/** Palabras completas que no se publican. */
const PALABRAS_BLOQUEADAS = [
  'puta', 'puto', 'putas', 'putos', 'mierda', 'mierdas', 'verga', 'pija', 'poronga', 'garcha', 'orto', 'sorete',
  'trolo', 'trola', 'trolos', 'maricon', 'maricones', 'marica', 'chupala', 'chupame', 'cagon', 'cagona', 'pajero', 'pajera',
  'sudaca', 'sudacas', 'tarado', 'tarada', 'tarados', 'hdp', 'lpm', 'lpmqtp', 'ctm',
];

/** Comienzos de palabra que no se publican (insultos con variantes de género, número o diminutivo). */
const RAICES_BLOQUEADAS = [
  'pelotud', 'bolud', 'imbecil', 'idiot', 'estupid', 'mogolic', 'mongolic', 'retrasad', 'subnormal', 'putit', 'putaz',
  'hijodeput', 'culiad', 'mierdit',
];

const LETRAS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };

/** Palabras normalizadas del texto. */
export function palabrasNormalizadas(texto) {
  const plano = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[013457@$]/g, (c) => LETRAS[c])
    .replace(/[^a-z]+/g, ' ')
    .replace(/([a-z])\1+/g, '$1')
    .trim();
  // Letras sueltas seguidas ("p u t a") se unen en una palabra.
  const palabras = [];
  let sueltas = '';
  for (const palabra of plano.split(' ').filter(Boolean)) {
    if (palabra.length === 1) {
      sueltas += palabra;
      continue;
    }
    if (sueltas) palabras.push(sueltas.replace(/([a-z])\1+/g, '$1'));
    sueltas = '';
    palabras.push(palabra);
  }
  if (sueltas) palabras.push(sueltas.replace(/([a-z])\1+/g, '$1'));
  return palabras;
}

export function tieneInsultos(texto) {
  return palabrasNormalizadas(texto).some(
    (palabra) => PALABRAS_BLOQUEADAS.includes(palabra) || RAICES_BLOQUEADAS.some((raiz) => palabra.startsWith(raiz)),
  );
}

const DOMINIOS = 'com|net|org|uy|ar|io|me|ly|gl|co|info|xyz|app|link|site|online|tv|es|edu|gob|gub|biz|ru|cn|br';
const PATRONES_DE_ENLACE = [
  /https?:\/\//i,
  /\bwww\s*\./i,
  new RegExp(`\\b[a-z0-9-]{2,}\\s*\\.\\s*(${DOMINIOS})\\b`, 'i'),
  new RegExp(`\\bpunto\\s+(${DOMINIOS})\\b`, 'i'),
];

/** Enlaces, direcciones de correo y cuentas de redes (@usuario). */
export function tieneEnlacesOCuentas(texto) {
  return /@\s*[\p{L}\d_]/u.test(texto) || PATRONES_DE_ENLACE.some((p) => p.test(texto));
}

/** Un verso va en una sola línea: espacios, tabulaciones y saltos se reducen a un espacio. */
export const unaLinea = (texto) => texto.replace(/\s+/g, ' ').trim();
