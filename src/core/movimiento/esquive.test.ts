import { describe, expect, it } from 'vitest';
import type { Vector3 } from '../puertos/comunes';
import type { LecturaMovimiento } from '../puertos/sensores';
import { PERFILES } from '../perfiles/perfiles';
import { DetectorEsquive, tasaGiroVertical, type Esquive } from './esquive';
import { rotador } from '../../simulacion/rotacion';

const P = PERFILES.bici.esquive;
const HZ = 60;

/** Lecturas con una tasa de giro alrededor de la vertical del mundo, en un teléfono girado. */
function simular(
  tasa: (t: number) => number,
  segundos: number,
  rotar = rotador(0, 0, 0),
  rumboGps: (t: number) => number | null = () => 90,
): Esquive[] {
  const det = new DetectorEsquive(P);
  const g = rotar({ x: 0, y: 0, z: 1 });
  const res: Esquive[] = [];
  for (let i = 0; i < segundos * HZ; i++) {
    const t = i / HZ;
    // Rotación en ejes del teléfono: ω · arriba; rotationRate = (alfa: z, beta: x, gama: y).
    const w: Vector3 = rotar({ x: 0, y: 0, z: tasa(t) });
    const l: LecturaMovimiento = {
      t: t * 1000,
      aceleracion: null,
      aceleracionConGravedad: null,
      rotacion: { alfa: w.z, beta: w.x, gama: w.y },
      intervaloMs: 16,
    };
    const e = det.procesar(l, g, rumboGps(t));
    if (e) res.push(e);
  }
  return res;
}

/** Maniobra en S: ω = A·sin(2π(t − t0)/T) durante un período (vuelve al rumbo). */
const enS = (t0: number, amplitud: number, periodo: number) => (t: number) =>
  t >= t0 && t < t0 + periodo ? amplitud * Math.sin((2 * Math.PI * (t - t0)) / periodo) : 0;

describe('tasaGiroVertical', () => {
  it('proyecta la rotación sobre la vertical', () => {
    expect(tasaGiroVertical({ alfa: 50, beta: 0, gama: 0 }, { x: 0, y: 0, z: 1 })).toBe(50);
    expect(tasaGiroVertical({ alfa: 0, beta: 30, gama: 0 }, { x: 1, y: 0, z: 0 })).toBe(30);
    expect(tasaGiroVertical({ alfa: 0, beta: 0, gama: -20 }, { x: 0, y: 1, z: 0 })).toBe(-20);
  });
});

describe('DetectorEsquive', () => {
  it('detecta una maniobra en S que vuelve al rumbo', () => {
    // A = 110 °/s, T = 1,2 s → desvío máximo A·T/π ≈ 42°.
    const res = simular(enS(2, 110, 1.2), 5);
    expect(res).toHaveLength(1);
    expect(res[0]?.tInicio).toBeGreaterThanOrEqual(2000);
    expect(res[0]?.tInicio).toBeLessThan(2200);
    expect(res[0]?.desvioMaximoGrados).toBeGreaterThan(35);
  });

  it('funciona con el teléfono en cualquier orientación', () => {
    expect(simular(enS(2, 110, 1.2), 5, rotador(40, 75, -15))).toHaveLength(1);
  });

  it('no confunde un giro en la esquina con un esquive', () => {
    const giro = (t: number) => (t >= 2 && t < 3.5 ? 70 : 0);
    expect(simular(giro, 6)).toEqual([]);
  });

  it('ignora una sacudida chica que no se aleja del rumbo', () => {
    expect(simular(enS(2, 70, 0.5), 4)).toEqual([]);
  });

  it('descarta la maniobra si el rumbo GPS cambió', () => {
    expect(simular(enS(2, 110, 1.2), 5, undefined, (t) => (t < 2.5 ? 90 : 140))).toEqual([]);
  });

  it('descarta la maniobra si tarda más de 2 s en volver', () => {
    expect(simular(enS(2, 70, 3), 7)).toEqual([]);
  });
});
