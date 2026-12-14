import { useEffect, useRef, useState } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { api } from '../../api/client.js';
import { useAnnounce } from '../../a11y/Announcer.jsx';
import { useDocumentTitle } from '../../a11y/hooks.js';
import ErrorSummary from '../../components/forms/ErrorSummary.jsx';
import { Fieldset, TextArea, TextField } from '../../components/forms/fields.jsx';
import { errorsByField, errorsFromApi } from '../../components/forms/errors.js';
import { CATEGORY_BY_SLUG } from '../../lib/site.js';
import { orderedCategories } from '../../lib/siteSettings.js';

/**
 * Textos y ajustes del sitio que no pertenecen a una publicación:
 * - mensaje de cada sección cuando no tiene publicaciones;
 * - enlaces de Instagram y YouTube del pie (sin enlace, el ícono no se muestra);
 * - orden de las secciones en el menú y en la portada, y cuáles están habilitadas
 *   (cada sección puede quedar fuera del menú, de la portada o de los dos).
 *
 * El orden se cambia con "Subir" / "Bajar" (funciona con teclado y lector de
 * pantalla, a diferencia de arrastrar): el foco sigue a la sección movida y
 * el cambio se anuncia. Al guardar, la vista se queda y confirma.
 */
export default function SiteTextsPage() {
  const { settings } = useLoaderData();
  const announce = useAnnounce();
  const revalidator = useRevalidator();
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState(() => orderedCategories(settings.sectionOrder).map((c) => c.slug));
  // Secciones fuera del menú y fuera de la portada (por separado).
  const [hidden, setHidden] = useState(() => new Set(settings.hiddenSections ?? []));
  const [homeHidden, setHomeHidden] = useState(() => new Set(settings.homeHiddenSections ?? []));
  const pendingFocus = useRef(null);
  const fieldErrors = errorsByField(errors);
  useDocumentTitle(`${errors.length ? 'Error: ' : ''}Textos del sitio · Panel`);

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (!target) return;
    // Si el botón usado ya no está (la sección quedó primera o última), el foco va al otro.
    (document.getElementById(`orden-${target.slug}-${target.dir}`) ??
      document.getElementById(`orden-${target.slug}-${target.dir === 'subir' ? 'bajar' : 'subir'}`))?.focus();
  }, [order]);

  function move(index, delta) {
    const next = [...order];
    const [slug] = next.splice(index, 1);
    next.splice(index + delta, 0, slug);
    pendingFocus.current = { slug, dir: delta < 0 ? 'subir' : 'bajar' };
    setOrder(next);
    announce(`${CATEGORY_BY_SLUG[slug].label} pasó al lugar ${index + delta + 1}. Guardá los cambios para aplicarlo.`);
  }

  function toggleMenu(slug) {
    const { label } = CATEGORY_BY_SLUG[slug];
    const next = new Set(hidden);
    if (next.has(slug)) next.delete(slug);
    else if (next.size === order.length - 1) {
      announce('Tiene que quedar al menos una sección en el menú.', { assertive: true });
      return;
    } else next.add(slug);
    setHidden(next);
    announce(`${label} ${next.has(slug) ? 'saldrá del menú' : 'volverá al menú'}. Guardá los cambios para aplicarlo.`);
  }

  function togglePortada(slug) {
    const { label } = CATEGORY_BY_SLUG[slug];
    const next = new Set(homeHidden);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    setHomeHidden(next);
    announce(`${label} ${next.has(slug) ? 'saldrá de la portada' : 'volverá a la portada'}. Guardá los cambios para aplicarlo.`);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSaved(null);
    const form = new FormData(event.currentTarget);
    const get = (name) => String(form.get(name) ?? '').trim();
    try {
      await api('/admin/settings', {
        method: 'PUT',
        body: {
          ...Object.fromEntries(order.map((slug) => [`${slug}Empty`, get(`${slug}Empty`)])),
          instagramUrl: get('instagramUrl'),
          youtubeUrl: get('youtubeUrl'),
          sectionOrder: order,
          hiddenSections: order.filter((slug) => hidden.has(slug)),
          homeHiddenSections: order.filter((slug) => homeHidden.has(slug)),
        },
      });
      setErrors([]);
      const message = 'Se guardaron los textos del sitio.';
      setSaved(message);
      // El foco queda en el botón: el aviso se lee por la región viva.
      announce(message);
      revalidator.revalidate();
    } catch (err) {
      setErrors(errorsFromApi(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="form-page">
      <h1 tabIndex={-1}>Textos del sitio</h1>
      <p className="lead">Mensajes, redes y orden de las secciones. No forman parte de ninguna publicación.</p>

      {saved && <p className="notice notice--success">{saved}</p>}
      <ErrorSummary errors={errors} />

      <form onSubmit={handleSubmit} noValidate className="form">
        <Fieldset
          legend="Mensaje cuando una sección no tiene publicaciones"
          hint="Se muestra en la portada y en la página de la sección. Si lo dejás vacío, se usa el texto de siempre (indicado debajo de cada campo)."
        >
          {orderedCategories(order).map((category) => (
            <TextArea
              key={category.slug}
              name={`${category.slug}Empty`}
              label={category.label}
              optional
              rows={2}
              maxLength={1000}
              hint={`Texto de siempre: «${settings.defaults.empty[category.slug]}»`}
              defaultValue={settings[`${category.slug}Empty`]}
              error={fieldErrors[`${category.slug}Empty`]}
            />
          ))}
          <p className="field__hint">
            <Link to="/convocatorias">Ver la página Convocatorias</Link>
          </p>
        </Fieldset>

        <Fieldset legend="Redes sociales" hint="Íconos al pie de todas las páginas. Si dejás un enlace vacío, ese ícono no se muestra.">
          <TextField
            name="instagramUrl"
            label="Instagram"
            type="url"
            optional
            spellCheck={false}
            hint="Dirección completa, por ejemplo https://www.instagram.com/relatosalmargen"
            defaultValue={settings.instagramUrl}
            error={fieldErrors.instagramUrl}
          />
          <TextField
            name="youtubeUrl"
            label="YouTube"
            type="url"
            optional
            spellCheck={false}
            hint="Dirección completa, por ejemplo https://www.youtube.com/@relatosalmargen"
            defaultValue={settings.youtubeUrl}
            error={fieldErrors.youtubeUrl}
          />
        </Fieldset>

        <Fieldset
          legend="Secciones: orden y cuáles se muestran"
          hint="Así aparecen en el menú y en la portada. Cada sección se puede sacar del menú, de la portada o de los dos (por ejemplo, de la portada mientras no tiene publicaciones). Sus páginas siguen abriendo por enlace directo. Inicio, Acerca y Contacto quedan fijos."
        >
          <ol className="section-order" id="campo-sectionOrder" tabIndex={-1}>
            {order.map((slug, i) => {
              const { label } = CATEGORY_BY_SLUG[slug];
              return (
                <li key={slug} className="section-order__item">
                  <span className="section-order__label">
                    {label}
                    {hidden.has(slug) && homeHidden.has(slug) && <span className="section-order__state"> (oculta)</span>}
                  </span>
                  <span className="section-order__visible">
                    <span className="checkbox">
                      <input id={`menu-${slug}`} type="checkbox" checked={!hidden.has(slug)} onChange={() => toggleMenu(slug)} />
                      <label htmlFor={`menu-${slug}`}>
                        <span className="visually-hidden">{label}:</span> En el menú
                      </label>
                    </span>
                    <span className="checkbox">
                      <input id={`portada-${slug}`} type="checkbox" checked={!homeHidden.has(slug)} onChange={() => togglePortada(slug)} />
                      <label htmlFor={`portada-${slug}`}>
                        <span className="visually-hidden">{label}:</span> En la portada
                      </label>
                    </span>
                  </span>
                  <span className="button-group">
                    {i > 0 && (
                      <button id={`orden-${slug}-subir`} type="button" className="button button--secondary button--small" onClick={() => move(i, -1)}>
                        Subir <span className="visually-hidden">{label}</span>
                      </button>
                    )}
                    {i < order.length - 1 && (
                      <button id={`orden-${slug}-bajar`} type="button" className="button button--secondary button--small" onClick={() => move(i, 1)}>
                        Bajar <span className="visually-hidden">{label}</span>
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          {fieldErrors.sectionOrder && (
            <p className="field__error">
              <span className="field__error-prefix">Error:</span> {fieldErrors.sectionOrder}
            </p>
          )}
        </Fieldset>

        <button type="submit" className="button">
          {submitting ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>
    </div>
  );
}
