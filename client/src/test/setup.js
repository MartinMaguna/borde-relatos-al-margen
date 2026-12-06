import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { resetRouteFocus } from '../a11y/hooks.js';

// La obra (/obra, /sala) carga aparte hydra + p5 (WebGL y canvas), el sonido y el QR:
// en jsdom no existen. Se reemplazan en todos los tests; obra.test.jsx los redefine para
// verificar el sonido. Las capas reales se prueban en navegador.
vi.mock('../obra/cargar.js', () => ({
  cargarMotor: async () => ({
    iniciarMotor: async () => ({ conHydra: false, pausar() {}, reanudar() {}, redibujar() {}, destruir() {} }),
  }),
  cargarSonido: async () => ({
    Sonido: class {
      iniciar = async () => false;
      actualizar() {}
      decir() {
        return null;
      }
      detener() {}
      destruir() {}
      sonando = false;
    },
  }),
  cargarQr: async () => ({ default: { toString: async () => '<svg xmlns="http://www.w3.org/2000/svg"/>' } }),
}));

// jsdom no implementa showModal()/close() de <dialog>: reemplazo mínimo para los tests.
// El comportamiento modal real (foco atrapado, fondo inerte) se verifica en navegador.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetRouteFocus();
});
