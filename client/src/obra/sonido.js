import { DURACION_VOZ_S } from './poema.js';

/**
 * Sonido de la obra: en la sala (/obra?sala=1) arranca solo; en la página y en la portada, al tocar «Sonido».
 *
 * - Música: las cuatro pistas en secuencia, en bucle. Suena siempre.
 * - Voz: durante la lectura (los primeros 76 s de cada ciclo), sincronizada
 *   con el reloj. Mientras habla, la música baja.
 *
 * Fuera de la sala, la persona lo enciende con «Sonido»: hasta entonces no se crea
 * ningún <audio> y no se descarga ningún archivo de sonido.
 */
export const PISTAS = ['/instalacion/musica-1.mp3', '/instalacion/musica-2.mp3', '/instalacion/musica-3.mp3', '/instalacion/musica-4.mp3'];
export const VOZ = '/instalacion/voz.m4a';

const MUSICA_EN_LECTURA = 0.15; // proporción del volumen mientras se lee
const DESFASE_TOLERADO = 0.6; // segundos

export class Sonido {
  constructor() {
    this.pista = 0;
    this.volumen = 0.8;
    this.silenciado = false;
    this.nivelMusica = 1; // 1 = volumen pleno; baja durante la lectura
    this.musica = new Audio(PISTAS[0]);
    this.musica.preload = 'auto';
    this.musica.addEventListener('ended', () => this.siguiente());
    this.voz = new Audio(VOZ);
    this.voz.preload = 'auto';
    this.aplicarVolumen();
  }

  siguiente() {
    this.pista = (this.pista + 1) % PISTAS.length;
    this.musica.src = PISTAS[this.pista];
    this.musica.play().catch(() => {});
  }

  /** Intenta empezar. Sin un gesto de la persona (o la opción de quiosco), el navegador lo rechaza: devuelve false. */
  async iniciar() {
    try {
      await this.musica.play();
      return true;
    } catch {
      return false;
    }
  }

  /** Apaga la música y la voz (se retoman con iniciar()). */
  detener() {
    this.musica.pause();
    this.voz.pause();
  }

  get sonando() {
    return !this.musica.paused;
  }

  setSilenciado(valor) {
    this.silenciado = valor;
    this.musica.muted = valor;
    this.voz.muted = valor;
  }

  setVolumen(valor) {
    this.volumen = valor;
    this.aplicarVolumen();
  }

  aplicarVolumen() {
    this.musica.volume = Math.max(0, Math.min(1, this.volumen * this.nivelMusica));
    this.voz.volume = Math.max(0, Math.min(1, this.volumen));
  }

  /** Se llama cada 250 ms con la fase del ciclo (segundos). */
  actualizar({ lectura, fase }) {
    if (!this.sonando) return;
    // La música baja o sube de a poco (~1,5 s), sin cortes.
    const objetivo = lectura ? MUSICA_EN_LECTURA : 1;
    this.nivelMusica += Math.sign(objetivo - this.nivelMusica) * Math.min(0.15, Math.abs(objetivo - this.nivelMusica));
    this.aplicarVolumen();

    if (lectura && fase < DURACION_VOZ_S) {
      if (this.voz.paused || Math.abs(this.voz.currentTime - fase) > DESFASE_TOLERADO) this.voz.currentTime = fase;
      if (this.voz.paused) this.voz.play().catch(() => {});
    } else if (!this.voz.paused) {
      this.voz.pause();
    }
  }

  destruir() {
    this.musica.pause();
    this.voz.pause();
    this.musica.removeAttribute('src');
    this.voz.removeAttribute('src');
  }
}
