import type { Cancelar } from '../core/puertos/comunes';
import type { FuenteGPS, FuenteMovimiento, LecturaGPS, LecturaMovimiento } from '../core/puertos/sensores';
import type { EventoTecla, FuenteTeclas } from '../core/puertos/teclas';
import type { DestinoReproduccion } from '../core/grabacion/reproductor';
import type { EntradasRelevamiento } from '../core/sesion/servicioRelevamiento';

class Canal<T> {
  private readonly oyentes = new Set<(v: T) => void>();
  escuchar(oyente: (v: T) => void): Cancelar {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  }
  emitir(v: T): void {
    for (const o of this.oyentes) o(v);
  }
}

/**
 * Entradas de una sesión alimentadas por un Reproductor (grabación real o
 * escenario sintético): implementan los mismos puertos que el hardware.
 */
export class CanalesReproduccion implements EntradasRelevamiento, DestinoReproduccion {
  private readonly canalGps = new Canal<LecturaGPS>();
  private readonly canalMov = new Canal<LecturaMovimiento>();
  private readonly canalTeclas = new Canal<EventoTecla>();

  readonly gps: FuenteGPS = { escuchar: (alLeer) => this.canalGps.escuchar(alLeer) };
  readonly movimiento: FuenteMovimiento = { escuchar: (alLeer) => this.canalMov.escuchar(alLeer) };
  readonly teclas: FuenteTeclas = { escuchar: (alRecibir) => this.canalTeclas.escuchar(alRecibir) };

  alGPS(l: LecturaGPS): void {
    this.canalGps.emitir(l);
  }
  alMovimiento(l: LecturaMovimiento): void {
    this.canalMov.emitir(l);
  }
  alTecla(e: EventoTecla): void {
    this.canalTeclas.emitir(e);
  }
}
