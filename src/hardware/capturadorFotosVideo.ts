import type { CapturadorFotos, ImagenCodificada } from '../core/puertos/fotos';

/**
 * Fotos de evidencia al reproducir una grabación real: busca el cuadro del
 * instante pedido en el video grabado. Las fotos no influyen en las
 * detecciones, así que la reproducción sigue siendo determinista.
 */
export class CapturadorFotosVideo implements CapturadorFotos {
  private video: HTMLVideoElement | null = null;
  private url: string | null = null;
  private cola: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly datos: Uint8Array,
    private readonly tipoMime: string,
    /** Instante (ms de la grabación) del primer cuadro. */
    private readonly inicioMs: number,
  ) {}

  async iniciar(): Promise<boolean> {
    this.url = URL.createObjectURL(
      new Blob([this.datos as Uint8Array<ArrayBuffer>], { type: this.tipoMime }),
    );
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = this.url;
    this.video = video;
    return new Promise((resolver) => {
      video.addEventListener('loadeddata', () => resolver(true), { once: true });
      video.addEventListener('error', () => resolver(false), { once: true });
    });
  }

  fotoEn(tObjetivo: number): Promise<(ImagenCodificada & { t: number }) | null> {
    // Una búsqueda por vez: el elemento de video es uno solo.
    const tarea = this.cola.then(() => this.buscar(tObjetivo));
    this.cola = tarea.catch(() => null);
    return tarea;
  }

  detener(): void {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.video = null;
  }

  private async buscar(tObjetivo: number): Promise<(ImagenCodificada & { t: number }) | null> {
    const video = this.video;
    if (!video) return null;
    const segundos = Math.max(0, (tObjetivo - this.inicioMs) / 1000);
    await new Promise<void>((resolver) => {
      video.addEventListener('seeked', () => resolver(), { once: true });
      video.currentTime = Number.isFinite(video.duration) ? Math.min(segundos, video.duration) : segundos;
    });
    const lienzo = document.createElement('canvas');
    lienzo.width = video.videoWidth;
    lienzo.height = video.videoHeight;
    lienzo.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', 0.7));
    if (!blob) return null;
    return {
      t: tObjetivo,
      tipoMime: 'image/jpeg',
      datos: new Uint8Array(await blob.arrayBuffer()),
      ancho: lienzo.width,
      alto: lienzo.height,
    };
  }
}
