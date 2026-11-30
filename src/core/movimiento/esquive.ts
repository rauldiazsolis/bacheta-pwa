import type { Vector3 } from '../puertos/comunes';
import type { LecturaMovimiento } from '../puertos/sensores';
import type { ParametrosEsquive } from '../perfiles/perfiles';
import { diferenciaAngular } from '../geo/proyeccionLocal';
import { punto } from './vectores';

export interface Esquive {
  /** Inicio de la maniobra (ms): la ubicación se proyecta desde acá. */
  readonly tInicio: number;
  readonly tFin: number;
  /** Mayor alejamiento del rumbo inicial (°). */
  readonly desvioMaximoGrados: number;
}

/**
 * Tasa de giro alrededor de la vertical (°/s). `rotationRate` da alfa
 * alrededor de z, beta alrededor de x y gama alrededor de y.
 */
export function tasaGiroVertical(rotacion: NonNullable<LecturaMovimiento['rotacion']>, g: Vector3): number {
  return punto({ x: rotacion.beta, y: rotacion.gama, z: rotacion.alfa }, g);
}

const DT_MAXIMO_S = 0.1;

interface Maniobra {
  readonly tInicio: number;
  readonly rumboInicial: number;
  readonly rumboGpsInicial: number | null;
  desvioMaximo: number;
}

/**
 * Esquive (docs/algoritmos.md, sección 3): la tasa de giro supera el umbral y
 * el rumbo integrado vuelve a ± tolerancia del inicial en menos de `ventanaS`,
 * sin cambio neto del rumbo GPS. Con el teléfono en el manillar mide el giro
 * del manubrio: se valida con grabaciones reales.
 */
export class DetectorEsquive {
  private rumbo = 0;
  private tAnterior: number | null = null;
  private maniobra: Maniobra | null = null;

  constructor(private readonly p: ParametrosEsquive) {}

  procesar(l: LecturaMovimiento, g: Vector3 | null, rumboGps: number | null): Esquive | null {
    if (!l.rotacion || !g) return null;
    const dt =
      this.tAnterior === null ? 0 : Math.min(DT_MAXIMO_S, Math.max(0, (l.t - this.tAnterior) / 1000));
    this.tAnterior = l.t;
    const omega = tasaGiroVertical(l.rotacion, g);
    const rumboPrevio = this.rumbo;
    this.rumbo += omega * dt;
    const rapido = Math.abs(omega) > this.p.tasaGiroUmbralGradosS;

    const m = this.maniobra;
    if (!m) {
      if (rapido) {
        this.maniobra = {
          tInicio: l.t,
          rumboInicial: rumboPrevio,
          rumboGpsInicial: rumboGps,
          desvioMaximo: Math.abs(this.rumbo - rumboPrevio),
        };
      }
      return null;
    }
    const desvio = Math.abs(this.rumbo - m.rumboInicial);
    m.desvioMaximo = Math.max(m.desvioMaximo, desvio);
    if (l.t - m.tInicio > this.p.ventanaS * 1000) {
      this.maniobra = null;
      return null;
    }
    // «Volver» exige estar dentro de la tolerancia y haber desandado al menos la mitad del desvío.
    const volvio =
      m.desvioMaximo >= this.p.desvioMinimoGrados &&
      desvio <= Math.min(this.p.toleranciaRumboGrados, m.desvioMaximo / 2) &&
      !rapido;
    if (!volvio) return null;
    this.maniobra = null;
    if (m.rumboGpsInicial !== null && rumboGps !== null) {
      if (Math.abs(diferenciaAngular(m.rumboGpsInicial, rumboGps)) > this.p.cambioRumboGpsMaximoGrados)
        return null;
    }
    return { tInicio: m.tInicio, tFin: l.t, desvioMaximoGrados: m.desvioMaximo };
  }
}
