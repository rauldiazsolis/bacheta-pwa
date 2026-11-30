import { describe, expect, it } from 'vitest';
import { RelojManual } from '../../simulacion/relojManual';
import type { FuenteCuadros } from '../puertos/fotos';
import { BuferCuadros, CapturadorConBufer } from './capturadorConBufer';

const cuadro = (t: number) => ({
  t,
  tipoMime: 'image/jpeg',
  datos: new Uint8Array([t % 256]),
  ancho: 1,
  alto: 1,
});

describe('BuferCuadros', () => {
  it('elige el cuadro más cercano y descarta los viejos', () => {
    const b = new BuferCuadros(1000);
    for (const t of [0, 500, 1000, 1500]) b.agregar(cuadro(t));
    expect(b.tamanio).toBe(3);
    expect(b.elegir(1240)?.t).toBe(1000);
    expect(b.elegir(1260)?.t).toBe(1500);
    expect(b.elegir(1250)?.t).toBe(1000);
    // Si el instante pedido es más viejo que el búfer, el más viejo disponible.
    expect(b.elegir(0)?.t).toBe(500);
  });
});

describe('CapturadorConBufer', () => {
  it('captura a 2 fps y entrega el cuadro del instante pedido', async () => {
    const reloj = new RelojManual();
    let llamadas = 0;
    const fuente: FuenteCuadros = { capturar: async () => ({ ...cuadro(llamadas++), t: undefined }) };
    const cap = new CapturadorConBufer(fuente, reloj, reloj);
    expect(await cap.iniciar()).toBe(true);
    for (let i = 0; i < 10; i++) {
      reloj.avanzar(500);
      await Promise.resolve();
      await Promise.resolve();
    }
    // Cuadros en 0, 500, …, 5000; el búfer conserva los últimos 4 s.
    const foto = await cap.fotoEn(4200);
    expect(foto?.t).toBe(4000);
    expect((await cap.fotoEn(0))?.t).toBe(1000);
    cap.detener();
    expect(reloj.programadas).toBe(0);
  });

  it('si el búfer está vacío, captura en el momento; si la cámara falla, no hay foto', async () => {
    const reloj = new RelojManual(300);
    const cap = new CapturadorConBufer({ capturar: async () => cuadro(0) }, reloj, reloj);
    expect((await cap.fotoEn(100))?.t).toBe(300);
    const rota = new CapturadorConBufer(
      { capturar: async () => Promise.reject(new Error('sin cámara')) },
      reloj,
      reloj,
    );
    expect(await rota.iniciar()).toBe(false);
    expect(await rota.fotoEn(0)).toBeNull();
    rota.detener();
  });
});
