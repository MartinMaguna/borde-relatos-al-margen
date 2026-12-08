/**
 * Lectura de la poesía colectiva («Escribamos entonces»), una vez por ciclo de 5 minutos:
 * después de «La forma de las cadenas», el poema colectivo se escribe y se lee completo,
 * verso por verso, en orden de llegada. Al terminar, queda escrito y en silencio (solo
 * música) hasta el próximo ciclo. Si el poema es tan largo que no entra en un ciclo,
 * el siguiente continúa desde donde quedó.
 *
 * Sin voz, cada verso dura según su largo. Con voz, dura lo que tarda en decirse
 * (con un tope, por si el navegador no avisa que terminó).
 */

export const SIN_VERSOS = 'Esta poesía necesita de tus versos.';
const PAUSA_MS = 1500;
const PAUSA_INICIAL_MS = 2500; // después de «La forma de las cadenas»
const MS_POR_CARACTER = 75;
const MINIMO_MS = 2500;

export class LectorColectivo {
  constructor() {
    this.indice = 0; // próximo verso a leer (se conserva entre ciclos si quedó a medias)
    this.ronda = null; // la lectura del ciclo actual
  }

  /** Durante «La forma de las cadenas»: la próxima llamada a actualizar() empieza una ronda nueva. */
  pausar() {
    this.ronda = null;
  }

  /** Si ya se leyó todo en este ciclo (o se cortó para dar lugar a los videos). */
  get terminado() {
    return Boolean(this.ronda?.terminado);
  }

  /** Corta la lectura de este ciclo; el próximo sigue desde el verso que no se llegó a leer. */
  terminar() {
    if (!this.ronda) {
      this.ronda = { actual: null, siguiente: 0, terminado: true };
      return;
    }
    if (this.ronda.terminado) return;
    if (this.ronda.actual && this.indice > 0) this.indice -= 1; // el verso cortado se vuelve a leer
    this.ronda.terminado = true;
  }

  /**
   * Devuelve { texto, progreso (0 a 1), previos, terminado }.
   * `decir(texto)` devuelve una promesa que se cumple cuando la voz termina, o null sin voz.
   */
  actualizar(ahora, versos, decir) {
    if (!versos.length) return { texto: SIN_VERSOS, progreso: 1, previos: [], terminado: true };
    if (!this.ronda) {
      // Ronda nueva: sigue desde donde quedó la anterior (o desde el principio).
      if (this.indice >= versos.length) this.indice = 0;
      this.ronda = { actual: null, siguiente: ahora + PAUSA_INICIAL_MS, terminado: false };
    }
    const ronda = this.ronda;

    if (!ronda.terminado && ahora >= ronda.siguiente) {
      if (ronda.actual && this.indice >= versos.length) {
        // Se leyó hasta el último verso: el poema queda escrito hasta el próximo ciclo.
        ronda.terminado = true;
        this.indice = 0;
      } else {
        const texto = versos[this.indice];
        this.indice += 1;
        const estimado = Math.max(MINIMO_MS, texto.length * MS_POR_CARACTER);
        const actual = { texto, inicio: ahora, estimado };
        ronda.actual = actual;
        ronda.siguiente = ahora + estimado + PAUSA_MS;
        const voz = decir?.(texto);
        if (voz) {
          ronda.siguiente = ahora + estimado * 2 + PAUSA_MS;
          voz.then(() => {
            if (ronda.actual === actual) ronda.siguiente = Math.min(ronda.siguiente, Date.now() + PAUSA_MS);
          });
        }
      }
    }

    // Lo ya escrito en el margen: al terminar, los últimos versos; mientras se lee, los anteriores al actual.
    const previos = ronda.terminado ? versos.slice(-4) : versos.slice(Math.max(0, this.indice - 4), Math.max(0, this.indice - 1));
    if (ronda.terminado || !ronda.actual) return { texto: '', progreso: 1, previos, terminado: ronda.terminado };
    const { texto, inicio, estimado } = ronda.actual;
    return { texto, progreso: Math.min(1, (ahora - inicio) / estimado), previos, terminado: false };
  }
}
