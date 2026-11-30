import type { Cancelar } from '../puertos/comunes';
import type { CapturadorFotos, FuenteCuadros, ImagenCodificada } from '../puertos/fotos';
import type { Reloj } from '../puertos/reloj';
import type { Temporizador } from '../puertos/temporizador';

export interface CuadroConTiempo extends ImagenCodificada {
  readonly t: number;
}

/** Cuadros recientes con su instante; descarta los más viejos que `duracionMs`. */
export class BuferCuadros {
  private cuadros: CuadroConTiempo[] = [];

  constructor(private readonly duracionMs: number) {}

  get tamanio(): number {
    return this.cuadros.length;
  }

  agregar(c: CuadroConTiempo): void {
    this.cuadros.push(c);
    const limite = c.t - this.duracionMs;
    this.cuadros = this.cuadros.filter((x) => x.t >= limite);
  }

  /** El cuadro más cercano a `tObjetivo` (en un empate, el anterior). */
  elegir(tObjetivo: number): CuadroConTiempo | null {
    let mejor: CuadroConTiempo | null = null;
    for (const c of this.cuadros) {
      if (!mejor || Math.abs(c.t - tObjetivo) < Math.abs(mejor.t - tObjetivo)) mejor = c;
    }
    return mejor;
  }

  vaciar(): void {
    this.cuadros = [];
  }
}

export interface OpcionesCapturador {
  /** Cada cuánto se guarda un cuadro (ms). 500 = 2 fps. */
  readonly intervaloMs: number;
  /** Cuánto pasado se conserva (ms). */
  readonly duracionMs: number;
}

/**
 * Guarda cuadros comprimidos a intervalos fijos para poder elegir, al
 * detectar algo, el cuadro de un instante anterior (por ejemplo, de cuando
 * el bache todavía estaba delante de la cámara).
 */
export class CapturadorConBufer implements CapturadorFotos {
  private readonly bufer: BuferCuadros;
  private cancelar: Cancelar | null = null;
  private capturando = false;

  constructor(
    private readonly fuente: FuenteCuadros,
    private readonly reloj: Reloj,
    private readonly temporizador: Temporizador,
    private readonly opciones: OpcionesCapturador = { intervaloMs: 500, duracionMs: 4000 },
  ) {
    this.bufer = new BuferCuadros(opciones.duracionMs);
  }

  async iniciar(): Promise<boolean> {
    this.detener();
    const primero = await this.tomar();
    this.programar();
    return primero;
  }

  async fotoEn(tObjetivo: number): Promise<CuadroConTiempo | null> {
    const elegido = this.bufer.elegir(tObjetivo);
    if (elegido) return elegido;
    await this.tomar();
    return this.bufer.elegir(tObjetivo);
  }

  detener(): void {
    this.cancelar?.();
    this.cancelar = null;
    this.bufer.vaciar();
  }

  private programar(): void {
    this.cancelar = this.temporizador.programar(this.opciones.intervaloMs, () => {
      void this.tomar();
      this.programar();
    });
  }

  private tomar(): Promise<boolean> {
    if (this.capturando) return Promise.resolve(false);
    const t = this.reloj.ahoraMs();
    const guardar = (imagen: ImagenCodificada | null) => {
      if (imagen) this.bufer.agregar({ ...imagen, t });
      return imagen !== null;
    };
    let resultado: ReturnType<FuenteCuadros['capturar']>;
    try {
      resultado = this.fuente.capturar();
    } catch {
      return Promise.resolve(false);
    }
    if (!(resultado instanceof Promise)) return Promise.resolve(guardar(resultado));
    this.capturando = true;
    return resultado
      .then(guardar, () => false)
      .finally(() => {
        this.capturando = false;
      });
  }
}
