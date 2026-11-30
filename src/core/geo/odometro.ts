interface Tramo {
  readonly t: number;
  readonly distanciaM: number;
  readonly velocidadMs: number;
  readonly activo: boolean;
}

const HISTORIAL = 20;

/**
 * Distancia recorrida integrando v · dt (trapecios) entre lecturas GPS, solo
 * mientras se releva: quieto, la deriva del GPS sumaría metros falsos. Es más
 * precisa que la distancia entre posiciones GPS para agrupar dentro de una
 * pasada (docs/algoritmos.md, sección 6).
 */
export class Odometro {
  private readonly tramos: Tramo[] = [];

  constructor(private readonly extrapolacionMaximaS: number) {}

  get distanciaM(): number {
    return this.tramos[this.tramos.length - 1]?.distanciaM ?? 0;
  }

  actualizar(t: number, velocidadMs: number | null, activo: boolean): void {
    const v = activo ? Math.max(0, velocidadMs ?? 0) : 0;
    const anterior = this.tramos[this.tramos.length - 1];
    if (anterior && t <= anterior.t) return;
    let distancia = anterior?.distanciaM ?? 0;
    if (anterior && anterior.activo && activo)
      distancia += ((anterior.velocidadMs + v) / 2) * ((t - anterior.t) / 1000);
    this.tramos.push({ t, distanciaM: distancia, velocidadMs: v, activo });
    if (this.tramos.length > HISTORIAL) this.tramos.shift();
  }

  /** Distancia en un instante cualquiera: interpola entre lecturas o extrapola tras la última. */
  distanciaEn(t: number): number {
    const ultimo = this.tramos[this.tramos.length - 1];
    if (!ultimo) return 0;
    if (t >= ultimo.t) {
      if (!ultimo.activo) return ultimo.distanciaM;
      const dt = Math.min(t - ultimo.t, this.extrapolacionMaximaS * 1000) / 1000;
      return ultimo.distanciaM + ultimo.velocidadMs * dt;
    }
    const i = this.tramos.findIndex((x) => x.t > t);
    const b = this.tramos[i] as Tramo;
    const a = this.tramos[i - 1];
    if (!a) return b.distanciaM;
    return a.distanciaM + ((b.distanciaM - a.distanciaM) * (t - a.t)) / (b.t - a.t);
  }
}
