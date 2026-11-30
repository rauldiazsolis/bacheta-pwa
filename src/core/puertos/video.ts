/** Graba el video de la cámara en trozos (MediaRecorder en el teléfono). */
export interface GrabadoraVideo {
  /**
   * Empieza a grabar; cada trozo llega por `alRecibirParte` en orden.
   * Devuelve el tipo de video, o null si no se pudo (sin cámara o sin soporte).
   */
  iniciar(alRecibirParte: (datos: Uint8Array) => void): Promise<{ readonly tipoMime: string } | null>;
  /** Termina y espera el último trozo. */
  detener(): Promise<void>;
}
