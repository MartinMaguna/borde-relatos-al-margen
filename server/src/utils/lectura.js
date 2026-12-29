import { createHash } from 'node:crypto';
import { questionsOf, resolveApplicationForm } from './applicationForm.js';

/**
 * El texto de una publicación, en el orden de la página, para escucharlo.
 *
 * Se arma en segmentos cortos: cada uno es un audio (así ninguno pasa el límite
 * de Vercel) y un punto al que se puede saltar. El `id` depende del texto: si se
 * edita un párrafo, solo ese segmento necesita un audio nuevo.
 */
export const CATEGORIAS_CON_LECTURA = ['talleres', 'convocatorias'];
export const VOZ = {
  modelo: 'google/gemini-3.8-flash-tts',
  voz: 'Sulafat', // cálida
  estilo:
    'Leé con voz cálida, cercana y serena, en español rioplatense de Uruguay (voseo, «y» y «ll» rioplatenses). Ritmo tranquilo, con pausas naturales entre frases, como quien le lee a otra persona.',
};
const MAX_SEGMENTO = 600; // ≈ 40 s de voz

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
const limpiar = (t) => t.replace(/\s+/g, ' ').trim();
/** Cierra la frase con un punto si no termina en signo, para que la voz haga la pausa. */
const frase = (t) => (t && !/[.!?…:;]$/.test(t) ? `${t}.` : t);

/** HTML del cuerpo → [{ titulo, parrafos }], un apartado por cada título. */
export function apartadosDe(html = '') {
  const apartados = [{ titulo: null, parrafos: [] }];
  const texto = (s) =>
    limpiar(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENTIDADES[e]));
  for (const bloque of (html ?? '').split(/(?=<h[1-6][\s>])|(?<=<\/h[1-6]>)|<\/(?:p|li|blockquote|tr|figcaption)>/i)) {
    const t = texto(bloque);
    if (!t) continue;
    if (/^\s*<h[1-6][\s>]/i.test(bloque)) apartados.push({ titulo: t, parrafos: [] });
    else apartados.at(-1).parrafos.push(t);
  }
  return apartados.filter((a) => a.titulo || a.parrafos.length);
}

const fecha = (d) => new Intl.DateTimeFormat('es-UY', { dateStyle: 'long', timeZone: 'America/Montevideo' }).format(new Date(d));
const ESTADO = { proxima: 'todavía no abrió', abierta: 'abierta', cerrada: 'cerrada' };

function apartadoFechas(post) {
  if (!post.callStatus) return [];
  const cual = post.category === 'talleres' ? 'Inscripción' : 'Convocatoria';
  return [
    {
      titulo: null,
      parrafos: [
        `${cual} ${ESTADO[post.callStatus]}`,
        ...(post.opensAt ? [`Apertura: ${fecha(post.opensAt)}`] : []),
        ...(post.deadline ? [`Cierre: ${fecha(post.deadline)}`] : []),
      ],
    },
  ];
}

function pregunta(item) {
  // Las listas largas (departamentos) no se leen enteras: se eligen en el formulario.
  const opciones = item.options.length > 0 && item.options.length <= 8 ? [`Opciones: ${item.options.join('; ')}`] : [];
  const contacto = item.type === 'contact' ? ['Correo electrónico o número de teléfono'] : [];
  return [`${item.label}${item.required ? '' : ' (opcional)'}`, ...(item.hint ? [item.hint] : []), ...contacto, ...opciones];
}

function apartadosFormulario(post) {
  if (!post.acceptsApplications || post.callStatus !== 'abierta') return [];
  const form = resolveApplicationForm(post.applicationForm);
  const cantidad = questionsOf(form).length;
  const apartados = [{ titulo: 'Postulate', parrafos: [form.intro, `El formulario está al final de la página y tiene ${cantidad} preguntas`].filter(Boolean) }];
  for (const item of form.items) {
    if (item.type === 'section') apartados.push({ titulo: item.label, parrafos: item.hint ? [item.hint] : [] });
    else apartados.at(-1).parrafos.push(...pregunta(item));
  }
  const confirmar = [form.privacyText, `Para enviar, marcá la casilla: ${form.consentText}`, 'Después, el botón «Enviar postulación»'].filter(Boolean);
  apartados.push({ titulo: null, parrafos: confirmar });
  return apartados;
}

/** Junta frases en trozos de hasta `max` caracteres, sin cortar palabras. */
function trozos(frases, max) {
  const salida = [];
  let actual = '';
  const sumar = (f) => {
    if (actual && actual.length + f.length + 1 > max) {
      salida.push(actual);
      actual = '';
    }
    actual = actual ? `${actual} ${f}` : f;
  };
  for (const f of frases) {
    if (f.length <= max) sumar(f);
    else {
      // Un párrafo largo se parte por oraciones; una oración larguísima, por palabras.
      for (const o of f.split(/(?<=[.!?…])\s+/)) (o.length <= max ? [o] : o.match(new RegExp(`.{1,${max}}(?:\\s|$)|\\S{${max}}`, 'g'))).forEach((x) => sumar(x.trim()));
    }
  }
  if (actual) salida.push(actual);
  return salida;
}

export const idSegmento = (texto) =>
  createHash('sha256').update([VOZ.modelo, VOZ.voz, VOZ.estilo, texto].join('\n')).digest('hex').slice(0, 24);

/** Segmentos de lectura de una publicación: [{ id, texto }]. */
export function segmentosDe(post) {
  const apartados = [
    { titulo: post.title, parrafos: [`Por ${post.author}`] },
    ...(post.highlightHtml ? [{ titulo: 'Información destacada', parrafos: apartadosDe(post.highlightHtml).flatMap((a) => [a.titulo, ...a.parrafos].filter(Boolean)) }] : []),
    ...apartadoFechas(post),
    ...apartadosDe(post.bodyHtml),
    ...apartadosFormulario(post),
  ];
  return apartados.flatMap((a) => trozos([a.titulo, ...a.parrafos].filter(Boolean).map((t) => frase(limpiar(t))), MAX_SEGMENTO)).map((texto) => ({ id: idSegmento(texto), texto }));
}
