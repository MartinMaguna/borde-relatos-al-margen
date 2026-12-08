/**
 * «La forma de las cadenas»: texto, tiempos de la voz y reloj de la obra.
 *
 * La obra no tiene servidor de tiempo: cada pantalla mira su propio reloj.
 * El ciclo dura 5 minutos y arranca en los minutos múltiplos de 5 de la hora
 * local (18:00:00, 18:05:00…), en tres momentos:
 *   1. la poesía colectiva escrita, leída por la voz del dispositivo;
 *   2. los videos en lengua de señas que envía el público, con música;
 *   3. «La forma de las cadenas»: los últimos 76 s del ciclo (voz, versos e intérprete).
 * Los momentos 1 y 2 comparten el tiempo antes de la lectura (ver components/Obra.jsx).
 */

export const TITULO = 'La forma de las cadenas';
export const CICLO_S = 300;
export const DURACION_VOZ_S = 76;
/** El video de la intérprete (LSU) dura menos que la voz: al terminar, queda en su último cuadro. */
export const DURACION_LSU_S = 48;
/** «La forma de las cadenas» cierra el ciclo: empieza 76 s antes del final. */
export const INICIO_FORMA_S = CICLO_S - DURACION_VOZ_S;
/** Si hay videos, la lectura de la poesía escrita se corta acá para dejarles tiempo. */
export const LIMITE_ESCRITA_S = 150;

/**
 * Inicio de cada verso en la grabación (segundos). Medido sobre voz.m4a: son los
 * finales de las pausas de la voz (envolvente de volumen en ventanas de 0,1 s).
 */
export const VERSOS = [
  { t: 1.4, texto: 'El mundo es un cuadriculado de cadenas,' },
  { t: 3.9, texto: 'vivimos saltando entre ellas como si quemaran.' },
  { t: 7.4, texto: 'Nuestros pies descansan en los cuadrados de concreto,' },
  { t: 11.0, texto: 'somos niños tristes que juegan a la rayuela.' },
  { t: 13.8, texto: 'En la escuela nos enseñan que se mira con los ojos' },
  { t: 17.7, texto: 'y que se habla con la boca y con los pies se camina,' },
  { t: 20.4, texto: 'que con las manos se escribe y que es en verso la poesía' },
  { t: 23.4, texto: 'y que la escriben los poetas porque saben escribir.' },
  { t: 30.0, texto: 'Escribamos entonces, que es nuestro deber decir,' },
  { t: 33.1, texto: 'Que se mira con las manos y se escribe con la boca,' },
  { t: 36.1, texto: 'y que se dice poesía sin letras y sin versear.' },
  { t: 40.0, texto: 'Y si querés caminar algún día sin cadenas,' },
  { t: 42.7, texto: 'entendé que hay mil maneras de aprender a caminar,' },
  { t: 45.1, texto: 'de cojer, de jugar, de comer y de abrazar.' },
  { t: 48.8, texto: 'Que con ser un puente basta y si no hay manos que tender' },
  { t: 53.6, texto: 'se tenderán nuestros cuerpos deformes sobre las cadenas' },
  { t: 55.9, texto: 'y se habrán vuelto de agua y oxidaremos el hierro.' },
  { t: 59.3, texto: 'Hasta inundar los palacios de un líquido' },
  { t: 61.7, texto: 'incómodo, sucio, indeseable' },
  { t: 64.1, texto: 'y mojar los zapatos' },
  { t: 66.3, texto: 'de sanos y completos ejecutivos alienados' },
  { t: 68.7, texto: 'que tendrán pánico' },
  { t: 70.1, texto: 'otra vez y como siempre,' },
  { t: 72.4, texto: 'de ser padres de un niño que no aprenda a escribir.' },
];

/** Segundos transcurridos del ciclo actual, según la hora local del dispositivo. */
export function faseDelCiclo(ms = Date.now()) {
  const local = ms / 1000 - new Date(ms).getTimezoneOffset() * 60;
  return ((local % CICLO_S) + CICLO_S) % CICLO_S;
}

export const enLectura = (fase) => fase >= INICIO_FORMA_S;

/** Segundos transcurridos de la grabación de «La forma de las cadenas» (negativo antes de empezar). */
export const faseDeLectura = (fase) => fase - INICIO_FORMA_S;

/**
 * Verso que suena en ese momento de la lectura: { indice, progreso } (progreso de 0 a 1,
 * cuánto del verso ya se dijo). Antes del primer verso o fuera de la lectura, indice -1.
 */
export function versoEn(fase) {
  if (!enLectura(fase)) return { indice: -1, progreso: 0 };
  const t = faseDeLectura(fase);
  let indice = -1;
  for (let i = 0; i < VERSOS.length && VERSOS[i].t <= t; i++) indice = i;
  if (indice < 0) return { indice, progreso: 0 };
  const inicio = VERSOS[indice].t;
  const fin = VERSOS[indice + 1]?.t ?? Math.min(inicio + 4, DURACION_VOZ_S);
  return { indice, progreso: Math.min(1, (t - inicio) / (fin - inicio)) };
}

/** Fecha de la próxima lectura de «La forma de las cadenas» (si hay una en curso, la siguiente). */
export function proximaLectura(ms = Date.now()) {
  const falta = (INICIO_FORMA_S - faseDelCiclo(ms) + CICLO_S) % CICLO_S || CICLO_S;
  return new Date(ms + falta * 1000);
}

/** "18:03" */
export const horaCorta = (fecha) =>
  fecha.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false });
