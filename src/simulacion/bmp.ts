import type { ImagenRGBA } from '../core/puertos/imagen';
import type { ImagenCodificada } from '../core/puertos/fotos';

/**
 * Codifica una imagen RGBA como BMP de 24 bits. Sirve para generar fotos
 * sintéticas sin canvas (tests en Node); los navegadores la muestran igual
 * que un JPEG.
 */
export function codificarBMP(img: ImagenRGBA): ImagenCodificada {
  const filaBytes = Math.ceil((img.ancho * 3) / 4) * 4;
  const tamDatos = filaBytes * img.alto;
  const buffer = new ArrayBuffer(54 + tamDatos);
  const v = new DataView(buffer);
  v.setUint8(0, 0x42);
  v.setUint8(1, 0x4d);
  v.setUint32(2, 54 + tamDatos, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, img.ancho, true);
  v.setInt32(22, -img.alto, true); // negativo: filas de arriba hacia abajo
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, tamDatos, true);
  const salida = new Uint8Array(buffer);
  for (let y = 0; y < img.alto; y++) {
    for (let x = 0; x < img.ancho; x++) {
      const i = (y * img.ancho + x) * 4;
      const o = 54 + y * filaBytes + x * 3;
      salida[o] = img.datos[i + 2] ?? 0;
      salida[o + 1] = img.datos[i + 1] ?? 0;
      salida[o + 2] = img.datos[i] ?? 0;
    }
  }
  return { tipoMime: 'image/bmp', datos: salida, ancho: img.ancho, alto: img.alto };
}
