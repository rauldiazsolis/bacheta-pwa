import type { LecturaGPS } from '../puertos/sensores';
import type { ParametrosGeo } from '../perfiles/perfiles';
import {
  ProyeccionLocal,
  desplazar,
  distanciaLocal,
  rumboLocal,
  type PuntoGeografico,
  type PuntoLocal,
} from './proyeccionLocal';

interface Muestra {
  readonly t: number;
  readonly punto: PuntoLocal;
  readonly velocidadMs: number;
  readonly precisionM: number;
}

export interface PosicionEstimada {
  readonly geo: PuntoGeografico;
  readonly local: PuntoLocal;
  /** Precisión de la lectura GPS más cercana (m). */
  readonly precisionM: number;
}

const HISTORIAL = 10;

/**
 * Posición entre lecturas GPS (docs/algoritmos.md, sección 5):
 *  - coordenadas locales alrededor de la primera lectura;
 *  - entre dos lecturas, interpolación lineal; después de la última,
 *    p(t) = p_k + v_k · (t − t_k) · (sin θ, cos θ), hasta `extrapolacionMaximaS`;
 *  - rumbo del GPS (o de los dos últimos puntos) solo si v > `velocidadRumboMs`;
 *    por debajo se mantiene el último confiable.
 */
export class EstimadorPosicion {
  private proy: ProyeccionLocal | null = null;
  private readonly muestras: Muestra[] = [];
  private rumboConfiable: number | null = null;

  constructor(private readonly p: ParametrosGeo) {}

  get proyeccion(): ProyeccionLocal | null {
    return this.proy;
  }

  get rumboGrados(): number | null {
    return this.rumboConfiable;
  }

  /** Agrega una lectura aceptada, con la velocidad ya resuelta (GPS o calculada). */
  actualizar(l: LecturaGPS, velocidadMs: number | null): void {
    this.proy ??= new ProyeccionLocal(l);
    const punto = this.proy.aLocal(l);
    const v = velocidadMs ?? 0;
    const anterior = this.muestras[this.muestras.length - 1];
    if (anterior && l.t <= anterior.t) return;
    if (v > this.p.velocidadRumboMs) {
      if (l.rumboGrados !== null) this.rumboConfiable = l.rumboGrados;
      else if (anterior && distanciaLocal(anterior.punto, punto) > 1)
        this.rumboConfiable = rumboLocal(anterior.punto, punto);
    }
    this.muestras.push({ t: l.t, punto, velocidadMs: v, precisionM: l.precisionM });
    if (this.muestras.length > HISTORIAL) this.muestras.shift();
  }

  /** Velocidad de la última lectura (m/s), o null si no hay lecturas recientes. */
  velocidadEn(t: number): number | null {
    const ultima = this.muestras[this.muestras.length - 1];
    if (!ultima || t - ultima.t > this.p.extrapolacionMaximaS * 1000 * 2) return null;
    return ultima.velocidadMs;
  }

  posicionEn(t: number): PosicionEstimada | null {
    const proy = this.proy;
    const ultima = this.muestras[this.muestras.length - 1];
    if (!proy || !ultima) return null;
    let local: PuntoLocal;
    let precisionM = ultima.precisionM;
    if (t >= ultima.t) {
      const dt = Math.min(t - ultima.t, this.p.extrapolacionMaximaS * 1000) / 1000;
      local =
        this.rumboConfiable === null
          ? ultima.punto
          : desplazar(ultima.punto, this.rumboConfiable, ultima.velocidadMs * dt);
    } else {
      const i = this.muestras.findIndex((m) => m.t > t);
      const b = this.muestras[i] as Muestra;
      const a = this.muestras[i - 1];
      if (!a) {
        local = b.punto;
        precisionM = b.precisionM;
      } else {
        const f = (t - a.t) / (b.t - a.t);
        local = { x: a.punto.x + (b.punto.x - a.punto.x) * f, y: a.punto.y + (b.punto.y - a.punto.y) * f };
        precisionM = f < 0.5 ? a.precisionM : b.precisionM;
      }
    }
    return { local, geo: proy.aGeografico(local), precisionM };
  }

  /** Posición a `distanciaM` por delante en el rumbo actual (para detecciones a distancia). */
  proyectarAdelante(t: number, distanciaM: number): PosicionEstimada | null {
    const actual = this.posicionEn(t);
    if (!actual || !this.proy || this.rumboConfiable === null) return actual;
    const local = desplazar(actual.local, this.rumboConfiable, distanciaM);
    return { ...actual, local, geo: this.proy.aGeografico(local) };
  }
}
