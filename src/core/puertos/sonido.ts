import type { Tono } from '../sonido/tonos';

/** Feedback auditivo: el usuario no tiene que mirar la pantalla. */
export interface Sonido {
  /** Habilita el audio; el navegador lo exige tras un toque del usuario. */
  desbloquear(): Promise<void>;
  reproducir(tono: Tono): void;
}
