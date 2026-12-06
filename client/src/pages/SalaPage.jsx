import { useDocumentTitle } from '../a11y/hooks.js';
import Obra from '../components/Obra.jsx';
import { TITULO } from '../obra/poema.js';
import { useTemaClaro } from '../obra/useVersos.js';

/**
 * /sala: la pantalla del museo. Pantalla completa sin el encabezado del sitio:
 * la obra a la izquierda; el muro de versos y el QR a «Escribamos entonces» a la derecha.
 */
export default function SalaPage() {
  useTemaClaro();
  useDocumentTitle(`${TITULO} · Sala`);
  return <Obra modo="sala" />;
}
