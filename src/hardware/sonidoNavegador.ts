import type { Sonido } from '../core/puertos/sonido';
import { NOTAS, type Tono } from '../core/sonido/tonos';

/** Mínimo de Web Audio que se usa (permite probarlo con un doble). */
export interface ContextoAudio {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
}

/** Tonos con Web Audio: osciladores senoidales con una envolvente corta para que no hagan clic. */
export class SonidoNavegador implements Sonido {
  private contexto: ContextoAudio | null = null;

  constructor(private readonly crear: () => ContextoAudio = () => new AudioContext()) {}

  async desbloquear(): Promise<void> {
    this.contexto ??= this.crear();
    if (this.contexto.state !== 'running') await this.contexto.resume();
  }

  reproducir(tono: Tono): void {
    const ctx = this.contexto;
    if (!ctx) return;
    let inicio = ctx.currentTime + 0.01;
    for (const nota of NOTAS[tono]) {
      const osc = ctx.createOscillator();
      const ganancia = ctx.createGain();
      const fin = inicio + nota.duracionMs / 1000;
      osc.type = 'sine';
      osc.frequency.value = nota.frecuenciaHz;
      ganancia.gain.setValueAtTime(0, inicio);
      ganancia.gain.linearRampToValueAtTime(0.6, inicio + 0.01);
      ganancia.gain.setValueAtTime(0.6, fin - 0.015);
      ganancia.gain.linearRampToValueAtTime(0, fin);
      osc.connect(ganancia).connect(ctx.destination);
      osc.start(inicio);
      osc.stop(fin);
      inicio = fin + nota.pausaMs / 1000;
    }
  }
}
