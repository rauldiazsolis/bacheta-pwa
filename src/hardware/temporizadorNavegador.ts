import type { Temporizador } from '../core/puertos/temporizador';

export const temporizadorNavegador: Temporizador = {
  programar(retrasoMs, accion) {
    const id = setTimeout(accion, retrasoMs);
    return () => clearTimeout(id);
  },
};
