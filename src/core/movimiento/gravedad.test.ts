import { describe, expect, it } from 'vitest';
import type { Vector3 } from '../puertos/comunes';
import type { LecturaMovimiento } from '../puertos/sensores';
import { EstimadorVertical } from './gravedad';
import { rotador } from '../../simulacion/rotacion';

const G = 9.65;

function lectura(t: number, conG: Vector3, sinG: Vector3 | null): LecturaMovimiento {
  return { t, aceleracion: sinG, aceleracionConGravedad: conG, rotacion: null, intervaloMs: 16 };
}

describe('EstimadorVertical', () => {
  it('encuentra la vertical con el teléfono en cualquier orientación', () => {
    for (const angulos of [
      [0, 0, 0],
      [30, 70, -20],
      [120, -45, 80],
    ] as const) {
      const rotar = rotador(angulos[0], angulos[1], angulos[2]);
      const est = new EstimadorVertical({ constanteS: 0.5 });
      let av: number | null = null;
      for (let i = 0; i < 120; i++) {
        // Aceleración vertical de 2 m/s² en el mundo, más la gravedad.
        const mundoSinG = { x: 0, y: 0, z: i === 119 ? 2 : 0 };
        av = est.procesar(lectura(i * 16, rotar({ x: 0, y: 0, z: G }), rotar(mundoSinG)));
      }
      const g = est.direccion as Vector3;
      const arriba = rotar({ x: 0, y: 0, z: 1 });
      expect(g.x).toBeCloseTo(arriba.x, 3);
      expect(g.y).toBeCloseTo(arriba.y, 3);
      expect(g.z).toBeCloseTo(arriba.z, 3);
      expect(av).toBeCloseTo(2, 3);
    }
  });

  it('no estima nada durante la primera constante de tiempo', () => {
    const est = new EstimadorVertical({ constanteS: 0.5 });
    expect(est.procesar(lectura(0, { x: 0, y: 0, z: G }, { x: 0, y: 0, z: 0 }))).toBeNull();
    expect(est.procesar(lectura(400, { x: 0, y: 0, z: G }, { x: 0, y: 0, z: 0 }))).toBeNull();
    expect(est.procesar(lectura(520, { x: 0, y: 0, z: G }, { x: 0, y: 0, z: 0 }))).toBe(0);
  });

  it('sin aceleración sin gravedad, calibra |g| en reposo (no usa 9,81)', () => {
    const rotar = rotador(10, 60, 5);
    const est = new EstimadorVertical({ constanteS: 0.5 });
    let av: number | null = null;
    for (let i = 0; i < 90; i++) av = est.procesar(lectura(i * 16, rotar({ x: 0, y: 0, z: G }), null));
    expect(est.magnitudCalibrada).toBeCloseTo(G, 6);
    expect(av).toBeCloseTo(0, 6);
    // Un golpe de 5 m/s² hacia arriba se mide como 5 (el filtro casi no se mueve en una muestra).
    av = est.procesar(lectura(90 * 16, rotar({ x: 0, y: 0, z: G + 5 }), null));
    expect(av).toBeCloseTo(5, 0);
  });

  it('no calibra mientras el teléfono se mueve', () => {
    const est = new EstimadorVertical({ constanteS: 0.5 });
    for (let i = 0; i < 120; i++)
      est.procesar(lectura(i * 16, { x: 0, y: 0, z: G + (i % 2 ? 1 : -1) }, null));
    expect(est.magnitudCalibrada).toBeNull();
  });
});
