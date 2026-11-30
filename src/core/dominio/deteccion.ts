import type { TipoProblema } from '../tipos/tipoProblema';

/** Quién generó un candidato. */
export const FUENTES = ['boton', 'impacto', 'esquive', 'vision'] as const;
export type Fuente = (typeof FUENTES)[number];

export const ESTADOS_DETECCION = ['pendiente', 'confirmada', 'descartada'] as const;
export type EstadoDeteccion = (typeof ESTADOS_DETECCION)[number];

export interface Ubicacion {
  readonly latitud: number;
  readonly longitud: number;
  /** Precisión de la última lectura GPS usada (m). */
  readonly precisionM: number;
}

/** Un aviso individual de una fuente, antes de agruparse. */
export interface Candidato {
  readonly fuente: Fuente;
  /** Marca de tiempo del Reloj (ms). */
  readonly t: number;
  readonly confianza: number;
  /** Solo impactos: pico normalizado por velocidad (1/s). */
  readonly severidad: number | null;
}

/**
 * Un problema registrado en una sesión: uno o más candidatos del mismo tipo
 * agrupados. Las automáticas quedan pendientes hasta la revisión.
 */
export interface Deteccion {
  readonly id: string;
  readonly sesionId: string;
  readonly tipo: TipoProblema;
  /** Tipo con que se detectó, si en la revisión se reclasificó. */
  readonly tipoOriginal: TipoProblema | null;
  readonly estado: EstadoDeteccion;
  readonly candidatos: readonly Candidato[];
  /** Confianza combinada: 1 − Π(1 − cᵢ). */
  readonly confianza: number;
  /** Instante del primer candidato (Reloj, ms). */
  readonly t: number;
  readonly fechaHoraMs: number;
  /** null si todavía no había GPS. */
  readonly ubicacion: Ubicacion | null;
  /** Distancia recorrida en la sesión al momento de la detección (m). */
  readonly odometroM: number;
  /** Mayor severidad entre los impactos agrupados. */
  readonly severidad: number | null;
  readonly fotoId: string | null;
}

export const fuentesDe = (d: Pick<Deteccion, 'candidatos'>): Fuente[] => [
  ...new Set(d.candidatos.map((c) => c.fuente)),
];

export const esManual = (d: Pick<Deteccion, 'candidatos'>): boolean =>
  d.candidatos.some((c) => c.fuente === 'boton');
