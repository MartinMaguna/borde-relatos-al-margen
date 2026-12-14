/**
 * Los videos en lengua de señas del público, uno detrás de otro, una vez por ciclo
 * (después de «La forma de las cadenas» y antes de los versos escritos). Si no entran
 * todos en un ciclo, el siguiente sigue desde donde quedó.
 *
 * Usa un único <video>: se cambia la fuente al terminar cada uno (así no se cargan
 * todos a la vez). Si un video falla o se traba, se pasa al siguiente.
 */
const TOPE_MS = 18_000; // un video dura hasta 15 s; con margen para la carga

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

  /** Si ya se vieron todos en este ciclo (o se cortó para dar lugar a los versos escritos). */
  get terminado() {
    return Boolean(this.ronda?.terminado);
  }

  /** Corta la ronda de este ciclo; el video que se estaba viendo se vuelve a ver en el próximo. */
  terminar() {
    if (!this.ronda) {
      this.ronda = { actual: null, inicio: 0, terminado: true };
      return;
    }
    if (this.ronda.terminado) return;
    if (this.ronda.actual && this.indice > 0) this.indice -= 1;
    this.ronda.terminado = true;
    this.ronda.actual = null;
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
