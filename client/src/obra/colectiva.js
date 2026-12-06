/**
 * Lectura de la poesía colectiva («Escribamos entonces»), fuera de la lectura de
 * «La forma de las cadenas»: los versos se muestran (y, con sonido, se dicen) de a uno,
 * en orden de llegada, y al terminar vuelve a empezar.
 *
 * Sin voz, cada verso dura según su largo. Con voz, dura lo que tarda en decirse
 * (con un tope, por si el navegador no avisa que terminó).
 */

export const SIN_VERSOS = 'Esta poesía necesita de tus versos.';
const PAUSA_MS = 1500;
const MS_POR_CARACTER = 75;
const MINIMO_MS = 2500;

export class LectorColectivo {
  constructor() {
    this.indice = -1;
    this.actual = null;
  }

  /** Al empezar «La forma de las cadenas»: la próxima vez, sigue desde el verso siguiente. */
  pausar() {
    this.actual = null;
  }

  /**
   * Avanza si corresponde y devuelve { texto, progreso (0 a 1), previos }.
   * `decir(texto)` devuelve una promesa que se cumple cuando la voz termina, o null sin voz.
   */
  actualizar(ahora, versos, decir) {
    const lista = versos.length ? versos : [SIN_VERSOS];
    if (!this.actual || ahora >= this.actual.siguiente) {
      this.indice = (this.indice + 1) % lista.length;
      const texto = lista[this.indice];
      const estimado = Math.max(MINIMO_MS, texto.length * MS_POR_CARACTER);
      const actual = { texto, inicio: ahora, estimado, siguiente: ahora + estimado + PAUSA_MS };
      // El aviso de que todavía no hay versos no se repite en voz alta.
      const voz = versos.length ? decir?.(texto) : null;
      if (voz) {
        actual.siguiente = ahora + estimado * 2 + PAUSA_MS;
        voz.then(() => {
          actual.siguiente = Math.min(actual.siguiente, Date.now() + PAUSA_MS);
        });
      }
      this.actual = actual;
    }
    const { texto, inicio, estimado } = this.actual;
    const previos = [];
    for (let k = Math.min(3, lista.length - 1); k >= 1; k--) previos.push(lista[(this.indice - k + lista.length) % lista.length]);
    return { texto, progreso: Math.min(1, (ahora - inicio) / estimado), previos };
  }
}
