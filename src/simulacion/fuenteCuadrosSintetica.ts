import type { FuenteCuadros, ImagenCodificada } from '../core/puertos/fotos';
import type { Reloj } from '../core/puertos/reloj';
import { codificarBMP } from './bmp';
import { imagenCalleSintetica } from './imagenSintetica';

/**
 * «Cámara» del simulador: una calle sintética que cambia con el tiempo (la
 * semilla depende del segundo), así cada foto de evidencia es distinguible.
 */
export class FuenteCuadrosSintetica implements FuenteCuadros {
  constructor(
    private readonly reloj: Reloj,
    private readonly ancho = 192,
    private readonly alto = 144,
  ) {}

  async capturar(): Promise<ImagenCodificada> {
    const semilla = Math.floor(this.reloj.ahoraMs() / 1000) + 1;
    return codificarBMP(imagenCalleSintetica(this.ancho, this.alto, semilla));
  }
}
