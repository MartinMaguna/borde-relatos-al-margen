/**
 * Los videos en lengua de señas del público, uno detrás de otro, una vez por ciclo
 * (después de la poesía escrita y antes de «La forma de las cadenas»). Si no entran
 * todos en un ciclo, el siguiente sigue desde donde quedó.
 *
 * Usa un único <video>: se cambia la fuente al terminar cada uno (así no se cargan
 * todos a la vez). Si un video falla o se traba, se pasa al siguiente.
 */
const TOPE_MS = 12_000; // un video dura hasta 10 s; con margen para la carga

export class ReproductorVideos {
  constructor(video) {
    this.video = video;
    this.indice = 0;
    this.ronda = null;
    this.alTerminar = () => {
      if (this.ronda) this.ronda.actual = null;
    };
    video.addEventListener('ended', this.alTerminar);
    video.addEventListener('error', this.alTerminar);
  }

  /** Nuevo ciclo (durante «La forma de las cadenas»). */
  pausar() {
    this.ronda = null;
    this.video.pause();
  }

  /** Avanza; devuelve true mientras quedan videos por ver en este ciclo. */
  actualizar(lista, ahora = Date.now()) {
    if (!lista.length) return false;
    if (!this.ronda) {
      if (this.indice >= lista.length) this.indice = 0;
      this.ronda = { actual: null, inicio: 0, terminado: false };
    }
    const ronda = this.ronda;
    if (ronda.terminado) return false;
    if (ronda.actual && ahora - ronda.inicio > TOPE_MS) ronda.actual = null;
    if (!ronda.actual) {
      if (this.indice >= lista.length) {
        ronda.terminado = true;
        this.indice = 0;
        this.video.pause();
        return false;
      }
      const clip = lista[this.indice];
      this.indice += 1;
      ronda.actual = clip;
      ronda.inicio = ahora;
      this.video.src = clip.url;
      this.video.play()?.catch?.(() => {});
    }
    return true;
  }

  destruir() {
    this.video.removeEventListener('ended', this.alTerminar);
    this.video.removeEventListener('error', this.alTerminar);
    this.video.pause();
  }
}
