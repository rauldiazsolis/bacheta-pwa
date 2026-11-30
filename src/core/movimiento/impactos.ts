import type { ParametrosImpactos } from '../perfiles/perfiles';

export interface Impacto {
  /** Instante del pico (ms). */
  readonly t: number;
  /** p = |a_v| − k · RMS en el pico (m/s²). */
  readonly pico: number;
  /** |a_v| en el pico (m/s²). */
  readonly aceleracion: number;
  /** RMS de la línea base usada (m/s²). */
  readonly lineaBase: number;
  /** Velocidad al momento del impacto (m/s), o null si no se conocía. */
  readonly velocidadMs: number | null;
  /** p / max(v, v_min) (1/s). */
  readonly severidad: number;
}

/** Severidad normalizada por velocidad, con piso para que no explote cuando v → 0. */
export function calcularSeveridad(
  pico: number,
  velocidadMs: number | null,
  velocidadMinimaMs: number,
): number {
  const v = velocidadMs === null || !Number.isFinite(velocidadMs) ? 0 : velocidadMs;
  return pico / Math.max(v, velocidadMinimaMs);
}

interface Golpe {
  readonly tInicio: number;
  tPico: number;
  pico: number;
  aceleracion: number;
  lineaBase: number;
  velocidadMs: number | null;
}

/**
 * Detector de impactos verticales con línea base adaptativa
 * (docs/algoritmos.md, sección 2): RMS móvil de a_v en una ventana que
 * termina `margenRmsS` antes del instante evaluado, pico p = |a_v| − k · RMS,
 * candidato si p > p_min, un solo impacto por golpe (se toma el máximo) y
 * ventana refractaria para no contar el rebote.
 */
export class DetectorImpactos {
  private readonly ts: number[] = [];
  private readonly cuadrados: number[] = [];
  /** Índices de la ventana [desde, hasta) dentro de los arreglos. */
  private desde = 0;
  private hasta = 0;
  private suma = 0;
  private golpe: Golpe | null = null;
  private ultimoPico = -Infinity;

  constructor(private readonly p: ParametrosImpactos) {}

  /** Olvida la historia (por ejemplo, al reanudar tras una pausa). */
  reiniciar(): void {
    this.ts.length = 0;
    this.cuadrados.length = 0;
    this.desde = this.hasta = 0;
    this.suma = 0;
    this.golpe = null;
  }

  procesar(t: number, av: number, velocidadMs: number | null): Impacto | null {
    this.ts.push(t);
    this.cuadrados.push(av * av);
    const lineaBase = this.lineaBaseEn(t);
    if (lineaBase === null) return null;
    const pico = Math.abs(av) - this.p.k * lineaBase;
    const supera = pico > this.p.picoMinimo;

    const golpe = this.golpe;
    if (golpe) {
      if (supera && t - golpe.tInicio < this.p.duracionMaximaGolpeS * 1000) {
        if (pico > golpe.pico)
          Object.assign(golpe, { tPico: t, pico, aceleracion: Math.abs(av), lineaBase, velocidadMs });
        return null;
      }
      this.golpe = null;
      this.ultimoPico = golpe.tPico;
      return {
        t: golpe.tPico,
        pico: golpe.pico,
        aceleracion: golpe.aceleracion,
        lineaBase: golpe.lineaBase,
        velocidadMs: golpe.velocidadMs,
        severidad: calcularSeveridad(golpe.pico, golpe.velocidadMs, this.p.velocidadMinimaMs),
      };
    }
    if (supera && t - this.ultimoPico >= this.p.refractariaS * 1000) {
      this.golpe = { tInicio: t, tPico: t, pico, aceleracion: Math.abs(av), lineaBase, velocidadMs };
    }
    return null;
  }

  /** RMS de a_v en [t − margen − ventana, t − margen], o null si todavía no hay datos suficientes. */
  private lineaBaseEn(t: number): number | null {
    const fin = t - this.p.margenRmsS * 1000;
    const inicio = fin - this.p.ventanaRmsS * 1000;
    while (this.hasta < this.ts.length && (this.ts[this.hasta] as number) <= fin) {
      this.suma += this.cuadrados[this.hasta] as number;
      this.hasta++;
    }
    while (this.desde < this.hasta && (this.ts[this.desde] as number) < inicio) {
      this.suma -= this.cuadrados[this.desde] as number;
      this.desde++;
    }
    this.compactar();
    const n = this.hasta - this.desde;
    const primera = this.ts[this.desde];
    if (n === 0 || primera === undefined || fin - primera < this.p.ventanaMinimaS * 1000) return null;
    return Math.sqrt(Math.max(0, this.suma) / n);
  }

  /** Descarta las muestras viejas para que la memoria no crezca. */
  private compactar(): void {
    if (this.desde < 4096) return;
    this.ts.splice(0, this.desde);
    this.cuadrados.splice(0, this.desde);
    this.hasta -= this.desde;
    this.desde = 0;
  }
}
