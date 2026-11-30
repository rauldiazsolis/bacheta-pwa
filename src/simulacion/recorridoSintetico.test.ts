import { describe, expect, it } from 'vitest';
import { generarRecorrido } from './recorridoSintetico';

const base = {
  semilla: 5,
  origen: { latitud: -26.83, longitud: -65.2 },
  rumboGrados: 90,
  superficie: () => 'asfalto' as const,
  tramos: [
    { duracionS: 5, velocidadKmh: 0 },
    { duracionS: 10, velocidadKmh: 18 },
  ],
};

describe('generarRecorrido', () => {
  it('es determinista con la misma semilla y distinto con otra', () => {
    expect(generarRecorrido(base)).toEqual(generarRecorrido(base));
    expect(generarRecorrido({ ...base, semilla: 6 }).eventos).not.toEqual(generarRecorrido(base).eventos);
  });

  it('genera GPS a 1 Hz con arranque en frío y movimiento a 60 Hz', () => {
    const r = generarRecorrido(base);
    const gps = r.eventos.flatMap((e) => (e.k === 'gps' ? [e.l] : []));
    const mov = r.eventos.filter((e) => e.k === 'mov');
    expect(gps).toHaveLength(16);
    expect(mov.length).toBeGreaterThanOrEqual(15 * 60);
    expect(gps[0]?.precisionM).toBe(150);
    expect(gps[10]?.precisionM).toBe(5);
    // 18 km/h = 5 m/s durante ~9,5 s (rampa de 1 s).
    expect(r.distanciaM).toBeGreaterThan(46);
    expect(r.distanciaM).toBeLessThan(48);
    // La deriva quieto informa velocidades de hasta 1,5 km/h.
    expect(Math.max(...gps.slice(0, 5).map((l) => l.velocidadMs ?? 0))).toBeLessThanOrEqual(1.5 / 3.6);
  });

  it('marca los instantes de los golpes y agrega las teclas', () => {
    const r = generarRecorrido({
      ...base,
      golpes: [{ odometroM: 20, amplitud: 12 }],
      teclas: [{ tS: 3, key: 'Enter' }],
    });
    // 20 m: 2,5 m en la rampa (1 s a 2,5 m/s de media) + 17,5 m a 5 m/s → t ≈ 5 + 1 + 3,5 s.
    expect(r.instantesGolpes[0]).toBeGreaterThan(9450);
    expect(r.instantesGolpes[0]).toBeLessThan(9550);
    const teclas = r.eventos.flatMap((e) => (e.k === 'tecla' ? [[e.e.tipo, e.e.t]] : []));
    expect(teclas).toEqual([
      ['pulsar', 3000],
      ['soltar', 3120],
    ]);
  });
});
