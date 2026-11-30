import type { Vector3 } from '../puertos/comunes';
import type { LecturaMovimiento } from '../puertos/sensores';
import { modulo, normalizar, punto, sumar, escalar, restar } from './vectores';

export interface OpcionesGravedad {
  /** Constante de tiempo del paso bajo de la dirección de la gravedad (s). */
  readonly constanteS: number;
  /** Ventana para detectar reposo y calibrar |g| (s). */
  readonly ventanaReposoS?: number;
  /** Desvío máximo de |a| para considerar que el teléfono está quieto (m/s²). */
  readonly desvioReposo?: number;
}

/** Salto máximo entre lecturas que se integra (evita saltos tras una pausa del navegador). */
const DT_MAXIMO_S = 0.1;

/**
 * Estima la dirección de la gravedad ĝ (paso bajo sobre la aceleración con
 * gravedad) y la aceleración vertical a_v, sin depender de cómo esté puesto
 * el teléfono en el soporte (docs/algoritmos.md, sección 2).
 *
 * a_v = aceleración_sin_gravedad · ĝ si el teléfono la entrega; si no,
 * a_v = a_total · ĝ − |g|, con |g| calibrada en reposo (en los teléfonos de
 * prueba se midió 9,61–9,70 m/s², no 9,81).
 */
export class EstimadorVertical {
  private gFiltrada: Vector3 | null = null;
  private tAnterior: number | null = null;
  private tPrimera: number | null = null;
  private magnitudCalibradaValor: number | null = null;
  private magnitudLenta: number | null = null;
  private ventanaReposo: { t: number; m: number }[] = [];

  constructor(private readonly opciones: OpcionesGravedad) {}

  /** Dirección unitaria de la gravedad en ejes del teléfono, o null si todavía no hay datos. */
  get direccion(): Vector3 | null {
    return this.gFiltrada ? normalizar(this.gFiltrada) : null;
  }

  /** |g| calibrada en reposo, si ya se pudo calibrar. */
  get magnitudCalibrada(): number | null {
    return this.magnitudCalibradaValor;
  }

  /** Procesa una lectura y devuelve a_v (m/s²) o null si todavía no se puede estimar. */
  procesar(l: LecturaMovimiento): number | null {
    const conG = l.aceleracionConGravedad;
    if (!conG) return null;
    const dt =
      this.tAnterior === null ? 0 : Math.min(DT_MAXIMO_S, Math.max(0, (l.t - this.tAnterior) / 1000));
    this.tAnterior = l.t;
    this.tPrimera ??= l.t;

    if (!this.gFiltrada) {
      this.gFiltrada = conG;
    } else {
      const alfa = dt / (this.opciones.constanteS + dt);
      this.gFiltrada = sumar(this.gFiltrada, escalar(restar(conG, this.gFiltrada), alfa));
    }
    const m = modulo(conG);
    this.magnitudLenta =
      this.magnitudLenta === null ? m : this.magnitudLenta + (m - this.magnitudLenta) * (dt / (5 + dt));
    this.calibrar(l.t, m);

    // Hasta que el filtro se asiente (una constante de tiempo), ĝ no es confiable.
    if (l.t - this.tPrimera < this.opciones.constanteS * 1000) return null;
    const g = this.direccion;
    if (!g) return null;
    if (l.aceleracion) return punto(l.aceleracion, g);
    return punto(conG, g) - (this.magnitudCalibradaValor ?? this.magnitudLenta);
  }

  private calibrar(t: number, m: number): void {
    const ventanaMs = (this.opciones.ventanaReposoS ?? 1) * 1000;
    this.ventanaReposo.push({ t, m });
    while (this.ventanaReposo.length > 0 && (this.ventanaReposo[0] as { t: number }).t < t - ventanaMs)
      this.ventanaReposo.shift();
    const n = this.ventanaReposo.length;
    const primera = this.ventanaReposo[0];
    if (n < 20 || !primera || t - primera.t < ventanaMs * 0.9) return;
    const media = this.ventanaReposo.reduce((s, v) => s + v.m, 0) / n;
    const varianza = this.ventanaReposo.reduce((s, v) => s + (v.m - media) ** 2, 0) / n;
    if (Math.sqrt(varianza) <= (this.opciones.desvioReposo ?? 0.1)) this.magnitudCalibradaValor = media;
  }
}
