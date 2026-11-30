import type { GrabadoraVideo } from '../core/puertos/video';

/** Formatos en orden de preferencia; Chrome para Android graba WebM y, en versiones nuevas, MP4. */
const TIPOS = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export interface OpcionesGrabadoraVideo {
  /** Bits por segundo: 1 Mbps ≈ 15 MB cada 2 minutos en 480p. */
  readonly bitsPorSegundo?: number;
  /** Cada cuánto entrega un trozo (ms). */
  readonly trozoMs?: number;
}

/** Graba el flujo de la cámara con MediaRecorder, en trozos que se guardan a medida que llegan. */
export class GrabadoraVideoNavegador implements GrabadoraVideo {
  private grabadora: MediaRecorder | null = null;
  private ultimo: Promise<void> = Promise.resolve();

  constructor(
    private readonly flujo: () => MediaStream | null,
    private readonly opciones: OpcionesGrabadoraVideo = {},
  ) {}

  static tipoSoportado(): string | null {
    if (typeof MediaRecorder === 'undefined') return null;
    return TIPOS.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
  }

  async iniciar(alRecibirParte: (datos: Uint8Array) => void): Promise<{ tipoMime: string } | null> {
    const flujo = this.flujo();
    const tipo = GrabadoraVideoNavegador.tipoSoportado();
    if (!flujo || !tipo) return null;
    const grabadora = new MediaRecorder(flujo, {
      mimeType: tipo,
      videoBitsPerSecond: this.opciones.bitsPorSegundo ?? 1_000_000,
    });
    // Los trozos se entregan en orden aunque convertirlos sea asíncrono.
    grabadora.addEventListener('dataavailable', (e) => {
      const blob = e.data;
      this.ultimo = this.ultimo.then(async () => {
        if (blob.size > 0) alRecibirParte(new Uint8Array(await blob.arrayBuffer()));
      });
    });
    const empezo = new Promise<void>((resolver) =>
      grabadora.addEventListener('start', () => resolver(), { once: true }),
    );
    grabadora.start(this.opciones.trozoMs ?? 2000);
    await empezo;
    this.grabadora = grabadora;
    return { tipoMime: grabadora.mimeType || tipo };
  }

  async detener(): Promise<void> {
    const grabadora = this.grabadora;
    this.grabadora = null;
    if (!grabadora || grabadora.state === 'inactive') return;
    const termino = new Promise<void>((resolver) =>
      grabadora.addEventListener('stop', () => resolver(), { once: true }),
    );
    grabadora.stop();
    await termino;
    await this.ultimo;
  }
}
