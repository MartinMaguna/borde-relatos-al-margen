import { useDocumentTitle } from '../a11y/hooks.js';
import Obra from '../components/Obra.jsx';
import { TITULO } from '../obra/poema.js';
import { useTemaClaro } from '../obra/useVersos.js';

/**
 * /sala: la pantalla del museo con el sonido. Pantalla completa, sin el encabezado
 * del sitio: la obra sola, centrada. El muro de versos va en /monitor.
 */
export default function SalaPage() {
  useTemaClaro();
  useDocumentTitle(`${TITULO} · Sala`);
  return <Obra modo="sala" />;
}
