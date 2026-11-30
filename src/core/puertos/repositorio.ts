import type { Deteccion } from '../dominio/deteccion';
import type { Sesion } from '../dominio/sesion';
import type { IdPerfil } from '../perfiles/perfiles';
import type { ImagenCodificada } from './fotos';

export interface Foto extends ImagenCodificada {
  readonly id: string;
  readonly sesionId: string;
  readonly deteccionId: string;
  /** Instante del cuadro (Reloj, ms). */
  readonly t: number;
}

export interface MetaGrabacion {
  readonly id: string;
  /** Nombre del archivo exportado (sin extensión). */
  readonly nombre: string;
  readonly creadaFechaHoraMs: number;
  readonly perfil: IdPerfil;
  readonly sesionId: string | null;
  readonly duracionMs: number;
  readonly eventos: number;
  readonly bytesVideo: number;
  readonly tipoMimeVideo: string | null;
  /** false mientras se graba (o si se cortó): igual se puede exportar lo que haya. */
  readonly completa: boolean;
}

/** Trozo de una grabación, guardado a medida que se graba (sobrevive a un cierre inesperado). */
export interface ParteGrabacion {
  readonly grabacionId: string;
  readonly indice: number;
  readonly tipo: 'eventos' | 'video' | 'manifiesto';
  readonly datos: Uint8Array;
}

/** Almacenamiento local (IndexedDB en el teléfono). */
export interface Repositorio {
  guardarSesion(s: Sesion): Promise<void>;
  obtenerSesion(id: string): Promise<Sesion | null>;
  /** Más recientes primero. */
  listarSesiones(): Promise<Sesion[]>;
  /** Borra también sus detecciones y fotos. */
  borrarSesion(id: string): Promise<void>;

  guardarDeteccion(d: Deteccion): Promise<void>;
  obtenerDeteccion(id: string): Promise<Deteccion | null>;
  /** En orden de aparición (t). */
  listarDetecciones(sesionId: string): Promise<Deteccion[]>;
  borrarDeteccion(id: string): Promise<void>;

  guardarFoto(f: Foto): Promise<void>;
  obtenerFoto(id: string): Promise<Foto | null>;
  borrarFoto(id: string): Promise<void>;

  guardarGrabacion(g: MetaGrabacion): Promise<void>;
  obtenerGrabacion(id: string): Promise<MetaGrabacion | null>;
  /** Más recientes primero. */
  listarGrabaciones(): Promise<MetaGrabacion[]>;
  /** Borra también sus partes. */
  borrarGrabacion(id: string): Promise<void>;
  agregarParteGrabacion(p: ParteGrabacion): Promise<void>;
  /** En orden de índice. */
  leerPartesGrabacion(grabacionId: string): Promise<ParteGrabacion[]>;

  leerAjuste(clave: string): Promise<unknown>;
  guardarAjuste(clave: string, valor: unknown): Promise<void>;
}
