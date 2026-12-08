import { useDocumentTitle } from '../a11y/hooks.js';
import Obra from '../components/Obra.jsx';
import { TITULO } from '../obra/poema.js';
import { useTemaClaro } from '../obra/useVersos.js';

/**
 * /monitor: segunda pantalla del museo, sin sonido (el sonido sale de /sala).
 * La obra a la izquierda; el muro «Escribamos entonces» (versos y QR) a la derecha.
 */
export default function MonitorPage() {
  useTemaClaro();
  useDocumentTitle(`${TITULO} · Monitor`);
  return <Obra modo="monitor" />;
}
