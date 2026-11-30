import { describe, expect, it } from 'vitest';
import type { LecturaGPS } from '../puertos/sensores';
import { PERFILES, kmhAMs, type IdPerfil } from '../perfiles/perfiles';
import { MaquinaArranque, type EstadoArranque } from './arranque';

const ORIGEN = { latitud: -26.8303, longitud: -65.2038 };
const M_POR_GRADO = 111_195;

/** Lectura a `norteM` metros al norte del origen. */
function lectura(t: number, norteM: number, kmh: number | null, precisionM = 5, esteM = 0): LecturaGPS {
  return {
    t,
    latitud: ORIGEN.latitud + norteM / M_POR_GRADO,
    longitud: ORIGEN.longitud + esteM / (M_POR_GRADO * Math.cos((ORIGEN.latitud * Math.PI) / 180)),
    precisionM,
    velocidadMs: kmh === null ? null : kmhAMs(kmh),
    rumboGrados: null,
  };
}

/** Procesa las lecturas y devuelve los cambios de estado con su instante. */
function cambios(
  perfil: IdPerfil,
  lecturas: LecturaGPS[],
  maquina = new MaquinaArranque(PERFILES[perfil].arranque),
) {
  const registro: [number, EstadoArranque][] = [];
  for (const l of lecturas) {
    const r = maquina.procesar(l);
    if (r.cambio) registro.push([l.t, r.cambio]);
  }
  return registro;
}

/** Movimiento uniforme hacia el norte a 1 Hz. */
function recorrido(desdeS: number, hastaS: number, kmh: number, desdeM = 0, precisionM = 5): LecturaGPS[] {
  const res: LecturaGPS[] = [];
  for (let s = desdeS; s <= hastaS; s++)
    res.push(lectura(s * 1000, desdeM + kmhAMs(kmh) * (s - desdeS), kmh, precisionM));
  return res;
}

const quieto = (desdeS: number, hastaS: number, enM = 0) => recorrido(desdeS, hastaS, 0, enM);

describe('MaquinaArranque — Bici', () => {
  it('espera 3 lecturas precisas y arranca tras 3 s por encima de 6 km/h', () => {
    const maquina = new MaquinaArranque(PERFILES.bici.arranque);
    expect(cambios('bici', quieto(0, 1), maquina)).toEqual([]);
    expect(maquina.gpsListo).toBe(false);
    expect(maquina.lecturasPrecisas).toBe(2);
    expect(cambios('bici', quieto(2, 2), maquina)).toEqual([]);
    expect(maquina.gpsListo).toBe(true);
    // A 10 km/h desde t = 3 s: se cumplen 3 s por encima en t = 6 s.
    expect(cambios('bici', recorrido(3, 10, 10), maquina)).toEqual([[6000, 'relevando']]);
  });

  it('no arranca sin GPS listo aunque vaya rápido (arranque en frío con 150 m)', () => {
    const frio = recorrido(0, 10, 15, 0, 150);
    expect(cambios('bici', frio)).toEqual([]);
    // Lecturas entre 15 y 25 m se aceptan pero no cuentan para «listo».
    const regular = recorrido(0, 10, 15, 0, 20);
    expect(cambios('bici', regular)).toEqual([]);
  });

  it('una lectura imprecisa reinicia la cuenta de lecturas precisas', () => {
    const maquina = new MaquinaArranque(PERFILES.bici.arranque);
    cambios(
      'bici',
      [lectura(0, 0, 0), lectura(1000, 0, 0), lectura(2000, 0, 0, 40), lectura(3000, 0, 0)],
      maquina,
    );
    expect(maquina.gpsListo).toBe(false);
    expect(maquina.lecturasPrecisas).toBe(1);
  });

  it('un bajón de velocidad reinicia los 3 s de arranque', () => {
    const lecturas = [
      ...quieto(0, 2),
      lectura(3000, 0, 8),
      lectura(4000, 2, 8),
      lectura(5000, 4, 4),
      ...recorrido(6, 12, 8, 5),
    ];
    expect(cambios('bici', lecturas)).toEqual([[9000, 'relevando']]);
  });

  it('la deriva del GPS quieto (hasta 2 km/h) no lo arranca', () => {
    const lecturas: LecturaGPS[] = [];
    for (let s = 0; s < 120; s++) lecturas.push(lectura(s * 1000, Math.sin(s) * 3, (s % 5) * 0.5, 6));
    expect(cambios('bici', lecturas)).toEqual([]);
  });

  it('pausa tras 5 s por debajo de 3 km/h y vuelve a arrancar', () => {
    const lecturas = [
      ...quieto(0, 2),
      ...recorrido(3, 20, 12),
      ...quieto(21, 30, 60),
      ...recorrido(31, 40, 12, 60),
    ];
    expect(cambios('bici', lecturas)).toEqual([
      [6000, 'relevando'],
      [26000, 'pausada'],
      [34000, 'relevando'],
    ]);
  });

  it('calcula la velocidad con las posiciones si el GPS no la informa', () => {
    const lecturas = [...quieto(0, 2)];
    for (let s = 3; s <= 8; s++) lecturas.push(lectura(s * 1000, (s - 3) * kmhAMs(9), null));
    const maquina = new MaquinaArranque(PERFILES.bici.arranque);
    const registro = cambios('bici', lecturas, maquina);
    // La primera lectura sin velocidad toma la anterior (quieta, a 0 m): da 0 km/h.
    expect(registro).toEqual([[7000, 'relevando']]);
  });
});

describe('MaquinaArranque — Caminando', () => {
  it('arranca recién con 8 m recorridos por encima de 2,5 km/h', () => {
    // A 4 km/h (1,11 m/s) los 8 m se cumplen a los 7,2 s → en la lectura de t = 11 s (8 s de marcha).
    const lecturas = [...quieto(0, 2), ...recorrido(3, 20, 4)];
    expect(cambios('caminando', lecturas)).toEqual([[11000, 'relevando']]);
  });

  it('exige además un desplazamiento mayor a la precisión actual', () => {
    const lecturas = [...quieto(0, 2), ...recorrido(3, 20, 4, 0, 12)];
    // Con 12 m de precisión hacen falta 12 m: 11 s de marcha → t = 14 s.
    expect(cambios('caminando', lecturas)).toEqual([[14000, 'relevando']]);
  });

  it('descarta lecturas con precisión peor que 15 m', () => {
    expect(cambios('caminando', [...quieto(0, 2), ...recorrido(3, 30, 4, 0, 18)])).toEqual([]);
  });

  it('la deriva quieto de 2–3 km/h con saltos de posición no lo arranca', () => {
    const lecturas: LecturaGPS[] = [];
    for (let s = 0; s < 120; s++)
      lecturas.push(lectura(s * 1000, Math.sin(s * 0.7) * 3, 2 + (s % 3) * 0.4, 6, Math.cos(s) * 3));
    expect(cambios('caminando', lecturas)).toEqual([]);
  });

  it('pausa por desplazamiento neto chico aunque la deriva marque 2 km/h', () => {
    const lecturas = [...quieto(0, 2), ...recorrido(3, 20, 4)];
    const finM = kmhAMs(4) * 17;
    for (let s = 21; s <= 40; s++) lecturas.push(lectura(s * 1000, finM + Math.sin(s) * 1, 2, 6));
    // En t = 26 s la ventana de 8 s empieza en t = 18 s (16,7 m) y el punto actual está a
    // 18,9 + sin(26) ≈ 19,7 m: menos de 3 m netos → pausa, aunque la velocidad diga 2 km/h.
    expect(cambios('caminando', lecturas)).toEqual([
      [11000, 'relevando'],
      [26000, 'pausada'],
    ]);
  });
});

describe('MaquinaArranque — Auto', () => {
  it('usa sus propios umbrales (10 / 5 km/h)', () => {
    expect(cambios('auto', [...quieto(0, 2), ...recorrido(3, 12, 8)])).toEqual([]);
    expect(cambios('auto', [...quieto(0, 2), ...recorrido(3, 12, 20)])).toEqual([[6000, 'relevando']]);
  });
});
