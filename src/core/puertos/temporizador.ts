import type { Cancelar } from './comunes';

/**
 * Programa acciones a futuro. Inyectado para que la máquina de los botones
 * (que espera 400 / 800 ms) sea determinista en los tests y en la reproducción.
 */
export interface Temporizador {
  programar(retrasoMs: number, accion: () => void): Cancelar;
}
