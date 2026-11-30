import type { IdPerfil } from '../perfiles/perfiles';

/** De dónde vienen los datos de la sesión. */
export type OrigenSesion = 'real' | 'reproduccion' | 'simulacion';

export interface Sesion {
  readonly id: string;
  readonly perfil: IdPerfil;
  readonly origen: OrigenSesion;
  /** Nombre de la grabación o del escenario reproducido, si corresponde. */
  readonly fuenteDatos: string | null;
  readonly inicioFechaHoraMs: number;
  readonly finFechaHoraMs: number | null;
  /** Distancia relevada (m). */
  readonly distanciaM: number;
  /** Id de la grabación hecha durante la sesión, si se grabó. */
  readonly grabacionId: string | null;
}
