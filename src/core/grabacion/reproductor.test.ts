import { describe, expect, it } from 'vitest';
import { RelojManual } from '../../simulacion/relojManual';
import type { EventoEntrada } from './eventos';
import { desplazarEventos, ordenarEventos } from './eventos';
import { Reproductor } from './reproductor';

const gps = (t: number): EventoEntrada => ({
  k: 'gps',
  l: { t, latitud: 0, longitud: 0, precisionM: 5, velocidadMs: 0, rumboGrados: null },
});
const tecla = (t: number): EventoEntrada => ({
  k: 'tecla',
  e: { t, tipo: 'pulsar', key: 'Enter', code: 'Enter', repeticion: false },
});

describe('eventos', () => {
  it('ordena por tiempo conservando los empates y se pueden desplazar', () => {
    const ordenados = ordenarEventos([gps(20), tecla(10), gps(10)]);
    expect(ordenados.map((e) => e.k)).toEqual(['tecla', 'gps', 'gps']);
    expect(desplazarEventos([tecla(10), gps(20)], -10).map((e) => (e.k === 'tecla' ? e.e.t : e.l.t))).toEqual(
      [0, 10],
    );
  });
});

describe('Reproductor', () => {
  it('entrega cada evento con el reloj en su instante e intercala el temporizador', () => {
    const reloj = new RelojManual();
    const registro: string[] = [];
    const reproductor = new Reproductor([gps(1000), tecla(300), gps(0)], reloj, {
      alGPS: (l) => {
        registro.push(`gps@${reloj.ahoraMs()}`);
        if (l.t === 0) reloj.programar(500, () => registro.push(`timer@${reloj.ahoraMs()}`));
      },
      alMovimiento: () => undefined,
      alTecla: () => registro.push(`tecla@${reloj.ahoraMs()}`),
    });
    expect(reproductor.duracionMs).toBe(1000);
    reproductor.avanzarHasta(400);
    expect(registro).toEqual(['gps@0', 'tecla@300']);
    expect(reloj.ahoraMs()).toBe(400);
    expect(reproductor.terminado).toBe(false);
    reproductor.reproducirTodo();
    expect(registro).toEqual(['gps@0', 'tecla@300', 'timer@500', 'gps@1000']);
    expect(reproductor.terminado).toBe(true);
  });

  it('con un fin explícito deja correr el reloj hasta ahí', () => {
    const reloj = new RelojManual();
    const r = new Reproductor(
      [gps(0)],
      reloj,
      { alGPS: () => undefined, alMovimiento: () => undefined, alTecla: () => undefined },
      5000,
    );
    r.reproducirTodo();
    expect(reloj.ahoraMs()).toBe(5000);
  });
});
