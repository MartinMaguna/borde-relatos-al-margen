import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';

export const CONSULTA_MS = 5000;

/**
 * Una lista de la API al día para todas las pantallas. Vercel (serverless) no
 * mantiene conexiones abiertas, así que se consulta cada tanto, y solo mientras
 * la pestaña está visible.
 */
function useListado(ruta, intervalo) {
  const [versos, setVersos] = useState([]);
  const [cargado, setCargado] = useState(false);
  const [error, setError] = useState(null);
  const vivo = useRef(true);

  const consultar = useCallback(async () => {
    try {
      const { data } = await api(ruta);
      if (!vivo.current) return;
      setVersos(data);
      setError(null);
    } catch (err) {
      if (vivo.current && err.name !== 'AbortError') setError(err);
    } finally {
      if (vivo.current) setCargado(true);
    }
  }, [ruta]);

  useEffect(() => {
    vivo.current = true;
    let timer;
    const programar = (espera = intervalo) => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') return;
      timer = setTimeout(async () => {
        await consultar();
        programar();
      }, espera);
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') programar(0);
      else clearTimeout(timer);
    };
    programar(0);
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => {
      vivo.current = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [consultar, intervalo]);

  /** Suma un verso propio sin esperar a la próxima consulta. */
  const agregar = useCallback((verso) => {
    setVersos((actuales) => (actuales.some((v) => v.id === verso.id) ? actuales : [...actuales, verso]));
  }, []);

  return { versos, cargado, error, agregar };
}

/** Versos de «Escribamos entonces» (cada 5 s). */
export const useVersos = (intervalo = CONSULTA_MS) => useListado('/verses', intervalo);

/** Videos en lengua de señas aprobados (cada 30 s: cambian menos y solo los usa la obra). */
export function useVideos(intervalo = 30_000) {
  const { versos: videos } = useListado('/videos', intervalo);
  return videos;
}

/** Pone la página en tema claro (las obras no tienen tema oscuro) mientras está montada. */
export function useTemaClaro() {
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.tema = 'claro';
    return () => {
      delete raiz.dataset.tema;
    };
  }, []);
}
