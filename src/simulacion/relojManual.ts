import type { Cancelar } from '../core/puertos/comunes';
import type { RelojControlable } from '../core/puertos/reloj';

interface Programada {
  readonly vence: number;
  readonly orden: number;
  readonly accion: () => void;
}

/**
 * Reloj y temporizador manuales. `avanzarHasta` ejecuta las acciones vencidas
 * en orden de vencimiento (y de programación, si vencen juntas), poniendo el
 * reloj en el instante de cada una antes de ejecutarla.
 */
export class RelojManual implements RelojControlable {
  private t: number;
  private orden = 0;
  private pendientes: Programada[] = [];

  constructor(
    inicioMs = 0,
    private readonly fechaHoraInicioMs = 0,
  ) {
    this.t = inicioMs;
  }

  ahoraMs(): number {
    return this.t;
  }

  fechaHoraMs(): number {
    return this.fechaHoraInicioMs + this.t;
  }

  programar(retrasoMs: number, accion: () => void): Cancelar {
    const programada: Programada = { vence: this.t + Math.max(0, retrasoMs), orden: this.orden++, accion };
    this.pendientes.push(programada);
    return () => {
      this.pendientes = this.pendientes.filter((p) => p !== programada);
    };
  }

  avanzarHasta(t: number): void {
    if (t < this.t) throw new RangeError(`El reloj no puede retroceder (${this.t} → ${t})`);
    for (;;) {
      const siguiente = this.proxima();
      if (!siguiente || siguiente.vence > t) break;
      this.pendientes = this.pendientes.filter((p) => p !== siguiente);
      this.t = siguiente.vence;
      siguiente.accion();
    }
    this.t = t;
  }

  avanzar(ms: number): void {
    this.avanzarHasta(this.t + ms);
  }

  /** Cantidad de acciones programadas todavía sin ejecutar. */
  get programadas(): number {
    return this.pendientes.length;
  }

  private proxima(): Programada | undefined {
    let mejor: Programada | undefined;
    for (const p of this.pendientes) {
      if (!mejor || p.vence < mejor.vence || (p.vence === mejor.vence && p.orden < mejor.orden)) mejor = p;
    }
    return mejor;
  }
}
