import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { LecturaGPS, LecturaMovimiento } from '../puertos/sensores';
import type { EventoTecla } from '../puertos/teclas';
import { esIdPerfil, type IdPerfil } from '../perfiles/perfiles';
import { leerConfigControl, type ConfigControl } from '../control/asignacion';
import type { EventoEntrada } from './eventos';

/**
 * Formato de las grabaciones crudas (decisión 0007): un ZIP con
 *  - `manifiesto.json`: versión, perfil, configuración y datos del video;
 *  - `eventos.jsonl`: un evento por línea (GPS, movimiento, teclas), con el
 *    tiempo en ms desde el inicio de la grabación;
 *  - `video.webm` o `video.mp4` (opcional), sin comprimir de nuevo.
 */
export const FORMATO = 'bacheta-grabacion';
export const VERSION_FORMATO = 1;
export const EXTENSION = '.bacheta.zip';

export interface VideoGrabado {
  readonly tipoMime: string;
  readonly archivo: string;
  /** Instante (ms desde el inicio de la grabación) del primer cuadro del video. */
  readonly inicioMs: number;
}

export interface ManifiestoGrabacion {
  readonly formato: typeof FORMATO;
  readonly version: typeof VERSION_FORMATO;
  readonly versionApp: string;
  readonly nombre: string;
  readonly creadaFechaHoraMs: number;
  readonly perfil: IdPerfil;
  readonly control: ConfigControl;
  readonly duracionMs: number;
  readonly origen: 'real' | 'simulacion';
  /** Escenario del simulador que la generó, si corresponde. */
  readonly escenario: string | null;
  readonly dispositivo: string | null;
  readonly video: VideoGrabado | null;
}

export interface Grabacion {
  readonly manifiesto: ManifiestoGrabacion;
  readonly eventos: readonly EventoEntrada[];
  readonly video: Uint8Array | null;
}

export class ErrorFormato extends Error {
  override readonly name = 'ErrorFormato';
}

// ── Eventos: una línea JSON compacta por evento. JSON conserva los números exactos.

type Tripla = [number, number, number];
const tripla = (v: { x: number; y: number; z: number } | null): Tripla | null => (v ? [v.x, v.y, v.z] : null);

export function eventoALinea(e: EventoEntrada): string {
  if (e.k === 'gps') {
    const l = e.l;
    return JSON.stringify({
      k: 'g',
      t: l.t,
      la: l.latitud,
      lo: l.longitud,
      p: l.precisionM,
      v: l.velocidadMs,
      r: l.rumboGrados,
    });
  }
  if (e.k === 'mov') {
    const l = e.l;
    const r = l.rotacion;
    return JSON.stringify({
      k: 'm',
      t: l.t,
      a: tripla(l.aceleracion),
      g: tripla(l.aceleracionConGravedad),
      r: r ? [r.alfa, r.beta, r.gama] : null,
      i: l.intervaloMs,
    });
  }
  const t = e.e;
  return JSON.stringify({
    k: 't',
    t: t.t,
    ti: t.tipo === 'pulsar' ? 'p' : 's',
    key: t.key,
    code: t.code,
    rep: t.repeticion,
  });
}

const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numeroONulo = (v: unknown): number | null => (esNumero(v) ? v : null);
const vector = (v: unknown) => {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(esNumero)) return null;
  const [x, y, z] = v as Tripla;
  return { x, y, z };
};

export function lineaAEvento(linea: string, numero = 0): EventoEntrada {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(linea) as Record<string, unknown>;
  } catch {
    throw new ErrorFormato(`Línea ${numero} de eventos.jsonl no es JSON válido`);
  }
  if (!esNumero(o.t)) throw new ErrorFormato(`Línea ${numero}: falta la marca de tiempo`);
  if (o.k === 'g') {
    if (!esNumero(o.la) || !esNumero(o.lo) || !esNumero(o.p))
      throw new ErrorFormato(`Línea ${numero}: lectura GPS incompleta`);
    const l: LecturaGPS = {
      t: o.t,
      latitud: o.la,
      longitud: o.lo,
      precisionM: o.p,
      velocidadMs: numeroONulo(o.v),
      rumboGrados: numeroONulo(o.r),
    };
    return { k: 'gps', l };
  }
  if (o.k === 'm') {
    const r = vector(o.r);
    const l: LecturaMovimiento = {
      t: o.t,
      aceleracion: vector(o.a),
      aceleracionConGravedad: vector(o.g),
      rotacion: r ? { alfa: r.x, beta: r.y, gama: r.z } : null,
      intervaloMs: numeroONulo(o.i),
    };
    return { k: 'mov', l };
  }
  if (o.k === 't') {
    if ((o.ti !== 'p' && o.ti !== 's') || typeof o.key !== 'string')
      throw new ErrorFormato(`Línea ${numero}: tecla inválida`);
    const e: EventoTecla = {
      t: o.t,
      tipo: o.ti === 'p' ? 'pulsar' : 'soltar',
      key: o.key,
      code: typeof o.code === 'string' ? o.code : '',
      repeticion: o.rep === true,
    };
    return { k: 'tecla', e };
  }
  throw new ErrorFormato(`Línea ${numero}: tipo de evento desconocido`);
}

export const eventosAJsonl = (eventos: readonly EventoEntrada[]): string =>
  eventos.map((e) => eventoALinea(e) + '\n').join('');

export function jsonlAEventos(texto: string): EventoEntrada[] {
  return texto
    .split('\n')
    .map((l, i) => [l.trim(), i + 1] as const)
    .filter(([l]) => l !== '')
    .map(([l, i]) => lineaAEvento(l, i));
}

// ── Manifiesto

export function leerManifiesto(v: unknown): ManifiestoGrabacion {
  if (typeof v !== 'object' || v === null) throw new ErrorFormato('El manifiesto no es un objeto');
  const m = v as Record<string, unknown>;
  if (m.formato !== FORMATO) throw new ErrorFormato('El archivo no es una grabación de Bacheta');
  if (m.version !== VERSION_FORMATO) {
    throw new ErrorFormato(
      `Versión de grabación no soportada: ${String(m.version)} (esta app lee la ${VERSION_FORMATO})`,
    );
  }
  if (!esIdPerfil(m.perfil)) throw new ErrorFormato('Perfil desconocido en el manifiesto');
  if (!esNumero(m.creadaFechaHoraMs) || !esNumero(m.duracionMs))
    throw new ErrorFormato('Manifiesto incompleto');
  let video: VideoGrabado | null = null;
  if (m.video !== null && m.video !== undefined) {
    const vv = m.video as Record<string, unknown>;
    if (typeof vv.tipoMime !== 'string' || typeof vv.archivo !== 'string' || !esNumero(vv.inicioMs)) {
      throw new ErrorFormato('Datos del video incompletos');
    }
    video = { tipoMime: vv.tipoMime, archivo: vv.archivo, inicioMs: vv.inicioMs };
  }
  return {
    formato: FORMATO,
    version: VERSION_FORMATO,
    versionApp: typeof m.versionApp === 'string' ? m.versionApp : '',
    nombre: typeof m.nombre === 'string' ? m.nombre : 'grabacion',
    creadaFechaHoraMs: m.creadaFechaHoraMs,
    perfil: m.perfil,
    control: leerConfigControl(m.control),
    duracionMs: m.duracionMs,
    origen: m.origen === 'simulacion' ? 'simulacion' : 'real',
    escenario: typeof m.escenario === 'string' ? m.escenario : null,
    dispositivo: typeof m.dispositivo === 'string' ? m.dispositivo : null,
    video,
  };
}

// ── Paquete ZIP

export const extensionVideo = (tipoMime: string): string => (/mp4/i.test(tipoMime) ? 'mp4' : 'webm');

export function empaquetar(g: Grabacion): Uint8Array {
  const archivos: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    'manifiesto.json': strToU8(JSON.stringify(g.manifiesto, null, 2)),
    'eventos.jsonl': strToU8(eventosAJsonl(g.eventos)),
  };
  // El video ya está comprimido: se guarda sin volver a comprimir.
  if (g.video && g.manifiesto.video) archivos[g.manifiesto.video.archivo] = [g.video, { level: 0 }];
  return zipSync(archivos, { level: 6 });
}

export function desempaquetar(bytes: Uint8Array): Grabacion {
  let archivos: Record<string, Uint8Array>;
  try {
    archivos = unzipSync(bytes);
  } catch {
    throw new ErrorFormato('El archivo no es un ZIP válido');
  }
  const manifiestoBytes = archivos['manifiesto.json'];
  const eventosBytes = archivos['eventos.jsonl'];
  if (!manifiestoBytes || !eventosBytes) throw new ErrorFormato('Faltan manifiesto.json o eventos.jsonl');
  let crudo: unknown;
  try {
    crudo = JSON.parse(strFromU8(manifiestoBytes));
  } catch {
    throw new ErrorFormato('manifiesto.json no es JSON válido');
  }
  const manifiesto = leerManifiesto(crudo);
  const video = manifiesto.video ? (archivos[manifiesto.video.archivo] ?? null) : null;
  if (manifiesto.video && !video) throw new ErrorFormato(`Falta el archivo ${manifiesto.video.archivo}`);
  return { manifiesto, eventos: jsonlAEventos(strFromU8(eventosBytes)), video };
}

/** Nombre legible y ordenable: bacheta-2026-11-30-1530-bici. */
export function nombreGrabacion(fechaHoraMs: number, perfil: IdPerfil): string {
  const f = new Date(fechaHoraMs - 3 * 3_600_000); // hora de Argentina (UTC−3, sin horario de verano)
  const dos = (n: number) => String(n).padStart(2, '0');
  return `bacheta-${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}-${dos(f.getUTCHours())}${dos(f.getUTCMinutes())}${dos(f.getUTCSeconds())}-${perfil}`;
}
