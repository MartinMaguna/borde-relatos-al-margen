/**
 * Pantalla de inicio: está escrita en index.html para que se vea al instante,
 * antes de que llegue el código. Se va cuando la primera vista ya tiene sus datos.
 */
export function quitarInicio(router, el = document.getElementById('inicio')) {
  if (!el) return;
  const irse = () => {
    // Un respiro para que la vista ya esté dibujada debajo cuando empieza a desvanecerse.
    // Con setTimeout y no requestAnimationFrame: así también se va en una pestaña de fondo.
    setTimeout(() => {
      el.classList.add('inicio--fin');
      setTimeout(() => el.remove(), 350); // un poco más que la transición de index.html
    }, 50);
  };
  if (router.state.initialized) return irse();
  const dejar = router.subscribe((state) => {
    if (!state.initialized) return;
    dejar();
    irse();
  });
}

/**
 * Tras una publicación nueva del sitio, una pestaña vieja puede pedir un archivo
 * que ya no existe: se recarga la página (como mucho una vez por minuto).
 */
export function recargarSiFaltaCodigo() {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const antes = Number(sessionStorage.getItem('recarga') ?? 0);
      if (Date.now() - antes < 60_000) return;
      sessionStorage.setItem('recarga', String(Date.now()));
    } catch {
      return; // sin almacenamiento no se puede evitar un bucle: se muestra el error
    }
    event.preventDefault();
    window.location.reload();
  });
}
