import type { Reloj } from '../core/puertos/reloj';
import type { Sonido } from '../core/puertos/sonido';
import type { Tono } from '../core/sonido/tonos';

/** Sonido que no suena: registra los tonos (tests y simulación instantánea). */
export class SonidoRegistro implements Sonido {
  readonly tonos: { readonly t: number; readonly tono: Tono }[] = [];

  constructor(private readonly reloj: Reloj | null = null) {}

  async desbloquear(): Promise<void> {}

  reproducir(tono: Tono): void {
    this.tonos.push({ t: this.reloj?.ahoraMs() ?? 0, tono });
  }
}
