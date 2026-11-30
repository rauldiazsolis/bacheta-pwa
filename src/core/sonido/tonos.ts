/** Catálogo de tonos: cada evento tiene un sonido distinto y corto. */

export const TONOS = [
  'sesion-iniciada',
  'gps-listo',
  'relevando',
  'pausa',
  'sesion-detenida',
  'marca-1',
  'marca-2',
  'impacto',
  'esquive',
  'deshacer',
  'nada-que-deshacer',
  'aviso',
  'grabacion-terminada',
] as const;

export type Tono = (typeof TONOS)[number];

export interface Nota {
  readonly frecuenciaHz: number;
  readonly duracionMs: number;
  /** Silencio después de la nota (ms). */
  readonly pausaMs: number;
}

const n = (frecuenciaHz: number, duracionMs: number, pausaMs = 40): Nota => ({
  frecuenciaHz,
  duracionMs,
  pausaMs,
});

export const NOTAS: Readonly<Record<Tono, readonly Nota[]>> = {
  'sesion-iniciada': [n(523, 120), n(659, 160)],
  'gps-listo': [n(880, 70), n(880, 70)],
  // Ascendente = arranca; descendente = pausa.
  relevando: [n(523, 90), n(659, 90), n(784, 140)],
  pausa: [n(784, 110), n(523, 180)],
  'sesion-detenida': [n(784, 120), n(659, 120), n(523, 260)],
  'marca-1': [n(1000, 140)],
  'marca-2': [n(700, 90), n(700, 90)],
  impacto: [n(1500, 45)],
  esquive: [n(1200, 40, 30), n(1350, 40)],
  deshacer: [n(440, 120), n(330, 200)],
  'nada-que-deshacer': [n(250, 320)],
  aviso: [n(330, 150), n(660, 150), n(330, 150)],
  'grabacion-terminada': [n(660, 110), n(880, 110), n(660, 160)],
};

/** Duración total de un tono (ms). */
export const duracionTono = (tono: Tono): number =>
  NOTAS[tono].reduce((s, nota) => s + nota.duracionMs + nota.pausaMs, 0);
