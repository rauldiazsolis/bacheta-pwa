import type { LecturaGPS, LecturaMovimiento } from '../puertos/sensores';
import type { EventoTecla } from '../puertos/teclas';

/** Un evento de entrada con su origen: lo que se graba y se reproduce. */
export type EventoEntrada =
  | { readonly k: 'gps'; readonly l: LecturaGPS }
  | { readonly k: 'mov'; readonly l: LecturaMovimiento }
  | { readonly k: 'tecla'; readonly e: EventoTecla };

export const tiempoDe = (e: EventoEntrada): number => (e.k === 'tecla' ? e.e.t : e.l.t);

/** Ordena por tiempo conservando el orden original en los empates. */
export function ordenarEventos(eventos: readonly EventoEntrada[]): EventoEntrada[] {
  return eventos
    .map((e, i) => [e, i] as const)
    .sort(([a, i], [b, j]) => tiempoDe(a) - tiempoDe(b) || i - j)
    .map(([e]) => e);
}

/** Mueve todos los tiempos (para que una grabación empiece en 0 o en otro origen). */
export function desplazarEventos(eventos: readonly EventoEntrada[], deltaMs: number): EventoEntrada[] {
  return eventos.map((e) =>
    e.k === 'tecla'
      ? { k: 'tecla', e: { ...e.e, t: e.e.t + deltaMs } }
      : { ...e, l: { ...e.l, t: e.l.t + deltaMs } },
  ) as EventoEntrada[];
}
