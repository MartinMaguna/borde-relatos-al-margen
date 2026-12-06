/**
 * Cargas diferidas de la obra (cada una en su propio archivo del build):
 * las capas generativas (hydra + p5), el sonido de la sala y el generador de QR.
 * Están juntas acá para que la página las importe de un solo lugar (y los tests las reemplacen).
 */
export const cargarMotor = () => import('./motor.js');
export const cargarSonido = () => import('./sonido.js');
export const cargarQr = () => import('qrcode');
