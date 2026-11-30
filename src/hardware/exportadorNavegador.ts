import type { Exportador, ResultadoCompartir } from '../core/puertos/exportador';

interface NavegadorCompartir {
  canShare?: (datos: { files: File[] }) => boolean;
  share?: (datos: { files: File[]; title?: string }) => Promise<void>;
}

const aArchivo = (nombre: string, datos: Uint8Array, tipoMime: string) =>
  new File([datos as Uint8Array<ArrayBuffer>], nombre, { type: tipoMime });

/**
 * Compartir con la hoja de Android (Drive, WhatsApp, Gmail…) usando la Web
 * Share API con archivos; si no está, descarga a «Descargas».
 */
export class ExportadorNavegador implements Exportador {
  constructor(private readonly nav: NavegadorCompartir = navigator as NavegadorCompartir) {}

  puedeCompartir(nombre: string, tipoMime: string): boolean {
    try {
      return (
        !!this.nav.share && !!this.nav.canShare?.({ files: [aArchivo(nombre, new Uint8Array(1), tipoMime)] })
      );
    } catch {
      return false;
    }
  }

  async compartir(nombre: string, datos: Uint8Array, tipoMime: string): Promise<ResultadoCompartir> {
    if (!this.puedeCompartir(nombre, tipoMime) || !this.nav.share) return 'no-soportado';
    try {
      await this.nav.share({ files: [aArchivo(nombre, datos, tipoMime)], title: nombre });
      return 'compartido';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
      return 'no-soportado';
    }
  }

  descargar(nombre: string, datos: Uint8Array, tipoMime: string): void {
    const url = URL.createObjectURL(new Blob([datos as Uint8Array<ArrayBuffer>], { type: tipoMime }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
