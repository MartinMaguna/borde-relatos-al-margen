import { DURACION_VOZ_S } from './poema.js';

/**
 * Sonido de la obra. Arranca encendido: si el navegador no deja sonar audio sin un
 * gesto, empieza con el primer toque o tecla de la persona en la página. El botón
 * «Sonido» lo apaga y lo vuelve a encender.
 *
 * - Música: las cuatro pistas en secuencia, en bucle. Suena siempre.
 * - «La forma de las cadenas»: la voz grabada, en los primeros 76 s de ese momento,
 *   sincronizada con el reloj (igual que los versos en pantalla).
 * - Poesía colectiva: el resto del ciclo, cada verso de «Escribamos entonces» se
 *   dice con la voz en español del dispositivo (síntesis de voz del navegador).
 * Mientras se habla, la música baja.
 */
export const PISTAS = ['/instalacion/musica-1.mp3', '/instalacion/musica-2.mp3', '/instalacion/musica-3.mp3', '/instalacion/musica-4.mp3'];
export const VOZ = '/instalacion/voz.m4a';

const MUSICA_MIENTRAS_HABLA = 0.15; // proporción del volumen de la música
const VOLUMEN = 0.8;
const DESFASE_TOLERADO = 0.5; // segundos entre la voz y el reloj antes de corregir (corregir seguido hace saltos)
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

export class Sonido {
  constructor() {
    this.pista = 0;
    this.nivelMusica = 1; // 1 = volumen pleno; baja mientras se habla
    this.hablando = false;
    this.musica = new Audio(PISTAS[0]);
    this.musica.preload = 'auto';
    this.musica.addEventListener('ended', () => this.siguiente());
    this.voz = new Audio(VOZ);
    this.voz.preload = 'auto';
    // Las voces del sistema se cargan aparte: se piden ya.
    globalThis.speechSynthesis?.getVoices?.();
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

  /** Apaga todo (música, voz grabada y síntesis); se retoma con iniciar(). */
  detener() {
    this.musica.pause();
    this.voz.pause();
    this.callar();
  }

  /**
   * Por dónde va la grabación de «La forma de las cadenas» (segundos), o null si no
   * está sonando. Con esto el texto sigue a lo que se escucha, no al reloj: si la voz
   * tarda en arrancar o se atrasa, el texto la espera.
   */
  tiempoVoz() {
    return this.voz.paused || this.voz.seeking ? null : this.voz.currentTime;
  }

  get sonando() {
    return !this.musica.paused;
  }

  aplicarVolumen() {
    this.musica.volume = Math.max(0, Math.min(1, VOLUMEN * this.nivelMusica));
    this.voz.volume = VOLUMEN;
  }

  callar() {
    if (this.hablando) globalThis.speechSynthesis?.cancel();
    this.hablando = false;
  }

  /**
   * Dice un verso de la poesía colectiva. Devuelve una promesa que se cumple al terminar,
   * o null si no hay síntesis de voz o el sonido está apagado.
   */
  decir(texto) {
    const sintesis = globalThis.speechSynthesis;
    if (!this.sonando || !sintesis || typeof SpeechSynthesisUtterance === 'undefined') return null;
    sintesis.cancel();
    const frase = new SpeechSynthesisUtterance(texto);
    const voz = vozEnEspanol();
    if (voz) frase.voice = voz;
    frase.lang = voz?.lang ?? 'es-UY';
    frase.rate = 0.92;
    frase.volume = VOLUMEN;
    this.hablando = true;
    return new Promise((resolve) => {
      const terminar = () => {
        this.hablando = false;
        resolve();
      };
      frase.onend = terminar;
      frase.onerror = terminar;
      sintesis.speak(frase);
    });
  }

  /** Se llama cada 250 ms con la fase del ciclo (segundos). */
  actualizar({ lectura, fase }) {
    if (!this.sonando) return;
    if (lectura) this.callar(); // la poesía colectiva no se superpone con el poema

    // La música baja mientras se habla y sube después, de a poco (~1,5 s), sin cortes.
    const habla = (lectura && fase < DURACION_VOZ_S) || this.hablando;
    const objetivo = habla ? MUSICA_MIENTRAS_HABLA : 1;
    this.nivelMusica += Math.sign(objetivo - this.nivelMusica) * Math.min(0.15, Math.abs(objetivo - this.nivelMusica));
    this.aplicarVolumen();

    if (lectura && fase < DURACION_VOZ_S) {
      // Al arrancar se ubica en el punto exacto; después solo se corrige si se desfasó.
      if (this.voz.paused || Math.abs(this.voz.currentTime - fase) > DESFASE_TOLERADO) this.voz.currentTime = fase;
      if (this.voz.paused) this.voz.play().catch(() => {});
    } else if (!this.voz.paused) {
      this.voz.pause();
    }
  }

  destruir() {
    this.detener();
    this.musica.removeAttribute('src');
    this.voz.removeAttribute('src');
  }
}
