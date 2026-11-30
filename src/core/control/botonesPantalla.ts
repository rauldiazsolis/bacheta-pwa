import type { Cancelar } from '../puertos/comunes';
import type { EventoTecla, FuenteTeclas, OpcionesTeclas } from '../puertos/teclas';
import { CODE_PANTALLA, TECLA_PANTALLA, type IdBoton } from './asignacion';

/**
 * Los botones en pantalla se presentan como una fuente de teclas más, para
 * que pasen por la misma máquina de estados que el control Bluetooth (y
 * queden en las grabaciones).
 */
export class CanalBotonesPantalla implements FuenteTeclas {
  private readonly oyentes = new Set<(e: EventoTecla) => void>();

  escuchar(alRecibir: (evento: EventoTecla) => void): Cancelar {
    this.oyentes.add(alRecibir);
    return () => this.oyentes.delete(alRecibir);
  }

  pulsar(boton: IdBoton, t: number): void {
    this.emitir({ t, tipo: 'pulsar', key: TECLA_PANTALLA[boton], code: CODE_PANTALLA, repeticion: false });
  }

  soltar(boton: IdBoton, t: number): void {
    this.emitir({ t, tipo: 'soltar', key: TECLA_PANTALLA[boton], code: CODE_PANTALLA, repeticion: false });
  }

  private emitir(e: EventoTecla): void {
    for (const oyente of this.oyentes) oyente(e);
  }
}

/** Une varias fuentes de teclas en una. */
export function combinarFuentesTeclas(...fuentes: readonly FuenteTeclas[]): FuenteTeclas {
  return {
    escuchar(alRecibir, opciones: OpcionesTeclas) {
      const cancelaciones = fuentes.map((f) => f.escuchar(alRecibir, opciones));
      return () => cancelaciones.forEach((c) => c());
    },
  };
}
