import { useDocumentTitle } from '../a11y/hooks.js';
import Obra from '../components/Obra.jsx';
import { useTemaClaro } from '../obra/useVersos.js';

/**
 * /obra: «La forma de las cadenas» dentro del sitio (con su encabezado), bajo
 * «Presentación del Laboratorio: Cuerpo, relato y poesía». Sin entrada en el menú:
 * se llega por el QR de la pared. Tema claro, como la invitación.
 */
export default function ObraPage() {
  useTemaClaro();
  useDocumentTitle('Cuerpo, relato y poesía');
  return <Obra modo="pagina" />;
}
