import type { Deteccion, Fuente } from '../core/dominio/deteccion';
import type { EstadoSesion } from '../core/sesion/motorSesion';
import { DESCRIPCION_TIPOS } from '../core/tipos/tipoProblema';

/** 125000 → «2:05». */
export function duracion(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Fecha y hora en Argentina (UTC−3): «30/11/2026 15:05». */
export function fechaHora(ms: number): string {
  const f = new Date(ms - 3 * 3_600_000);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)}/${f.getUTCFullYear()} ${dos(f.getUTCHours())}:${dos(f.getUTCMinutes())}`;
}

export function hora(ms: number): string {
  return fechaHora(ms).slice(11);
}

export const kmh = (ms: number | null): string =>
  ms === null ? '—' : `${(ms * 3.6).toFixed(1).replace('.', ',')} km/h`;

export function distancia(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`;
}

export function tamanio(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export const ETIQUETA_ESTADO: Readonly<Record<EstadoSesion, string>> = {
  detenida: 'Detenida',
  esperando: 'Esperando',
  relevando: 'Relevando',
  pausada: 'En pausa',
};

export const ETIQUETA_FUENTE: Readonly<Record<Fuente, string>> = {
  boton: 'botón',
  impacto: 'golpe',
  esquive: 'esquive',
  vision: 'cámara',
};

export function describirDeteccion(d: Deteccion): string {
  const fuentes = [...new Set(d.candidatos.map((c) => ETIQUETA_FUENTE[c.fuente]))].join(' + ');
  return `${DESCRIPCION_TIPOS[d.tipo].etiqueta} · ${fuentes}`;
}
