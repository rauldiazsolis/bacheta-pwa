import { describe, expect, it } from 'vitest';
import { codificarBMP } from './bmp';
import { FuenteCuadrosSintetica } from './fuenteCuadrosSintetica';
import { RelojManual } from './relojManual';

describe('codificarBMP', () => {
  it('arma la cabecera y guarda los píxeles en BGR con filas alineadas a 4 bytes', () => {
    const datos = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 255]);
    const bmp = codificarBMP({ ancho: 1, alto: 4, datos });
    const v = new DataView(bmp.datos.buffer);
    expect(String.fromCharCode(bmp.datos[0] ?? 0, bmp.datos[1] ?? 0)).toBe('BM');
    expect(v.getUint32(2, true)).toBe(54 + 4 * 4);
    expect(v.getInt32(22, true)).toBe(-4);
    // Primera fila: rojo → BGR (0, 0, 255); cada fila ocupa 4 bytes.
    expect([...bmp.datos.slice(54, 58)]).toEqual([0, 0, 255, 0]);
    expect([...bmp.datos.slice(62, 65)]).toEqual([255, 0, 0]);
  });
});

describe('FuenteCuadrosSintetica', () => {
  it('cambia la imagen con el tiempo y es reproducible', async () => {
    const reloj = new RelojManual();
    const fuente = new FuenteCuadrosSintetica(reloj, 16, 12);
    const a = await fuente.capturar();
    reloj.avanzar(1000);
    const b = await fuente.capturar();
    expect(a.datos).not.toEqual(b.datos);
    expect(await new FuenteCuadrosSintetica(new RelojManual(), 16, 12).capturar()).toEqual(a);
  });
});
