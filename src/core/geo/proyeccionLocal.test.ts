import { describe, expect, it } from 'vitest';
import {
  ProyeccionLocal,
  desplazar,
  diferenciaAngular,
  distanciaLocal,
  distanciaM,
  rumboLocal,
} from './proyeccionLocal';

// Plaza Independencia, San Miguel de Tucumán.
const ORIGEN = { latitud: -26.8303, longitud: -65.2038 };

describe('proyección local', () => {
  it('el origen queda en (0, 0) y la ida y vuelta conserva el punto', () => {
    const proy = new ProyeccionLocal(ORIGEN);
    expect(proy.aLocal(ORIGEN)).toEqual({ x: 0, y: 0 });
    const p = { latitud: -26.825, longitud: -65.21 };
    const vuelta = proy.aGeografico(proy.aLocal(p));
    expect(vuelta.latitud).toBeCloseTo(p.latitud, 10);
    expect(vuelta.longitud).toBeCloseTo(p.longitud, 10);
  });

  it('coincide con valores calculados a mano', () => {
    const proy = new ProyeccionLocal(ORIGEN);
    // 0,001° de latitud = 6371008,8 · π/180 · 0,001 ≈ 111,195 m.
    expect(proy.aLocal({ latitud: ORIGEN.latitud + 0.001, longitud: ORIGEN.longitud }).y).toBeCloseTo(
      111.195,
      2,
    );
    // 0,001° de longitud a −26,8303° ≈ 111,195 · cos(26,8303°) ≈ 99,225 m.
    expect(proy.aLocal({ latitud: ORIGEN.latitud, longitud: ORIGEN.longitud + 0.001 }).x).toBeCloseTo(
      99.225,
      2,
    );
  });

  it('a pocos km coincide con el semiverseno', () => {
    const proy = new ProyeccionLocal(ORIGEN);
    const p = { latitud: -26.84, longitud: -65.19 };
    const local = distanciaLocal({ x: 0, y: 0 }, proy.aLocal(p));
    expect(Math.abs(local - distanciaM(ORIGEN, p))).toBeLessThan(0.5);
  });

  it('rumbo, desplazamiento y diferencia angular', () => {
    expect(rumboLocal({ x: 0, y: 0 }, { x: 0, y: 5 })).toBeCloseTo(0);
    expect(rumboLocal({ x: 0, y: 0 }, { x: 5, y: 0 })).toBeCloseTo(90);
    expect(rumboLocal({ x: 0, y: 0 }, { x: -5, y: 0 })).toBeCloseTo(270);
    const q = desplazar({ x: 1, y: 1 }, 90, 2);
    expect(q.x).toBeCloseTo(3);
    expect(q.y).toBeCloseTo(1);
    expect(diferenciaAngular(350, 10)).toBe(20);
    expect(diferenciaAngular(10, 350)).toBe(-20);
    expect(diferenciaAngular(0, 180)).toBe(180);
  });
});
