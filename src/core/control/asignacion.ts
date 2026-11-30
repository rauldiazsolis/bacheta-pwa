import type { EventoTecla } from '../puertos/teclas';
import { IDS_PERFIL, type IdPerfil } from '../perfiles/perfiles';
import { esTipoProblema, type TipoProblema } from '../tipos/tipoProblema';

export type IdBoton = 1 | 2;
export const IDS_BOTON: readonly IdBoton[] = [1, 2];

export interface TeclaAsignada {
  readonly key: string;
  /** Vacío = cualquier `code` (algunos controles no lo mandan). */
  readonly code: string;
  /** false si el control no manda «soltar» (lo detecta «Detectar tecla»). */
  readonly emiteSoltar: boolean;
}

export interface ConfigControl {
  /** Control de un solo botón: el botón 1 usa doble clic para el tipo del botón 2. */
  readonly modoUnBoton: boolean;
  readonly teclas: Readonly<Record<IdBoton, readonly TeclaAsignada[]>>;
  readonly tipos: Readonly<Record<IdPerfil, Readonly<Record<IdBoton, TipoProblema>>>>;
  readonly dobleClicMs: number;
  readonly mantenerMs: number;
}

/** `key` que mandan los botones en pantalla (no existen en un teclado real). */
export const TECLA_PANTALLA: Readonly<Record<IdBoton, string>> = { 1: 'BotonPantalla1', 2: 'BotonPantalla2' };
export const CODE_PANTALLA = 'Pantalla';

const tecla = (key: string): TeclaAsignada => ({ key, code: '', emiteSoltar: true });

export const CONFIG_CONTROL_POR_DEFECTO: ConfigControl = {
  modoUnBoton: false,
  teclas: {
    1: ['Enter', 'PageDown', 'ArrowRight', 'ArrowDown'].map(tecla),
    2: ['PageUp', 'ArrowLeft', 'ArrowUp'].map(tecla),
  },
  tipos: {
    bici: { 1: 'bache', 2: 'agua' },
    caminando: { 1: 'vereda-rota', 2: 'agua' },
    auto: { 1: 'bache', 2: 'agua' },
  },
  dobleClicMs: 400,
  mantenerMs: 800,
};

/** Teclas que Android consume antes que Chrome (Fase 0.5): no sirven como control. */
export const TECLAS_NO_SOPORTADAS: readonly string[] = [
  'AudioVolumeUp',
  'AudioVolumeDown',
  'AudioVolumeMute',
];

const coincide = (asignada: TeclaAsignada, e: Pick<EventoTecla, 'key' | 'code'>) =>
  asignada.key === e.key && (asignada.code === '' || asignada.code === e.code);

export interface TeclaResuelta {
  readonly boton: IdBoton;
  readonly emiteSoltar: boolean;
}

/** A qué botón corresponde un evento, o null si la tecla no está asignada. */
export function botonDeTecla(
  config: ConfigControl,
  e: Pick<EventoTecla, 'key' | 'code'>,
): TeclaResuelta | null {
  for (const boton of IDS_BOTON) {
    if (e.code === CODE_PANTALLA && e.key === TECLA_PANTALLA[boton]) return { boton, emiteSoltar: true };
  }
  // Primero una asignación con el mismo `code`; después las que aceptan cualquiera.
  for (const exacta of [true, false]) {
    for (const boton of IDS_BOTON) {
      const asignada = config.teclas[boton].find((a) => coincide(a, e) && (a.code !== '') === exacta);
      if (asignada) return { boton, emiteSoltar: asignada.emiteSoltar };
    }
  }
  return null;
}

/** Asigna la tecla a un botón (quitándola del otro si la tenía). */
export function asignarTecla(config: ConfigControl, boton: IdBoton, nueva: TeclaAsignada): ConfigControl {
  const misma = (a: TeclaAsignada) => a.key === nueva.key && a.code === nueva.code;
  const teclas = {
    1: config.teclas[1].filter((a) => !misma(a)),
    2: config.teclas[2].filter((a) => !misma(a)),
  };
  teclas[boton] = [nueva, ...teclas[boton]];
  return { ...config, teclas };
}

export function cambiarTipo(
  config: ConfigControl,
  perfil: IdPerfil,
  boton: IdBoton,
  tipo: TipoProblema,
): ConfigControl {
  return { ...config, tipos: { ...config.tipos, [perfil]: { ...config.tipos[perfil], [boton]: tipo } } };
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function leerTeclas(v: unknown): TeclaAsignada[] | null {
  if (!Array.isArray(v)) return null;
  const res: TeclaAsignada[] = [];
  for (const t of v) {
    if (!esObjeto(t) || typeof t.key !== 'string' || typeof t.code !== 'string') return null;
    res.push({ key: t.key, code: t.code, emiteSoltar: t.emiteSoltar !== false });
  }
  return res;
}

/** Lee una configuración guardada; lo que no sea válido toma el valor por defecto. */
export function leerConfigControl(v: unknown): ConfigControl {
  const def = CONFIG_CONTROL_POR_DEFECTO;
  if (!esObjeto(v)) return def;
  const teclas = esObjeto(v.teclas) ? v.teclas : {};
  const tiposLeidos = esObjeto(v.tipos) ? v.tipos : {};
  const tipos = { ...def.tipos };
  for (const perfil of IDS_PERFIL) {
    const t = tiposLeidos[perfil];
    if (esObjeto(t) && esTipoProblema(t['1']) && esTipoProblema(t['2']))
      tipos[perfil] = { 1: t['1'], 2: t['2'] };
  }
  const numero = (x: unknown, porDefecto: number) =>
    typeof x === 'number' && x > 0 && x < 5000 ? x : porDefecto;
  return {
    modoUnBoton: v.modoUnBoton === true,
    teclas: { 1: leerTeclas(teclas['1']) ?? def.teclas[1], 2: leerTeclas(teclas['2']) ?? def.teclas[2] },
    tipos,
    dobleClicMs: numero(v.dobleClicMs, def.dobleClicMs),
    mantenerMs: numero(v.mantenerMs, def.mantenerMs),
  };
}
