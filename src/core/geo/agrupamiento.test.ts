import { describe, expect, it } from 'vitest';
import type { Candidato, Deteccion } from '../dominio/deteccion';
import type { TipoProblema } from '../tipos/tipoProblema';
import {
  agregarCandidato,
  agruparEntrePasadas,
  buscarGrupoEnPasada,
  confianzaCombinada,
  nuevaDeteccion,
  quitarUltimaMarca,
} from './agrupamiento';

const boton = (t: number): Candidato => ({ fuente: 'boton', t, confianza: 1, severidad: null });
const impacto = (t: number, severidad = 2): Candidato => ({
  fuente: 'impacto',
  t,
  confianza: 0.6,
  severidad,
});

function det(
  id: string,
  tipo: TipoProblema,
  odometroM: number,
  c: Candidato,
  extra: Partial<Deteccion> = {},
): Deteccion {
  return {
    ...nuevaDeteccion({ id, sesionId: 's1', tipo, t: c.t, fechaHoraMs: c.t, ubicacion: null, odometroM }, c),
    ...extra,
  };
}

describe('confianzaCombinada', () => {
  it('1 − Π(1 − cᵢ)', () => {
    expect(confianzaCombinada([])).toBe(0);
    expect(confianzaCombinada([0.6])).toBeCloseTo(0.6);
    expect(confianzaCombinada([0.6, 0.5])).toBeCloseTo(0.8);
    expect(confianzaCombinada([0.6, 1])).toBe(1);
  });
});

describe('agrupamiento dentro de una pasada', () => {
  const existentes = [
    det('a', 'bache', 100, impacto(0)),
    det('b', 'bache', 103, impacto(1)),
    det('c', 'agua', 100.5, impacto(2)),
  ];

  it('mismo tipo a menos de 1,5 m sobre el recorrido, el más cercano', () => {
    expect(
      buscarGrupoEnPasada(existentes, { tipo: 'bache', fuente: 'impacto', odometroM: 101.4 }, 1.5)?.id,
    ).toBe('a');
    expect(
      buscarGrupoEnPasada(existentes, { tipo: 'bache', fuente: 'impacto', odometroM: 102 }, 1.5)?.id,
    ).toBe('b');
    expect(
      buscarGrupoEnPasada(existentes, { tipo: 'bache', fuente: 'impacto', odometroM: 101.6 }, 1.5)?.id,
    ).toBe('b');
    // Justo a 1,5 m de los dos no agrupa (la distancia tiene que ser menor).
    expect(
      buscarGrupoEnPasada(existentes, { tipo: 'bache', fuente: 'impacto', odometroM: 101.5 }, 1.5),
    ).toBeNull();
    expect(
      buscarGrupoEnPasada(existentes, { tipo: 'bache', fuente: 'impacto', odometroM: 105 }, 1.5),
    ).toBeNull();
    expect(buscarGrupoEnPasada(existentes, { tipo: 'agua', fuente: 'boton', odometroM: 101 }, 1.5)?.id).toBe(
      'c',
    );
  });

  it('dos marcas manuales no se agrupan, pero una manual confirma una automática', () => {
    const manual = det('m', 'bache', 50, boton(0));
    expect(
      buscarGrupoEnPasada([manual], { tipo: 'bache', fuente: 'boton', odometroM: 50.2 }, 1.5),
    ).toBeNull();
    expect(
      buscarGrupoEnPasada([manual], { tipo: 'bache', fuente: 'impacto', odometroM: 50.2 }, 1.5)?.id,
    ).toBe('m');
    const auto = det('i', 'bache', 50, impacto(0));
    expect(auto.estado).toBe('pendiente');
    const confirmada = agregarCandidato(auto, boton(100));
    expect(confirmada.estado).toBe('confirmada');
    expect(confirmada.confianza).toBe(1);
  });

  it('no agrupa con detecciones descartadas', () => {
    const descartada = det('d', 'bache', 10, impacto(0), { estado: 'descartada' });
    expect(
      buscarGrupoEnPasada([descartada], { tipo: 'bache', fuente: 'impacto', odometroM: 10 }, 1.5),
    ).toBeNull();
  });

  it('combina confianza y severidad, y deshacer quita la última marca manual', () => {
    let d = det('x', 'bache', 0, impacto(0, 2));
    d = agregarCandidato(d, impacto(100, 3.5));
    expect(d.confianza).toBeCloseTo(0.84);
    expect(d.severidad).toBe(3.5);
    d = agregarCandidato(d, boton(200));
    expect(d.estado).toBe('confirmada');
    const sinMarca = quitarUltimaMarca(d);
    expect(sinMarca?.estado).toBe('pendiente');
    expect(sinMarca?.candidatos).toHaveLength(2);
    expect(quitarUltimaMarca(det('y', 'bache', 0, boton(0)))).toBeNull();
  });
});

describe('agrupamiento entre pasadas', () => {
  const R = 111_195;
  const en = (
    id: string,
    sesionId: string,
    tipo: TipoProblema,
    norteM: number,
    c: Candidato,
    estado?: Deteccion['estado'],
  ) =>
    det(id, tipo, 0, c, {
      sesionId,
      fechaHoraMs: Number(id.replace(/\D/g, '')),
      ubicacion: { latitud: -26.83 + norteM / R, longitud: -65.2, precisionM: 5 },
      ...(estado ? { estado } : {}),
    });

  it('mismo tipo a menos de 6 m, cuenta sesiones y fuentes', () => {
    const puntos = agruparEntrePasadas(
      [
        en('d1', 's1', 'bache', 0, impacto(0)),
        en('d2', 's2', 'bache', 4, boton(0)),
        en('d3', 's2', 'bache', 30, impacto(0)),
        en('d4', 's3', 'agua', 1, impacto(0)),
        en('d5', 's3', 'bache', 2, impacto(0), 'descartada'),
      ],
      6,
    );
    expect(puntos.map((p) => [p.tipo, p.deteccionIds, p.sesiones])).toEqual([
      ['bache', ['d1', 'd2'], 2],
      ['bache', ['d3'], 1],
      ['agua', ['d4'], 1],
    ]);
    expect(puntos[0]?.fuentes).toEqual(['impacto', 'boton']);
    expect(puntos[0]?.confianza).toBe(1);
    // El centro es el promedio: 2 m al norte.
    expect(((puntos[0]?.latitud ?? 0) + 26.83) * R).toBeCloseTo(2, 3);
  });

  it('ignora detecciones sin ubicación', () => {
    expect(agruparEntrePasadas([det('z', 'bache', 0, boton(0))], 6)).toEqual([]);
  });
});
