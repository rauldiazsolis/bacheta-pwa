import { describe, expect, it } from 'vitest';
import { NOTAS, TONOS, duracionTono } from './tonos';

describe('tonos', () => {
  it('cada evento tiene un tono distinto', () => {
    const firmas = TONOS.map((t) => JSON.stringify(NOTAS[t].map((n) => [n.frecuenciaHz, n.duracionMs])));
    expect(new Set(firmas).size).toBe(TONOS.length);
  });

  it('son cortos y audibles', () => {
    for (const tono of TONOS) {
      expect(duracionTono(tono)).toBeLessThanOrEqual(700);
      for (const nota of NOTAS[tono]) {
        expect(nota.frecuenciaHz).toBeGreaterThanOrEqual(200);
        expect(nota.frecuenciaHz).toBeLessThanOrEqual(2000);
      }
    }
  });

  it('los dos botones suenan distinto (para saber qué se marcó sin mirar)', () => {
    expect(NOTAS['marca-1'].length).not.toBe(NOTAS['marca-2'].length);
  });
});
