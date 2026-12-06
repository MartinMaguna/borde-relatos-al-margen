import { useSearchParams } from 'react-router';
import { useDocumentTitle } from '../a11y/hooks.js';
import Obra from '../components/Obra.jsx';
import { TITULO } from '../obra/poema.js';
import { useTemaClaro } from '../obra/useVersos.js';

/**
 * Pieza 1 · «La forma de las cadenas» como página suelta (sin cabecera ni pie del sitio).
 * /obra?sala=1: la pantalla del museo (muro de versos, QR y sonido que arranca solo).
 */
export default function ObraPage() {
  const [params] = useSearchParams();
  const sala = params.get('sala') === '1';
  useTemaClaro();
  useDocumentTitle(sala ? `${TITULO} · Sala` : TITULO);
  return <Obra modo={sala ? 'sala' : 'pagina'} />;
}
