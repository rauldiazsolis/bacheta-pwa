/** Radio medio de la Tierra (m). */
export const RADIO_TIERRA_M = 6_371_008.8;
const RAD = Math.PI / 180;

export interface PuntoGeografico {
  readonly latitud: number;
  readonly longitud: number;
}

/** Coordenadas planas en metros: x hacia el este, y hacia el norte. */
export interface PuntoLocal {
  readonly x: number;
  readonly y: number;
}

/**
 * Proyección equirectangular alrededor de un origen. En unos pocos km el
 * error es despreciable frente a la precisión del GPS.
 */
export class ProyeccionLocal {
  private readonly cosLat: number;

  constructor(readonly origen: PuntoGeografico) {
    this.cosLat = Math.cos(origen.latitud * RAD);
  }

  aLocal(p: PuntoGeografico): PuntoLocal {
    return {
      x: (p.longitud - this.origen.longitud) * RAD * RADIO_TIERRA_M * this.cosLat,
      y: (p.latitud - this.origen.latitud) * RAD * RADIO_TIERRA_M,
    };
  }

  aGeografico(p: PuntoLocal): PuntoGeografico {
    return {
      latitud: this.origen.latitud + p.y / (RADIO_TIERRA_M * RAD),
      longitud: this.origen.longitud + p.x / (RADIO_TIERRA_M * RAD * this.cosLat),
    };
  }
}

/** Distancia por la fórmula del semiverseno (m). */
export function distanciaM(a: PuntoGeografico, b: PuntoGeografico): number {
  const dLat = (b.latitud - a.latitud) * RAD;
  const dLon = (b.longitud - a.longitud) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.latitud * RAD) * Math.cos(b.latitud * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const distanciaLocal = (a: PuntoLocal, b: PuntoLocal): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Rumbo en grados (0 = norte, sentido horario) de a hacia b. */
export function rumboLocal(a: PuntoLocal, b: PuntoLocal): number {
  const grados = Math.atan2(b.x - a.x, b.y - a.y) / RAD;
  return (grados + 360) % 360;
}

/** Punto a `d` metros de `p` en el rumbo `rumboGrados`. */
export function desplazar(p: PuntoLocal, rumboGrados: number, d: number): PuntoLocal {
  return { x: p.x + d * Math.sin(rumboGrados * RAD), y: p.y + d * Math.cos(rumboGrados * RAD) };
}

/** Diferencia angular con signo en (−180, 180]. */
export function diferenciaAngular(a: number, b: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}
