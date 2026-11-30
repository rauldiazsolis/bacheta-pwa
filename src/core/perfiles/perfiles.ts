/**
 * Perfiles de relevamiento y sus parámetros. Todos los valores son
 * iniciales (docs/algoritmos.md): se ajustan con las grabaciones reales.
 */

export const IDS_PERFIL = ['bici', 'caminando', 'auto'] as const;
export type IdPerfil = (typeof IDS_PERFIL)[number];

export interface ParametrosArranque {
  /** Velocidad que hay que superar para arrancar (km/h). */
  readonly velocidadArranqueKmh: number;
  /** Tiempo continuo por encima de esa velocidad (s). 0 = basta una lectura. */
  readonly segundosArranque: number;
  /** Velocidad por debajo de la cual se pausa (km/h). */
  readonly velocidadPausaKmh: number;
  /** Tiempo continuo por debajo de esa velocidad para pausar (s). */
  readonly segundosPausa: number;
  /** Lecturas con precisión peor que esta se descartan (m). */
  readonly precisionMaximaM: number;
  /** Precisión exigida a las lecturas seguidas antes de habilitar el arranque (m). */
  readonly precisionListoM: number;
  /** Lecturas seguidas con `precisionListoM` para considerar el GPS listo. */
  readonly lecturasListo: number;
  /** Desplazamiento neto mínimo para arrancar (m); también ≥ la precisión actual. 0 = no se exige. */
  readonly desplazamientoArranqueM: number;
  /** Si en `segundosPausa` el desplazamiento neto es menor a esto, se pausa (m). null = no se usa. */
  readonly desplazamientoPausaM: number | null;
}

export interface ParametrosImpactos {
  readonly activo: boolean;
  /** Constante de tiempo del paso bajo que estima la gravedad (s). */
  readonly constanteGravedadS: number;
  /** Duración de la ventana de la línea base RMS (s). */
  readonly ventanaRmsS: number;
  /** La ventana de la línea base termina este tiempo antes del instante evaluado (s). */
  readonly margenRmsS: number;
  /** Mínimo de datos en la ventana para empezar a detectar (s). */
  readonly ventanaMinimaS: number;
  /** Multiplicador de la línea base: p = |a_v| − k · RMS. */
  readonly k: number;
  /** Pico mínimo para ser candidato (m/s²). */
  readonly picoMinimo: number;
  /** Piso de velocidad para normalizar la severidad (m/s). */
  readonly velocidadMinimaMs: number;
  /** Tiempo tras un impacto en el que no se cuenta otro (s). */
  readonly refractariaS: number;
  /** Duración máxima de un mismo golpe antes de cerrarlo (s). */
  readonly duracionMaximaGolpeS: number;
  /** Confianza que aporta un impacto al agrupamiento. */
  readonly confianza: number;
}

export interface ParametrosEsquive {
  readonly activo: boolean;
  /** Tasa de giro que inicia una maniobra (°/s). */
  readonly tasaGiroUmbralGradosS: number;
  /** El rumbo tiene que volver a ± esto del inicial (°). */
  readonly toleranciaRumboGrados: number;
  /** La maniobra tiene que alejarse al menos esto del rumbo inicial (°); al volver, desandar al menos la mitad. */
  readonly desvioMinimoGrados: number;
  /** Tiempo máximo para volver al rumbo (s). */
  readonly ventanaS: number;
  /** Cambio máximo del rumbo GPS entre el inicio y el fin (°). */
  readonly cambioRumboGpsMaximoGrados: number;
  /** Proyección de la ubicación hacia adelante desde el inicio (m). */
  readonly proyeccionM: number;
  readonly confianza: number;
}

export interface ParametrosGeo {
  /** Por encima de esta velocidad se confía en el rumbo del GPS (m/s). */
  readonly velocidadRumboMs: number;
  /** Máximo que se extrapola la posición después de la última lectura (s). */
  readonly extrapolacionMaximaS: number;
  /** Distancia sobre el recorrido para agrupar dentro de una pasada (m). */
  readonly agrupamientoPasadaM: number;
  /** Distancia GPS para agrupar entre pasadas o sesiones (m). */
  readonly agrupamientoEntrePasadasM: number;
}

export interface ParametrosFoto {
  /** Distancia por delante de la rueda a la que se quiere ver el bache en la foto de un impacto (m). */
  readonly distanciaFotoImpactoM: number;
  /** Adelanto de la foto de una marca manual (s). */
  readonly adelantoFotoMarcaS: number;
}

export interface Perfil {
  readonly id: IdPerfil;
  readonly nombre: string;
  readonly arranque: ParametrosArranque;
  readonly impactos: ParametrosImpactos;
  readonly esquive: ParametrosEsquive;
  readonly geo: ParametrosGeo;
  readonly foto: ParametrosFoto;
}

const IMPACTOS_BASE: ParametrosImpactos = {
  activo: true,
  constanteGravedadS: 0.5,
  ventanaRmsS: 2,
  margenRmsS: 0.25,
  ventanaMinimaS: 1,
  k: 3,
  picoMinimo: 3,
  velocidadMinimaMs: 2,
  refractariaS: 0.5,
  duracionMaximaGolpeS: 0.15,
  confianza: 0.6,
};

const ESQUIVE_BASE: ParametrosEsquive = {
  activo: true,
  tasaGiroUmbralGradosS: 60,
  toleranciaRumboGrados: 20,
  desvioMinimoGrados: 25,
  ventanaS: 2,
  cambioRumboGpsMaximoGrados: 20,
  proyeccionM: 2,
  confianza: 0.4,
};

const GEO_BASE: ParametrosGeo = {
  velocidadRumboMs: 2,
  extrapolacionMaximaS: 2,
  agrupamientoPasadaM: 1.5,
  agrupamientoEntrePasadasM: 6,
};

const FOTO_BASE: ParametrosFoto = { distanciaFotoImpactoM: 2.5, adelantoFotoMarcaS: 0.5 };

export const PERFILES: Readonly<Record<IdPerfil, Perfil>> = {
  bici: {
    id: 'bici',
    nombre: 'Bici',
    arranque: {
      velocidadArranqueKmh: 6,
      segundosArranque: 3,
      velocidadPausaKmh: 3,
      segundosPausa: 5,
      precisionMaximaM: 25,
      precisionListoM: 15,
      lecturasListo: 3,
      desplazamientoArranqueM: 0,
      desplazamientoPausaM: null,
    },
    impactos: IMPACTOS_BASE,
    esquive: ESQUIVE_BASE,
    geo: GEO_BASE,
    foto: FOTO_BASE,
  },
  caminando: {
    id: 'caminando',
    nombre: 'Caminando',
    arranque: {
      velocidadArranqueKmh: 2.5,
      segundosArranque: 0,
      velocidadPausaKmh: 1,
      segundosPausa: 8,
      precisionMaximaM: 15,
      precisionListoM: 15,
      lecturasListo: 3,
      desplazamientoArranqueM: 8,
      desplazamientoPausaM: 3,
    },
    // Los pasos generan picos de ~2,5 m/s² (Fase 0.5): sin impactos ni esquives.
    impactos: { ...IMPACTOS_BASE, activo: false },
    esquive: { ...ESQUIVE_BASE, activo: false },
    geo: GEO_BASE,
    foto: FOTO_BASE,
  },
  auto: {
    id: 'auto',
    nombre: 'Auto',
    arranque: {
      velocidadArranqueKmh: 10,
      segundosArranque: 3,
      velocidadPausaKmh: 5,
      segundosPausa: 5,
      precisionMaximaM: 25,
      precisionListoM: 15,
      lecturasListo: 3,
      desplazamientoArranqueM: 0,
      desplazamientoPausaM: null,
    },
    impactos: { ...IMPACTOS_BASE, picoMinimo: 4 },
    esquive: ESQUIVE_BASE,
    geo: GEO_BASE,
    foto: FOTO_BASE,
  },
};

export function esIdPerfil(valor: unknown): valor is IdPerfil {
  return typeof valor === 'string' && (IDS_PERFIL as readonly string[]).includes(valor);
}

export const kmhAMs = (kmh: number): number => kmh / 3.6;
export const msAKmh = (ms: number): number => ms * 3.6;
