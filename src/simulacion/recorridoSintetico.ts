import type { Vector3 } from '../core/puertos/comunes';
import type { LecturaGPS, LecturaMovimiento } from '../core/puertos/sensores';
import type { EventoTecla } from '../core/puertos/teclas';
import type { EventoEntrada } from '../core/grabacion/eventos';
import { ProyeccionLocal, desplazar, type PuntoGeografico } from '../core/geo/proyeccionLocal';
import { kmhAMs } from '../core/perfiles/perfiles';
import { rotador } from './rotacion';

export type Superficie = 'asfalto' | 'adoquin' | 'tierra';

export interface TramoVelocidad {
  readonly duracionS: number;
  readonly velocidadKmh: number;
}

export interface GolpeSintetico {
  /** Distancia recorrida en la que la rueda pisa el bache (m). */
  readonly odometroM: number;
  /** Amplitud del golpe vertical (m/s²). */
  readonly amplitud: number;
  /** Rebote del 60 % a los 0,2 s (por defecto, sí). */
  readonly rebote?: boolean;
}

export interface EsquiveSintetico {
  readonly tS: number;
  /** Tasa de giro máxima (°/s). */
  readonly amplitudGradosS: number;
  readonly periodoS: number;
}

export interface TeclaSintetica {
  readonly tS: number;
  readonly key: string;
  readonly code?: string;
  readonly duracionMs?: number;
}

export interface OpcionesRecorrido {
  readonly semilla: number;
  readonly origen: PuntoGeografico;
  readonly rumboGrados: number;
  readonly tramos: readonly TramoVelocidad[];
  readonly superficie: (odometroM: number) => Superficie;
  /** Orientación del teléfono en el soporte: guiñada, cabeceo, rolido (°). */
  readonly orientacion?: readonly [number, number, number];
  readonly magnitudG?: number;
  readonly hzMovimiento?: number;
  /** Pasos al caminar (2 Hz, ~2,5 m/s²). */
  readonly caminando?: boolean;
  readonly golpes?: readonly GolpeSintetico[];
  readonly esquives?: readonly EsquiveSintetico[];
  readonly teclas?: readonly TeclaSintetica[];
  readonly gps?: {
    readonly precisionInicialM?: number;
    readonly precisionFinalM?: number;
    /** Segundos hasta llegar a la precisión final (arranque en frío). */
    readonly segundosHastaPrecision?: number;
    /** Velocidad que informa el GPS con el teléfono quieto (km/h). */
    readonly derivaQuietoKmh?: number;
    /** Si false, el GPS no informa velocidad ni rumbo. */
    readonly informaVelocidad?: boolean;
  };
}

export interface RecorridoGenerado {
  readonly eventos: EventoEntrada[];
  readonly duracionMs: number;
  /** Instantes reales (ms) en que la rueda pisó cada golpe, en orden. */
  readonly instantesGolpes: number[];
  /** Distancia total recorrida (m). */
  readonly distanciaM: number;
}

/** Generador congruencial (Numerical Recipes): reproducible con la misma semilla. */
function generador(semilla: number): { uniforme: () => number; normal: () => number } {
  let s = semilla >>> 0 || 1;
  const uniforme = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  // Suma de 4 uniformes: aproximación barata de una normal estándar.
  const normal = () => (uniforme() + uniforme() + uniforme() + uniforme() - 2) * Math.sqrt(3);
  return { uniforme, normal };
}

/** Velocidad en el instante t, con rampas de 1 s entre tramos. */
function velocidadEn(tramos: readonly TramoVelocidad[], tS: number): number {
  let inicio = 0;
  let anterior = 0;
  for (const tramo of tramos) {
    const v = kmhAMs(tramo.velocidadKmh);
    if (tS < inicio + tramo.duracionS) {
      const f = Math.min(1, (tS - inicio) / 1);
      return anterior + (v - anterior) * f;
    }
    inicio += tramo.duracionS;
    anterior = v;
  }
  return 0;
}

const golpeMedioSeno = (dtS: number, amplitud: number, duracionS = 0.06) =>
  dtS >= 0 && dtS < duracionS ? amplitud * Math.sin((Math.PI * dtS) / duracionS) : 0;

/**
 * Genera un recorrido sintético en línea recta: lecturas GPS a 1 Hz con
 * arranque en frío, ruido y deriva quieto; movimiento a 60 Hz con la
 * vibración de la superficie, golpes, rebotes, pasos y esquives, en un
 * teléfono girado; y pulsaciones de teclas. Todo determinista con la semilla.
 */
export function generarRecorrido(op: OpcionesRecorrido): RecorridoGenerado {
  const azarGps = generador(op.semilla);
  const azarMov = generador(op.semilla * 7919 + 1);
  const proy = new ProyeccionLocal(op.origen);
  const rotar = rotador(...(op.orientacion ?? [0, 0, 0]));
  const g = op.magnitudG ?? 9.65;
  const hz = op.hzMovimiento ?? 60;
  const dtS = 1 / hz;
  const duracionS = op.tramos.reduce((s, t) => s + t.duracionS, 0);
  const gps = {
    precisionInicialM: 150,
    precisionFinalM: 5,
    segundosHastaPrecision: 6,
    derivaQuietoKmh: 1.5,
    informaVelocidad: true,
    ...op.gps,
  };

  const eventos: EventoEntrada[] = [];
  const golpes = [...(op.golpes ?? [])].sort((a, b) => a.odometroM - b.odometroM);
  const instantesGolpes: number[] = [];
  let odometro = 0;
  let proximoGolpe = 0;
  let siguienteGps = 0;

  const n = Math.round(duracionS * hz);
  for (let i = 0; i <= n; i++) {
    const tS = i * dtS;
    const t = Math.round(tS * 1000);
    const v = velocidadEn(op.tramos, tS);
    if (i > 0) odometro += v * dtS;
    while (proximoGolpe < golpes.length && odometro >= (golpes[proximoGolpe] as GolpeSintetico).odometroM) {
      instantesGolpes.push(t);
      proximoGolpe++;
    }

    if (tS >= siguienteGps - 1e-9) {
      siguienteGps += 1;
      const f = Math.min(1, tS / gps.segundosHastaPrecision);
      const precision = gps.precisionInicialM * (gps.precisionFinalM / gps.precisionInicialM) ** f;
      const real = desplazar({ x: 0, y: 0 }, op.rumboGrados, odometro);
      const ruido = precision / 3;
      const medido = proy.aGeografico({
        x: real.x + azarGps.normal() * ruido,
        y: real.y + azarGps.normal() * ruido,
      });
      const quieto = v < 0.3;
      const velocidad = quieto
        ? kmhAMs(gps.derivaQuietoKmh) * azarGps.uniforme()
        : Math.max(0, v + azarGps.normal() * 0.15);
      const lectura: LecturaGPS = {
        t,
        latitud: medido.latitud,
        longitud: medido.longitud,
        precisionM: Math.round(precision * 10) / 10,
        velocidadMs: gps.informaVelocidad ? velocidad : null,
        rumboGrados:
          gps.informaVelocidad && !quieto ? (op.rumboGrados + azarGps.normal() * 3 + 360) % 360 : null,
      };
      eventos.push({ k: 'gps', l: lectura });
    }

    // Aceleración en el mundo (z hacia arriba).
    const factor = Math.min(1.5, v / 4);
    const superficie = op.superficie(odometro);
    let vertical = 0.02 * azarMov.normal();
    if (superficie === 'adoquin')
      vertical += factor * (2 * Math.sin(2 * Math.PI * 20 * tS) + 1.2 * azarMov.normal());
    else if (superficie === 'tierra') vertical += factor * 1.2 * azarMov.normal();
    else vertical += factor * (0.3 * Math.sin(2 * Math.PI * 11 * tS) + 0.15 * azarMov.normal());
    if (op.caminando) vertical += 2.5 * Math.max(0, Math.sin(2 * Math.PI * 2 * tS)) ** 3 - 0.53;
    for (let j = 0; j < instantesGolpes.length; j++) {
      const desde = tS - (instantesGolpes[j] as number) / 1000;
      const golpe = golpes[j] as GolpeSintetico;
      vertical += golpeMedioSeno(desde, golpe.amplitud);
      if (golpe.rebote !== false) vertical += golpeMedioSeno(desde - 0.2, golpe.amplitud * 0.6);
    }
    const mundo: Vector3 = {
      x: 0.3 * azarMov.normal() * factor,
      y: 0.3 * azarMov.normal() * factor,
      z: vertical,
    };
    let giro = 0;
    for (const e of op.esquives ?? []) {
      if (tS >= e.tS && tS < e.tS + e.periodoS)
        giro += e.amplitudGradosS * Math.sin((2 * Math.PI * (tS - e.tS)) / e.periodoS);
    }
    const w = rotar({ x: 0, y: 0, z: giro + 0.5 * azarMov.normal() });
    const lectura: LecturaMovimiento = {
      t,
      aceleracion: rotar(mundo),
      aceleracionConGravedad: rotar({ x: mundo.x, y: mundo.y, z: mundo.z + g }),
      rotacion: { alfa: w.z, beta: w.x, gama: w.y },
      intervaloMs: Math.round(1000 / hz),
    };
    eventos.push({ k: 'mov', l: lectura });
  }

  for (const tecla of op.teclas ?? []) {
    const t = Math.round(tecla.tS * 1000);
    const base: Omit<EventoTecla, 't' | 'tipo'> = {
      key: tecla.key,
      code: tecla.code ?? tecla.key,
      repeticion: false,
    };
    eventos.push({ k: 'tecla', e: { ...base, t, tipo: 'pulsar' } });
    eventos.push({ k: 'tecla', e: { ...base, t: t + (tecla.duracionMs ?? 120), tipo: 'soltar' } });
  }

  return { eventos, duracionMs: Math.round(duracionS * 1000), instantesGolpes, distanciaM: odometro };
}
