import { describe, expect, it } from 'vitest';
import { PERFILES } from '../perfiles/perfiles';
import { DetectorImpactos, calcularSeveridad, type Impacto } from './impactos';

const P = PERFILES.bici.impactos;
const HZ = 60;

/** Generador congruencial reproducible en [−1, 1). */
function ruido(semilla: number): () => number {
  let s = semilla >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 0x100000000) * 2 - 1;
  };
}

/** Golpe de medio seno: amplitud (m/s²), inicio y duración (s). */
const golpe = (t: number, inicio: number, amplitud: number, duracion = 0.06) =>
  t >= inicio && t < inicio + duracion ? amplitud * Math.sin((Math.PI * (t - inicio)) / duracion) : 0;

interface Opciones {
  segundos: number;
  vibracion: (t: number) => number;
  golpes?: readonly (readonly [number, number])[];
  velocidadMs?: number | null;
}

function detectar({ segundos, vibracion, golpes = [], velocidadMs = 4 }: Opciones): Impacto[] {
  const det = new DetectorImpactos(P);
  const res: Impacto[] = [];
  for (let i = 0; i < segundos * HZ; i++) {
    const t = i / HZ;
    const av = vibracion(t) + golpes.reduce((s, [inicio, a]) => s + golpe(t, inicio, a), 0);
    const imp = det.procesar(t * 1000, av, velocidadMs);
    if (imp) res.push(imp);
  }
  return res;
}

const azar = ruido(7);
/** Adoquín: vibración de 20 Hz por las juntas más ruido (RMS ≈ 1,7 m/s²). */
const adoquin = (t: number) => 2 * Math.sin(2 * Math.PI * 20 * t) + 1.5 * azar();
const asfalto = (t: number) => 0.3 * Math.sin(2 * Math.PI * 11 * t);

describe('calcularSeveridad', () => {
  it('normaliza por la velocidad con piso v_min = 2 m/s', () => {
    expect(calcularSeveridad(10, 5, 2)).toBe(2);
    expect(calcularSeveridad(10, 2, 2)).toBe(5);
    expect(calcularSeveridad(10, 0.5, 2)).toBe(5);
    expect(calcularSeveridad(10, 0, 2)).toBe(5);
    expect(calcularSeveridad(10, null, 2)).toBe(5);
    expect(calcularSeveridad(10, Number.NaN, 2)).toBe(5);
  });
});

describe('DetectorImpactos', () => {
  it('no detecta nada en asfalto liso ni en adoquín sin baches', () => {
    expect(detectar({ segundos: 30, vibracion: asfalto })).toEqual([]);
    expect(detectar({ segundos: 60, vibracion: adoquin })).toEqual([]);
  });

  it('detecta un bache sobre asfalto y sobre adoquín, con el instante del pico', () => {
    const [enAsfalto, ...restoA] = detectar({ segundos: 6, vibracion: asfalto, golpes: [[3, 12]] });
    expect(restoA).toEqual([]);
    expect(enAsfalto?.t).toBeGreaterThanOrEqual(3000);
    expect(enAsfalto?.t).toBeLessThan(3060);
    expect(enAsfalto?.aceleracion).toBeGreaterThan(11);
    const enAdoquin = detectar({ segundos: 6, vibracion: adoquin, golpes: [[3, 14]] });
    expect(enAdoquin).toHaveLength(1);
    // En adoquín la línea base es más alta: el umbral sube.
    expect(enAdoquin[0]?.lineaBase).toBeGreaterThan(1);
    expect(enAsfalto?.lineaBase).toBeLessThan(0.3);
  });

  it('un golpe que en asfalto se detecta, en adoquín queda bajo la línea base', () => {
    expect(detectar({ segundos: 6, vibracion: asfalto, golpes: [[3, 6]] })).toHaveLength(1);
    expect(detectar({ segundos: 6, vibracion: adoquin, golpes: [[3, 6]] })).toHaveLength(0);
  });

  it('no cuenta el rebote dentro de la ventana refractaria, pero sí un segundo bache', () => {
    const golpes = [
      [3, 12],
      [3.25, 8],
      [4.2, 12],
    ] as const;
    const res = detectar({ segundos: 6, vibracion: asfalto, golpes });
    expect(res.map((i) => Math.round(i.t / 100) / 10)).toEqual([3, 4.2]);
  });

  it('la severidad usa la velocidad del momento con piso', () => {
    const [rapido] = detectar({ segundos: 5, vibracion: asfalto, golpes: [[3, 12]], velocidadMs: 6 });
    const [lento] = detectar({ segundos: 5, vibracion: asfalto, golpes: [[3, 12]], velocidadMs: 0.3 });
    expect(rapido?.severidad).toBeCloseTo((rapido?.pico ?? NaN) / 6);
    expect(lento?.severidad).toBeCloseTo((lento?.pico ?? NaN) / 2);
  });

  it('no detecta hasta tener 1 s de línea base', () => {
    expect(detectar({ segundos: 2, vibracion: asfalto, golpes: [[0.8, 15]] })).toEqual([]);
  });

  it('el propio golpe no sube su umbral (la ventana termina 0,25 s antes)', () => {
    // Un golpe largo y fuerte: si entrara en la línea base, el pico quedaría por debajo de p_min.
    const res = detectar({ segundos: 5, vibracion: () => 0, golpes: [[3, 10]] });
    expect(res).toHaveLength(1);
    expect(res[0]?.lineaBase).toBe(0);
  });
});
