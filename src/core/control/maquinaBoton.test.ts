import { describe, expect, it } from 'vitest';
import { RelojManual } from '../../simulacion/relojManual';
import { MaquinaBoton, type AccionBoton, type OpcionesBoton } from './maquinaBoton';

const BASE: OpcionesBoton = { dobleClic: false, dobleClicMs: 400, mantenerMs: 800, emiteSoltar: true };

/** Ejecuta una secuencia ['p' | 's', t] y devuelve las acciones con el instante en que salieron. */
function correr(
  secuencia: readonly (readonly ['p' | 's' | 'r', number])[],
  opciones: Partial<OpcionesBoton> = {},
) {
  const reloj = new RelojManual();
  const acciones: [AccionBoton, number, number][] = [];
  const maquina = new MaquinaBoton({ ...BASE, ...opciones }, reloj, (a, t0) =>
    acciones.push([a, t0, reloj.ahoraMs()]),
  );
  for (const [tipo, t] of secuencia) {
    reloj.avanzarHasta(t);
    if (tipo === 's') maquina.soltar();
    else maquina.pulsar(t, tipo === 'r');
  }
  reloj.avanzar(5000);
  return acciones;
}

describe('MaquinaBoton con 2 botones (sin doble clic)', () => {
  it('1 clic sale al soltar, sin esperar 400 ms', () => {
    expect(
      correr([
        ['p', 100],
        ['s', 220],
      ]),
    ).toEqual([['clic', 100, 220]]);
  });

  it('dos clics rápidos son dos marcas', () => {
    expect(
      correr([
        ['p', 0],
        ['s', 100],
        ['p', 200],
        ['s', 300],
      ]).map(([a]) => a),
    ).toEqual(['clic', 'clic']);
  });

  it('mantener 800 ms deshace en ese momento y el soltar se ignora', () => {
    expect(
      correr([
        ['p', 0],
        ['s', 1500],
      ]),
    ).toEqual([['mantener', 0, 800]]);
  });

  it('soltar a los 799 ms todavía es un clic', () => {
    expect(
      correr([
        ['p', 0],
        ['s', 799],
      ]),
    ).toEqual([['clic', 0, 799]]);
  });

  it('ignora la repetición automática del teclado al mantener', () => {
    expect(
      correr([
        ['p', 0],
        ['r', 500],
        ['r', 550],
        ['r', 600],
        ['s', 700],
      ]),
    ).toEqual([['clic', 0, 700]]);
  });

  it('soltar sin pulsar no hace nada', () => {
    expect(correr([['s', 10]])).toEqual([]);
  });

  it('si se pierde un «soltar», la pulsación anterior cuenta como clic', () => {
    expect(
      correr([
        ['p', 0],
        ['p', 300],
        ['s', 400],
      ]).map(([a, t0]) => [a, t0]),
    ).toEqual([
      ['clic', 0],
      ['clic', 300],
    ]);
  });

  it('un control que no manda «soltar» marca en cada pulsación', () => {
    expect(
      correr(
        [
          ['p', 0],
          ['p', 2000],
        ],
        { emiteSoltar: false },
      ),
    ).toEqual([
      ['clic', 0, 0],
      ['clic', 2000, 2000],
    ]);
  });
});

describe('MaquinaBoton con doble clic (control de un botón)', () => {
  const con = { dobleClic: true };

  it('1 clic sale a los 400 ms de soltar, con el instante de la pulsación', () => {
    expect(
      correr(
        [
          ['p', 100],
          ['s', 200],
        ],
        con,
      ),
    ).toEqual([['clic', 100, 600]]);
  });

  it('segundo pulsar dentro de los 400 ms es doble clic', () => {
    expect(
      correr(
        [
          ['p', 0],
          ['s', 100],
          ['p', 450],
          ['s', 550],
        ],
        con,
      ),
    ).toEqual([['doble-clic', 0, 550]]);
  });

  it('segundo pulsar después de los 400 ms son dos clics', () => {
    expect(
      correr(
        [
          ['p', 0],
          ['s', 100],
          ['p', 501],
          ['s', 600],
        ],
        con,
      ).map(([a, t0]) => [a, t0]),
    ).toEqual([
      ['clic', 0],
      ['clic', 501],
    ]);
  });

  it('mantener sigue deshaciendo, también en el segundo pulsar', () => {
    expect(
      correr(
        [
          ['p', 0],
          ['s', 100],
          ['p', 300],
          ['s', 2000],
        ],
        con,
      ),
    ).toEqual([['mantener', 0, 1100]]);
  });

  it('reiniciar cancela la espera sin emitir', () => {
    const reloj = new RelojManual();
    const acciones: AccionBoton[] = [];
    const m = new MaquinaBoton({ ...BASE, dobleClic: true }, reloj, (a) => acciones.push(a));
    m.pulsar(0);
    reloj.avanzarHasta(100);
    m.soltar();
    m.reiniciar();
    reloj.avanzar(1000);
    expect(acciones).toEqual([]);
  });
});
