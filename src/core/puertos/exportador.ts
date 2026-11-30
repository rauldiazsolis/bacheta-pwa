export type ResultadoCompartir = 'compartido' | 'cancelado' | 'no-soportado';

/** Saca un archivo del teléfono: hoja de compartir de Android o descarga. */
export interface Exportador {
  puedeCompartir(nombre: string, tipoMime: string): boolean;
  compartir(nombre: string, datos: Uint8Array, tipoMime: string): Promise<ResultadoCompartir>;
  descargar(nombre: string, datos: Uint8Array, tipoMime: string): void;
}
