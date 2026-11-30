import { describe, expect, it } from 'vitest';
import type { LecturaGPS } from '../puertos/sensores';
import { PERFILES } from '../perfiles/perfiles';
import { EstimadorPosicion } from './estimadorPosicion';
import { Odometro } from './odometro';
import { ProyeccionLocal } from './proyeccionLocal';

const ORIGEN = { latitud: -26.8303, longitud: -65.2038 };
const proy = new ProyeccionLocal(ORIGEN);

function lectura(
  t: number,
  x: number,
  y: number,
  v: number | null,
  rumbo: number | null,
  precisionM = 5,
): LecturaGPS {
  return { t, ...proy.aGeografico({ x, y }), precisionM, velocidadMs: v, rumboGrados: rumbo };
}

describe('EstimadorPosicion', () => {
  it('extrapola entre lecturas con v y rumbo, hasta 2 s', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    // Hacia el este (90°) a 5 m/s.
    est.actualizar(lectura(1000, 0, 0, 5, 90), 5);
    const a = est.posicionEn(1600)?.local;
    // 5 m/s · 0,6 s = 3 m al este.
    expect(a?.x).toBeCloseTo(3, 6);
    expect(a?.y).toBeCloseTo(0, 6);
    // Más allá de 2 s no sigue extrapolando.
    expect(est.posicionEn(10_000)?.local.x).toBeCloseTo(10, 6);
  });

  it('a 45° reparte el avance en x e y (sin θ, cos θ)', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    est.actualizar(lectura(0, 10, 20, 4, 45), 4);
    // Las coordenadas locales del estimador tienen origen en su primera lectura.
    const p = est.posicionEn(1000)?.local;
    expect(p?.x).toBeCloseTo(4 * Math.SQRT1_2, 6);
    expect(p?.y).toBeCloseTo(4 * Math.SQRT1_2, 6);
    const enOtra = proy.aLocal(est.posicionEn(1000)?.geo ?? ORIGEN);
    expect(enOtra.x).toBeCloseTo(10 + 4 * Math.SQRT1_2, 4);
  });

  it('interpola entre dos lecturas para un instante anterior a la última', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    est.actualizar(lectura(0, 0, 0, 4, 0), 4);
    est.actualizar(lectura(1000, 0, 4, 4, 0, 9), 4);
    expect(est.posicionEn(250)?.local.y).toBeCloseTo(1, 6);
    expect(est.posicionEn(250)?.precisionM).toBe(5);
    expect(est.posicionEn(900)?.precisionM).toBe(9);
    const geo = est.posicionEn(500)?.geo;
    expect(geo?.latitud).toBeCloseTo(proy.aGeografico({ x: 0, y: 2 }).latitud, 9);
  });

  it('por debajo de 2 m/s mantiene el último rumbo confiable', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    est.actualizar(lectura(0, 0, 0, 5, 90), 5);
    est.actualizar(lectura(1000, 5, 0, 1, 270), 1);
    expect(est.rumboGrados).toBe(90);
    // Sigue extrapolando en el rumbo confiable con la velocidad actual (1 m/s).
    expect(est.posicionEn(2000)?.local.x).toBeCloseTo(6, 6);
  });

  it('sin rumbo del GPS lo calcula con los dos últimos puntos', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    est.actualizar(lectura(0, 0, 0, 3, null), 3);
    expect(est.rumboGrados).toBeNull();
    est.actualizar(lectura(1000, 0, -3, 3, null), 3);
    expect(est.rumboGrados).toBeCloseTo(180, 6);
  });

  it('proyecta hacia adelante en el rumbo (detección a distancia)', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    est.actualizar(lectura(0, 0, 0, 5, 0), 5);
    const p = est.proyectarAdelante(0, 2.5)?.local;
    expect(p?.x).toBeCloseTo(0, 6);
    expect(p?.y).toBeCloseTo(2.5, 6);
  });

  it('sin lecturas no hay posición ni velocidad', () => {
    const est = new EstimadorPosicion(PERFILES.bici.geo);
    expect(est.posicionEn(0)).toBeNull();
    expect(est.velocidadEn(0)).toBeNull();
    est.actualizar(lectura(0, 0, 0, 3, 0), 3);
    expect(est.velocidadEn(1000)).toBe(3);
    expect(est.velocidadEn(10_000)).toBeNull();
  });
});

describe('Odometro', () => {
  it('integra v · dt por trapecios solo mientras está activo', () => {
    const odo = new Odometro(2);
    odo.actualizar(0, 2, true);
    odo.actualizar(1000, 4, true); // (2 + 4) / 2 · 1 = 3 m
    odo.actualizar(2000, 4, true); // + 4 = 7 m
    expect(odo.distanciaM).toBeCloseTo(7);
    odo.actualizar(3000, 2, false); // pausa: no suma (ni la deriva)
    odo.actualizar(8000, 0.6, false);
    expect(odo.distanciaM).toBeCloseTo(7);
    odo.actualizar(9000, 4, true);
    odo.actualizar(10_000, 4, true);
    expect(odo.distanciaM).toBeCloseTo(11);
  });

  it('interpola y extrapola para instantes entre lecturas', () => {
    const odo = new Odometro(2);
    odo.actualizar(0, 4, true);
    odo.actualizar(1000, 4, true);
    expect(odo.distanciaEn(500)).toBeCloseTo(2);
    expect(odo.distanciaEn(1500)).toBeCloseTo(6);
    expect(odo.distanciaEn(9000)).toBeCloseTo(12);
    odo.actualizar(2000, 0, false);
    expect(odo.distanciaEn(5000)).toBeCloseTo(odo.distanciaM);
  });
});
