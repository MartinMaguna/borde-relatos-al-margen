/**
 * «La forma de las cadenas»: texto, tiempos de la voz y reloj de la obra.
 *
 * La obra no tiene servidor de tiempo: cada pantalla mira su propio reloj.
 * El ciclo dura 3 minutos y arranca en los minutos múltiplos de 3 de la hora
 * local (18:00:00, 18:03:00…). Los primeros 76 s de cada ciclo se lee el poema.
 */

export const TITULO = 'La forma de las cadenas';
export const CICLO_S = 180;
export const DURACION_VOZ_S = 76;
/** El video de la intérprete (LSU) dura menos que la voz: al terminar, queda en su último cuadro. */
export const DURACION_LSU_S = 48;

/** Inicio de cada verso en la grabación (segundos), medido sobre La_forma_de_las_cadenas.m4a. */
export const VERSOS = [
  { t: 1.4, texto: 'El mundo es un cuadriculado de cadenas,' },
  { t: 5.0, texto: 'vivimos saltando entre ellas como si quemaran.' },
  { t: 8.3, texto: 'Nuestros pies descansan en los cuadrados de concreto,' },
  { t: 12.7, texto: 'somos niños tristes que juegan a la rayuela.' },
  { t: 15.8, texto: 'En la escuela nos enseñan que se mira con los ojos' },
  { t: 19.9, texto: 'y que se habla con la boca y con los pies se camina,' },
  { t: 23.6, texto: 'que con las manos se escribe y que es en verso la poesía' },
  { t: 27.0, texto: 'y que la escriben los poetas porque saben escribir.' },
  { t: 31.3, texto: 'Escribamos entonces, que es nuestro deber decir,' },
  { t: 34.5, texto: 'Que se mira con las manos y se escribe con la boca,' },
  { t: 38.0, texto: 'y que se dice poesía sin letras y sin versear.' },
  { t: 41.5, texto: 'Y si querés caminar algún día sin cadenas,' },
  { t: 44.3, texto: 'entendé que hay mil maneras de aprender a caminar,' },
  { t: 47.3, texto: 'de cojer, de jugar, de comer y de abrazar.' },
  { t: 50.0, texto: 'Que con ser un puente basta y si no hay manos que tender' },
  { t: 53.9, texto: 'se tenderán nuestros cuerpos deformes sobre las cadenas' },
  { t: 57.2, texto: 'y se habrán vuelto de agua y oxidaremos el hierro.' },
  { t: 60.6, texto: 'Hasta inundar los palacios de un líquido' },
  { t: 63.0, texto: 'incómodo, sucio, indeseable' },
  { t: 64.8, texto: 'y mojar los zapatos' },
  { t: 66.0, texto: 'de sanos y completos ejecutivos alienados' },
  { t: 68.3, texto: 'que tendrán pánico' },
  { t: 69.4, texto: 'otra vez y como siempre,' },
  { t: 71.5, texto: 'de ser padres de un niño que no aprenda a escribir.' },
];


/** Segundos transcurridos del ciclo actual, según la hora local del dispositivo. */
export function faseDelCiclo(ms = Date.now()) {
  const local = ms / 1000 - new Date(ms).getTimezoneOffset() * 60;
  return ((local % CICLO_S) + CICLO_S) % CICLO_S;
}

export const enLectura = (fase) => fase < DURACION_VOZ_S;

/**
 * Verso que suena en ese momento de la lectura: { indice, progreso } (progreso de 0 a 1,
 * cuánto del verso ya se dijo). Antes del primer verso o fuera de la lectura, indice -1.
 */
export function versoEn(fase) {
  if (!enLectura(fase)) return { indice: -1, progreso: 0 };
  let indice = -1;
  for (let i = 0; i < VERSOS.length && VERSOS[i].t <= fase; i++) indice = i;
  if (indice < 0) return { indice, progreso: 0 };
  const inicio = VERSOS[indice].t;
  const fin = VERSOS[indice + 1]?.t ?? Math.min(inicio + 4, DURACION_VOZ_S);
  return { indice, progreso: Math.min(1, (fase - inicio) / (fin - inicio)) };
}

/** Fecha de la próxima lectura (si hay una en curso, la siguiente). */
export function proximaLectura(ms = Date.now()) {
  return new Date(ms + (CICLO_S - faseDelCiclo(ms)) * 1000);
}

/** "18:03" */
export const horaCorta = (fecha) =>
  fecha.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false });
