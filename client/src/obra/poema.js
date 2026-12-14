/**
 * «La forma de las cadenas»: texto, tiempos de la voz y reloj de la obra.
 *
 * La obra no tiene servidor de tiempo: cada pantalla mira su propio reloj (por eso la
 * sala y el monitor coinciden). El ciclo dura 5 minutos y arranca en los minutos
 * múltiplos de 5 de la hora local (18:00:00, 18:05:00…), en cuatro momentos:
 *   1. "lsu"     (0:00 – 2:07) el poema en lengua de señas: la intérprete, con música;
 *   2. "forma"   (2:08 – 3:24) «La forma de las cadenas»: la voz, los versos en pantalla
 *                y música (sin la intérprete);
 *   3. "videos"  (desde 3:26) los videos en lengua de señas del público, con música;
 *   4. "escrita" (después)    los versos escritos del público, leídos por la voz del
 *                dispositivo, con música.
 * Los momentos 3 y 4 comparten el final del ciclo (ver components/Obra.jsx).
 */

export const TITULO = 'La forma de las cadenas';
export const CICLO_S = 300;
/** El video de la intérprete en LSU (lsu.mp4, «Mi bandera Maxi»). */
export const DURACION_LSU_S = 126.1;
export const FIN_LSU_S = Math.ceil(DURACION_LSU_S);
/** La voz de «La forma de las cadenas», después de un segundo de silencio. */
export const DURACION_VOZ_S = 76;
export const INICIO_FORMA_S = FIN_LSU_S + 1;
export const FIN_FORMA_S = INICIO_FORMA_S + DURACION_VOZ_S;
/** La poesía colectiva (videos y versos escritos), dos segundos después de la voz. */
export const INICIO_COLECTIVA_S = FIN_FORMA_S + 2;
/** Si hay versos escritos, los videos del público se cortan acá para dejarles tiempo. */
export const LIMITE_VIDEOS_S = 250;

/**
 * Cada verso en la grabación: `t`, cuándo empieza a decirse, y `fin`, cuándo termina
 * (segundos). Medido sobre voz.m4a con la envolvente de volumen en ventanas de 20 ms:
 * el inicio es la primera ventana con voz después de la pausa; el fin, la última antes
 * de la pausa siguiente.
 */
/** El texto en imprenta aparece un poco antes que la voz, como un subtítulo. */
export const ADELANTO_S = 0.15;
export const VERSOS = [
  { t: 1.40, fin: 2.96, texto: 'El mundo es un cuadriculado de cadenas,' },
  { t: 4.06, fin: 6.42, texto: 'vivimos saltando entre ellas como si quemaran.' },
  { t: 7.26, fin: 9.92, texto: 'Nuestros pies descansan en los cuadrados de concreto,' },
  { t: 11.06, fin: 13.74, texto: 'somos niños tristes que juegan a la rayuela.' },
  { t: 14.12, fin: 16.58, texto: 'En la escuela nos enseñan que se mira con los ojos' },
  { t: 17.74, fin: 20.30, texto: 'y que se habla con la boca y con los pies se camina,' },
  { t: 20.36, fin: 22.74, texto: 'que con las manos se escribe y que es en verso la poesía' },
  { t: 23.12, fin: 29.02, texto: 'y que la escriben los poetas porque saben escribir.' },
  { t: 30.00, fin: 33.02, texto: 'Escribamos entonces, que es nuestro deber decir,' },
  { t: 33.02, fin: 35.72, texto: 'Que se mira con las manos y se escribe con la boca,' },
  { t: 35.92, fin: 39.20, texto: 'y que se dice poesía sin letras y sin versear.' },
  { t: 40.08, fin: 42.42, texto: 'Y si querés caminar algún día sin cadenas,' },
  { t: 42.84, fin: 44.54, texto: 'entendé que hay mil maneras de aprender a caminar,' },
  { t: 44.64, fin: 48.94, texto: 'de cojer, de jugar, de comer y de abrazar.' },
  { t: 49.06, fin: 53.36, texto: 'Que con ser un puente basta y si no hay manos que tender' },
  { t: 53.50, fin: 55.56, texto: 'se tenderán nuestros cuerpos deformes sobre las cadenas' },
  { t: 55.64, fin: 59.16, texto: 'y se habrán vuelto de agua y oxidaremos el hierro.' },
  { t: 59.30, fin: 61.44, texto: 'Hasta inundar los palacios de un líquido' },
  { t: 61.44, fin: 64.24, texto: 'incómodo, sucio, indeseable' },
  { t: 64.36, fin: 66.28, texto: 'y mojar los zapatos' },
  { t: 66.32, fin: 68.44, texto: 'de sanos y completos ejecutivos alienados' },
  { t: 68.50, fin: 69.88, texto: 'que tendrán pánico' },
  { t: 70.06, fin: 71.96, texto: 'otra vez y como siempre,' },
  { t: 72.42, fin: 75.22, texto: 'de ser padres de un niño que no aprenda a escribir.' },
];

/** Segundos transcurridos del ciclo actual, según la hora local del dispositivo. */
export function faseDelCiclo(ms = Date.now()) {
  const local = ms / 1000 - new Date(ms).getTimezoneOffset() * 60;
  return ((local % CICLO_S) + CICLO_S) % CICLO_S;
}

/** Momento 1: la intérprete en lengua de señas. */
export const enLsu = (fase) => fase < FIN_LSU_S;

/** Momento 2: la voz de «La forma de las cadenas». */
export const enLectura = (fase) => fase >= INICIO_FORMA_S && fase < FIN_FORMA_S;

/** Momentos 3 y 4: la poesía colectiva. */
export const enColectiva = (fase) => fase >= INICIO_COLECTIVA_S;

/** Segundos transcurridos de la grabación de «La forma de las cadenas» (negativo antes de empezar). */
export const faseDeLectura = (fase) => fase - INICIO_FORMA_S;

/**
 * Verso que suena en ese momento de la lectura: { indice, progreso } (progreso de 0 a 1,
 * cuánto del verso ya se dijo). Antes del primer verso o fuera de la lectura, indice -1.
 */
export function versoEn(fase) {
  if (!enLectura(fase)) return { indice: -1, progreso: 0 };
  return versoEnGrabacion(faseDeLectura(fase));
}

/**
 * Verso en un punto de la grabación (segundos desde que empieza la voz). El progreso
 * (lo que ya se escribió en cursiva) avanza mientras el verso se dice y se completa
 * cuando termina de decirse, no cuando empieza el siguiente.
 */
export function versoEnGrabacion(t) {
  const conAdelanto = t + ADELANTO_S;
  let indice = -1;
  for (let i = 0; i < VERSOS.length && VERSOS[i].t <= conAdelanto; i++) indice = i;
  if (indice < 0) return { indice, progreso: 0 };
  const { t: inicio, fin } = VERSOS[indice];
  return { indice, progreso: Math.max(0, Math.min(1, (t - inicio) / (fin - inicio))) };
}

/** Fecha de la próxima lectura de «La forma de las cadenas» (si hay una en curso, la siguiente). */
export function proximaLectura(ms = Date.now()) {
  const falta = (INICIO_FORMA_S - faseDelCiclo(ms) + CICLO_S) % CICLO_S || CICLO_S;
  return new Date(ms + falta * 1000);
}

/** "18:03" */
export const horaCorta = (fecha) =>
  fecha.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false });
