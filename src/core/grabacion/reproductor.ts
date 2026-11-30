import type { RelojControlable } from '../puertos/reloj';
import { ordenarEventos, tiempoDe, type EventoEntrada } from './eventos';

export interface DestinoReproduccion {
  alGPS(l: Extract<EventoEntrada, { k: 'gps' }>['l']): void;
  alMovimiento(l: Extract<EventoEntrada, { k: 'mov' }>['l']): void;
  alTecla(e: Extract<EventoEntrada, { k: 'tecla' }>['e']): void;
}

/**
 * Reproduce eventos grabados de forma determinista: antes de entregar cada
 * evento, el reloj avanza hasta su instante (ejecutando en orden lo que el
 * temporizador tenga programado). Se puede reproducir todo de una vez o
 * avanzar de a poco al ritmo real (o acelerado) para verlo en la pantalla.
 */
export class Reproductor {
  private readonly eventos: EventoEntrada[];
  private indice = 0;

  constructor(
    eventos: readonly EventoEntrada[],
    private readonly reloj: RelojControlable,
    private readonly destino: DestinoReproduccion,
    /** Tiempo final (ms); por defecto, el del último evento. */
    private readonly finMs: number | null = null,
  ) {
    this.eventos = ordenarEventos(eventos);
  }

  get duracionMs(): number {
    const ultimo = this.eventos[this.eventos.length - 1];
    return this.finMs ?? (ultimo ? tiempoDe(ultimo) : 0);
  }

  get terminado(): boolean {
    return this.indice >= this.eventos.length && this.reloj.ahoraMs() >= this.duracionMs;
  }

  /** Entrega los eventos con t ≤ `t` y deja el reloj en `t`. */
  avanzarHasta(t: number): void {
    const limite = Math.min(t, Math.max(this.duracionMs, this.reloj.ahoraMs()));
    for (;;) {
      const e = this.eventos[this.indice];
      if (!e || tiempoDe(e) > limite) break;
      this.indice++;
      this.reloj.avanzarHasta(Math.max(this.reloj.ahoraMs(), tiempoDe(e)));
      if (e.k === 'gps') this.destino.alGPS(e.l);
      else if (e.k === 'mov') this.destino.alMovimiento(e.l);
      else this.destino.alTecla(e.e);
    }
    if (limite > this.reloj.ahoraMs()) this.reloj.avanzarHasta(limite);
  }

  reproducirTodo(): void {
    this.avanzarHasta(this.duracionMs);
  }
}
