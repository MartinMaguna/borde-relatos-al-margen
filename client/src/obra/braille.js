/**
 * Braille español (grado 1, signografía de la ONCE / UNCU) para la línea de
 * puntos de la obra. Cada celda es la lista de puntos levantados (1 a 6):
 *
 *   1 • • 4
 *   2 • • 5
 *   3 • • 6
 */

const LETRAS = {
  a: [1], b: [1, 2], c: [1, 4], d: [1, 4, 5], e: [1, 5], f: [1, 2, 4], g: [1, 2, 4, 5], h: [1, 2, 5], i: [2, 4], j: [2, 4, 5],
  k: [1, 3], l: [1, 2, 3], m: [1, 3, 4], n: [1, 3, 4, 5], o: [1, 3, 5], p: [1, 2, 3, 4], q: [1, 2, 3, 4, 5], r: [1, 2, 3, 5],
  s: [2, 3, 4], t: [2, 3, 4, 5], u: [1, 3, 6], v: [1, 2, 3, 6], w: [2, 4, 5, 6], x: [1, 3, 4, 6], y: [1, 3, 4, 5, 6], z: [1, 3, 5, 6],
  á: [1, 2, 3, 5, 6], é: [2, 3, 4, 6], í: [3, 4], ó: [3, 4, 6], ú: [2, 3, 4, 5, 6], ü: [1, 2, 5, 6], ñ: [1, 2, 4, 5, 6],
};

const SIGNOS = {
  ' ': [], ',': [2], ';': [2, 3], ':': [2, 5], '.': [3], '¿': [2, 6], '?': [2, 6], '¡': [2, 3, 5], '!': [2, 3, 5],
  '"': [2, 3, 6], '«': [2, 3, 6], '»': [2, 3, 6], '(': [1, 2, 6], ')': [3, 4, 5], '-': [3, 6], '—': [3, 6],
};

const MAYUSCULA = [4, 6];
const NUMERO = [3, 4, 5, 6];
const DIGITOS = 'jabcdefghi'; // 0 = j, 1 = a … 9 = i

/** Celdas braille de un texto: mayúsculas con su signo, números con el signo de número. */
export function aBraille(texto) {
  const celdas = [];
  let enNumero = false;
  for (const caracter of texto) {
    if (/\d/.test(caracter)) {
      if (!enNumero) celdas.push(NUMERO);
      enNumero = true;
      celdas.push(LETRAS[DIGITOS[Number(caracter)]]);
      continue;
    }
    enNumero = false;
    const minuscula = caracter.toLowerCase();
    if (LETRAS[minuscula]) {
      if (minuscula !== caracter) celdas.push(MAYUSCULA);
      celdas.push(LETRAS[minuscula]);
    } else if (SIGNOS[caracter]) {
      celdas.push(SIGNOS[caracter]);
    }
    // Otros caracteres no tienen celda: se omiten.
  }
  return celdas;
}

/** Las mismas celdas como caracteres Unicode (⠁⠃⠉…), útil para verificar. */
export const aUnicode = (texto) =>
  aBraille(texto)
    .map((puntos) => String.fromCodePoint(0x2800 + puntos.reduce((bits, p) => bits | (1 << (p - 1)), 0)))
    .join('');
