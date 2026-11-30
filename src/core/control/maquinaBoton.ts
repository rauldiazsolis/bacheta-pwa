import type { Cancelar } from '../puertos/comunes';
import type { Temporizador } from '../puertos/temporizador';

export type AccionBoton = 'clic' | 'doble-clic' | 'mantener';

export interface OpcionesBoton {
  /** Si es false, el clic sale al soltar, sin esperar un posible segundo clic. */
  readonly dobleClic: boolean;
  readonly dobleClicMs: number;
  readonly mantenerMs: number;
  /** false para controles que no mandan «soltar»: cada pulsación es un clic. */
  readonly emiteSoltar: boolean;
}

type Estado =
  | { readonly tipo: 'reposo' }
  | { readonly tipo: 'pulsado'; readonly t0: number; readonly cancelar: Cancelar; readonly segundo: boolean }
  | { readonly tipo: 'esperando-segundo'; readonly t0: number; readonly cancelar: Cancelar }
  | { readonly tipo: 'ignorar-hasta-soltar' };

/**
 * Máquina de estados de un botón (docs/algoritmos.md, sección 4):
 *  - 1 clic: pulsar + soltar (y, con doble clic habilitado, ningún otro pulsar
 *    en `dobleClicMs` desde que se soltó);
 *  - 2 clics: segundo pulsar dentro de `dobleClicMs`;
 *  - mantener: pulsado ≥ `mantenerMs` (sale en ese momento; el soltar se ignora);
 *  - las repeticiones automáticas del teclado se ignoran.
 * La acción informa el instante de la primera pulsación (`t0`), que es el que
 * sirve para ubicar la marca.
 */
export class MaquinaBoton {
  private estado: Estado = { tipo: 'reposo' };

  constructor(
    private readonly opciones: OpcionesBoton,
    private readonly temporizador: Temporizador,
    private readonly alAccionar: (accion: AccionBoton, t0: number) => void,
  ) {}

  pulsar(t: number, repeticion = false): void {
    if (repeticion) return;
    if (!this.opciones.emiteSoltar) {
      this.alAccionar('clic', t);
      return;
    }
    const e = this.estado;
    if (e.tipo === 'reposo') {
      this.estado = { tipo: 'pulsado', t0: t, segundo: false, cancelar: this.programarMantener(t) };
    } else if (e.tipo === 'esperando-segundo') {
      e.cancelar();
      this.estado = { tipo: 'pulsado', t0: e.t0, segundo: true, cancelar: this.programarMantener(e.t0) };
    } else if (e.tipo === 'pulsado') {
      // Llegó otro «pulsar» sin «soltar» (evento perdido): se cuenta la pulsación anterior.
      e.cancelar();
      this.estado = { tipo: 'reposo' };
      this.alAccionar(e.segundo ? 'doble-clic' : 'clic', e.t0);
      this.pulsar(t);
    }
  }

  soltar(): void {
    const e = this.estado;
    if (e.tipo === 'ignorar-hasta-soltar') {
      this.estado = { tipo: 'reposo' };
      return;
    }
    if (e.tipo !== 'pulsado') return;
    e.cancelar();
    if (e.segundo) {
      this.estado = { tipo: 'reposo' };
      this.alAccionar('doble-clic', e.t0);
    } else if (this.opciones.dobleClic) {
      const cancelar = this.temporizador.programar(this.opciones.dobleClicMs, () => {
        this.estado = { tipo: 'reposo' };
        this.alAccionar('clic', e.t0);
      });
      this.estado = { tipo: 'esperando-segundo', t0: e.t0, cancelar };
    } else {
      this.estado = { tipo: 'reposo' };
      this.alAccionar('clic', e.t0);
    }
  }

  /** Cancela cualquier espera sin emitir nada. */
  reiniciar(): void {
    const e = this.estado;
    if (e.tipo === 'pulsado' || e.tipo === 'esperando-segundo') e.cancelar();
    this.estado = { tipo: 'reposo' };
  }

  private programarMantener(t0: number): Cancelar {
    return this.temporizador.programar(this.opciones.mantenerMs, () => {
      this.estado = { tipo: 'ignorar-hasta-soltar' };
      this.alAccionar('mantener', t0);
    });
  }
}
