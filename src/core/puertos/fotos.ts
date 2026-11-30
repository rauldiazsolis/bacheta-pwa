/** Imagen comprimida (JPEG en el teléfono). */
export interface ImagenCodificada {
  readonly tipoMime: string;
  readonly datos: Uint8Array;
  readonly ancho: number;
  readonly alto: number;
}

/**
 * Entrega cuadros comprimidos de la cámara (o de un video, o sintéticos).
 * Puede responder sin promesa (fuentes sintéticas): así la reproducción
 * instantánea toma cada cuadro en su instante.
 */
export interface FuenteCuadros {
  capturar(): Promise<ImagenCodificada | null> | ImagenCodificada | null;
}

/** Foto de evidencia de un instante dado (del pasado reciente). */
export interface CapturadorFotos {
  iniciar(): Promise<boolean>;
  fotoEn(tObjetivo: number): Promise<(ImagenCodificada & { readonly t: number }) | null>;
  detener(): void;
}
