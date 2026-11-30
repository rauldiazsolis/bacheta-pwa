import type { LecturaGPS } from '../puertos/sensores';
import { kmhAMs, type ParametrosArranque } from '../perfiles/perfiles';
import { distanciaM, type PuntoGeografico } from '../geo/proyeccionLocal';

/** Estados mientras la sesión está activa (la sesión detenida la maneja el motor). */
export type EstadoArranque = 'esperando' | 'relevando' | 'pausada';

export interface ResultadoLecturaGPS {
  /** false si se descartó por precisión insuficiente. */
  readonly aceptada: boolean;
  /** Velocidad usada (m/s): la del GPS o, si no la informa, la calculada con la lectura anterior. */
  readonly velocidadMs: number | null;
  /** Nuevo estado si hubo un cambio. */
  readonly cambio: EstadoArranque | null;
}

interface Marca {
  readonly t: number;
  readonly punto: PuntoGeografico;
}

/**
 * Arranque y pausa automáticos por velocidad GPS, con histéresis
 * (docs/algoritmos.md, sección 1 y ajustes de la sección 0):
 *  - no arranca hasta tener `lecturasListo` lecturas seguidas con buena precisión;
 *  - arranca si la velocidad supera el umbral durante `segundosArranque` y, si
 *    el perfil lo pide, el desplazamiento neto supera max(mínimo, precisión);
 *  - pausa si la velocidad queda debajo del umbral durante `segundosPausa` o,
 *    si el perfil lo pide, si el desplazamiento neto en ese tiempo es chico.
 */
export class MaquinaArranque {
  private estadoActual: EstadoArranque = 'esperando';
  private seguidasPrecisas = 0;
  private listo = false;
  private anterior: LecturaGPS | null = null;
  private desdeArriba: Marca | null = null;
  private desdeAbajo: number | null = null;
  private historial: Marca[] = [];

  constructor(private readonly p: ParametrosArranque) {}

  get estado(): EstadoArranque {
    return this.estadoActual;
  }

  get gpsListo(): boolean {
    return this.listo;
  }

  /** Lecturas seguidas con buena precisión (para mostrar «GPS n/3»). */
  get lecturasPrecisas(): number {
    return Math.min(this.seguidasPrecisas, this.p.lecturasListo);
  }

  procesar(l: LecturaGPS): ResultadoLecturaGPS {
    if (!(l.precisionM <= this.p.precisionMaximaM)) {
      if (!this.listo) this.seguidasPrecisas = 0;
      return { aceptada: false, velocidadMs: null, cambio: null };
    }
    if (!this.listo) {
      this.seguidasPrecisas = l.precisionM <= this.p.precisionListoM ? this.seguidasPrecisas + 1 : 0;
      if (this.seguidasPrecisas >= this.p.lecturasListo) this.listo = true;
    }

    const velocidad = this.velocidadDe(l);
    this.anterior = l;
    const marca: Marca = { t: l.t, punto: l };
    this.registrarHistorial(marca);

    let cambio: EstadoArranque | null = null;
    if (this.estadoActual === 'relevando') {
      if (this.debePausar(marca, velocidad)) cambio = 'pausada';
    } else if (this.listo && this.debeArrancar(marca, velocidad, l.precisionM)) {
      cambio = 'relevando';
    }
    if (cambio) {
      this.estadoActual = cambio;
      this.desdeArriba = null;
      this.desdeAbajo = null;
      this.historial = [marca];
    }
    return { aceptada: true, velocidadMs: velocidad, cambio };
  }

  private velocidadDe(l: LecturaGPS): number | null {
    if (l.velocidadMs !== null && Number.isFinite(l.velocidadMs)) return Math.max(0, l.velocidadMs);
    const a = this.anterior;
    if (!a || l.t <= a.t) return null;
    return distanciaM(a, l) / ((l.t - a.t) / 1000);
  }

  private debeArrancar(marca: Marca, v: number | null, precisionM: number): boolean {
    if (v === null || v <= kmhAMs(this.p.velocidadArranqueKmh)) {
      this.desdeArriba = null;
      return false;
    }
    this.desdeArriba ??= marca;
    if (marca.t - this.desdeArriba.t < this.p.segundosArranque * 1000) return false;
    if (this.p.desplazamientoArranqueM > 0) {
      const minimo = Math.max(this.p.desplazamientoArranqueM, precisionM);
      if (distanciaM(this.desdeArriba.punto, marca.punto) < minimo) return false;
    }
    return true;
  }

  private debePausar(marca: Marca, v: number | null): boolean {
    const ventanaMs = this.p.segundosPausa * 1000;
    if (v !== null) {
      if (v < kmhAMs(this.p.velocidadPausaKmh)) {
        this.desdeAbajo ??= marca.t;
        if (marca.t - this.desdeAbajo >= ventanaMs) return true;
      } else {
        this.desdeAbajo = null;
      }
    }
    if (this.p.desplazamientoPausaM !== null) {
      const inicioVentana = this.marcaAntesDe(marca.t - ventanaMs);
      if (inicioVentana && distanciaM(inicioVentana.punto, marca.punto) < this.p.desplazamientoPausaM)
        return true;
    }
    return false;
  }

  /** La marca más reciente con t ≤ límite. */
  private marcaAntesDe(limite: number): Marca | null {
    let encontrada: Marca | null = null;
    for (const m of this.historial) if (m.t <= limite) encontrada = m;
    return encontrada;
  }

  private registrarHistorial(marca: Marca): void {
    this.historial.push(marca);
    const limite = marca.t - this.p.segundosPausa * 1000;
    // Conserva una sola marca anterior al límite (la que define el inicio de la ventana).
    while (this.historial.length > 1 && (this.historial[1] as Marca).t <= limite) this.historial.shift();
  }
}
