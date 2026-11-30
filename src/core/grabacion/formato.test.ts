import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { CONFIG_CONTROL_POR_DEFECTO } from '../control/asignacion';
import type { EventoEntrada } from './eventos';
import {
  ErrorFormato,
  FORMATO,
  VERSION_FORMATO,
  desempaquetar,
  empaquetar,
  eventosAJsonl,
  jsonlAEventos,
  nombreGrabacion,
  type Grabacion,
} from './formato';

const eventos: EventoEntrada[] = [
  {
    k: 'gps',
    l: {
      t: 0,
      latitud: -26.830312345678,
      longitud: -65.20381234,
      precisionM: 4.2,
      velocidadMs: null,
      rumboGrados: 12.5,
    },
  },
  {
    k: 'mov',
    l: {
      t: 16.6,
      aceleracion: { x: 0.1, y: -0.2, z: 1e-7 },
      aceleracionConGravedad: { x: 0.1, y: 9.6, z: 0.3 },
      rotacion: { alfa: 1, beta: 2, gama: -3.25 },
      intervaloMs: 16,
    },
  },
  {
    k: 'mov',
    l: { t: 33, aceleracion: null, aceleracionConGravedad: null, rotacion: null, intervaloMs: null },
  },
  { k: 'tecla', e: { t: 40, tipo: 'pulsar', key: 'Enter', code: 'Enter', repeticion: false } },
  { k: 'tecla', e: { t: 140, tipo: 'soltar', key: 'BotonPantalla1', code: 'Pantalla', repeticion: true } },
];

const grabacion = (video: Uint8Array | null): Grabacion => ({
  manifiesto: {
    formato: FORMATO,
    version: VERSION_FORMATO,
    versionApp: '0.2.0',
    nombre: 'bacheta-prueba',
    creadaFechaHoraMs: Date.UTC(2026, 10, 30, 18),
    perfil: 'bici',
    control: CONFIG_CONTROL_POR_DEFECTO,
    duracionMs: 120_000,
    origen: 'real',
    escenario: null,
    dispositivo: 'motorola edge 40',
    video: video ? { tipoMime: 'video/webm;codecs=vp9', archivo: 'video.webm', inicioMs: 85 } : null,
  },
  eventos,
  video,
});

describe('formato de grabación', () => {
  it('los eventos van y vuelven por JSONL exactos', () => {
    const texto = eventosAJsonl(eventos);
    expect(texto.split('\n')).toHaveLength(eventos.length + 1);
    expect(jsonlAEventos(texto)).toEqual(eventos);
  });

  it('el ZIP va y vuelve igual, con y sin video', () => {
    const video = new Uint8Array(5000).map((_, i) => (i * 7) % 256);
    expect(desempaquetar(empaquetar(grabacion(video)))).toEqual(grabacion(video));
    expect(desempaquetar(empaquetar(grabacion(null)))).toEqual(grabacion(null));
  });

  it('rechaza archivos que no son grabaciones o de otra versión', () => {
    expect(() => desempaquetar(new Uint8Array([1, 2, 3]))).toThrow(ErrorFormato);
    const zip = (manifiesto: unknown, extra: Record<string, Uint8Array> = {}) =>
      zipSync({
        'manifiesto.json': strToU8(JSON.stringify(manifiesto)),
        'eventos.jsonl': strToU8(''),
        ...extra,
      });
    const base = grabacion(null).manifiesto;
    expect(() => desempaquetar(zip({ ...base, formato: 'otro' }))).toThrow(/no es una grabación/);
    expect(() => desempaquetar(zip({ ...base, version: 2 }))).toThrow(/Versión de grabación no soportada: 2/);
    expect(() => desempaquetar(zip({ ...base, perfil: 'moto' }))).toThrow(/Perfil/);
    expect(() =>
      desempaquetar(zip({ ...base, video: { tipoMime: 'video/webm', archivo: 'video.webm', inicioMs: 0 } })),
    ).toThrow(/Falta el archivo video.webm/);
    expect(() => desempaquetar(zipSync({ 'eventos.jsonl': strToU8('') }))).toThrow(/Faltan/);
  });

  it('rechaza líneas de eventos inválidas indicando la línea', () => {
    expect(() => jsonlAEventos('{"k":"g","t":1,"la":1,"lo":2,"p":3}\n{roto')).toThrow(/Línea 2/);
    expect(() => jsonlAEventos('{"k":"x","t":1}')).toThrow(/desconocido/);
    expect(() => jsonlAEventos('{"k":"g","la":1}')).toThrow(/marca de tiempo/);
  });

  it('arma un nombre legible en hora de Argentina', () => {
    expect(nombreGrabacion(Date.UTC(2026, 10, 30, 18, 5, 9), 'caminando')).toBe(
      'bacheta-2026-11-30-150509-caminando',
    );
  });
});
