import { describe, expect, it } from 'vitest';
import { RelojManual } from './relojManual';

describe('RelojManual', () => {
  it('avanza y ejecuta las acciones en orden de vencimiento', () => {
    const reloj = new RelojManual(0, 1_000_000);
    const registro: string[] = [];
    reloj.programar(300, () => registro.push(`b@${reloj.ahoraMs()}`));
    reloj.programar(100, () => registro.push(`a@${reloj.ahoraMs()}`));
    reloj.programar(300, () => registro.push(`c@${reloj.ahoraMs()}`));
    reloj.avanzarHasta(250);
    expect(registro).toEqual(['a@100']);
    expect(reloj.ahoraMs()).toBe(250);
    expect(reloj.fechaHoraMs()).toBe(1_000_250);
    reloj.avanzar(50);
    expect(registro).toEqual(['a@100', 'b@300', 'c@300']);
  });

  it('permite cancelar y ejecuta las acciones programadas desde otra acción', () => {
    const reloj = new RelojManual();
    const registro: number[] = [];
    const cancelar = reloj.programar(10, () => registro.push(-1));
    reloj.programar(20, () => reloj.programar(5, () => registro.push(reloj.ahoraMs())));
    cancelar();
    reloj.avanzarHasta(100);
    expect(registro).toEqual([25]);
    expect(reloj.programadas).toBe(0);
  });

  it('no retrocede', () => {
    const reloj = new RelojManual(50);
    expect(() => reloj.avanzarHasta(10)).toThrow(RangeError);
  });
});
