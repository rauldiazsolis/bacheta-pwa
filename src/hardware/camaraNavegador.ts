import type { FuenteCamara, ImagenRGBA, InfoCamara } from '../core/puertos/imagen';
import type { FuenteCuadros, ImagenCodificada } from '../core/puertos/fotos';

export interface ResolucionCamara {
  readonly ancho: number;
  readonly alto: number;
}

/** 720p para uso normal; 480p mientras se graba un tramo (decisión 11 del plan de la Fase 1). */
export const RESOLUCION_NORMAL: ResolucionCamara = { ancho: 1280, alto: 720 };
export const RESOLUCION_GRABACION: ResolucionCamara = { ancho: 854, alto: 480 };

/** Cámara trasera con getUserMedia; los cuadros se escalan con un canvas. */
export class CamaraNavegador implements FuenteCamara {
  private flujo: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private lienzo: HTMLCanvasElement | null = null;

  constructor(private resolucion: ResolucionCamara = RESOLUCION_NORMAL) {}

  /** El flujo en uso (para grabarlo con MediaRecorder), o null si la cámara está apagada. */
  get flujoActual(): MediaStream | null {
    return this.flujo;
  }

  /** Cambia la resolución pedida; se aplica en el próximo `iniciar`. */
  usarResolucion(resolucion: ResolucionCamara): void {
    this.resolucion = resolucion;
  }

  async iniciar(): Promise<InfoCamara> {
    this.detener();
    const flujo = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: this.resolucion.ancho },
        height: { ideal: this.resolucion.alto },
      },
    });
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = flujo;
    await video.play();
    this.flujo = flujo;
    this.video = video;

    const pista = flujo.getVideoTracks()[0];
    const ajustes = pista?.getSettings() ?? {};
    const capacidades = (pista?.getCapabilities?.() ?? {}) as MediaTrackCapabilities;
    return {
      anchoActual: ajustes.width ?? video.videoWidth,
      altoActual: ajustes.height ?? video.videoHeight,
      anchoMaximo: capacidades.width?.max ?? null,
      altoMaximo: capacidades.height?.max ?? null,
      fpsMaximo: capacidades.frameRate?.max ?? null,
    };
  }

  capturar(ancho: number, alto: number): ImagenRGBA | null {
    const video = this.video;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    this.lienzo ??= document.createElement('canvas');
    const lienzo = this.lienzo;
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, ancho, alto);
    return { ancho, alto, datos: ctx.getImageData(0, 0, ancho, alto).data };
  }

  /** Cuadro actual en JPEG, al tamaño nativo del video. */
  async capturarJPEG(calidad = 0.7): Promise<ImagenCodificada | null> {
    const video = this.video;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    const ancho = video.videoWidth;
    const alto = video.videoHeight;
    if (!ancho || !alto) return null;
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.getContext('2d')?.drawImage(video, 0, 0, ancho, alto);
    const blob = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/jpeg', calidad));
    if (!blob) return null;
    return { tipoMime: 'image/jpeg', datos: new Uint8Array(await blob.arrayBuffer()), ancho, alto };
  }

  /** La cámara vista como fuente de cuadros comprimidos (fotos de evidencia). */
  comoFuenteCuadros(calidad = 0.7): FuenteCuadros {
    return { capturar: () => this.capturarJPEG(calidad) };
  }

  detener(): void {
    this.flujo?.getTracks().forEach((pista) => pista.stop());
    this.flujo = null;
    if (this.video) this.video.srcObject = null;
    this.video = null;
  }
}
