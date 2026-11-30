import type { Cancelar } from '../puertos/comunes';
import type { Reloj } from '../puertos/reloj';
import type { Temporizador } from '../puertos/temporizador';
import type { Reproductor } from './reproductor';

/** 0 = instantáneo; 1 = tiempo real; 4 = cuatro veces más rápido. */
export type VelocidadReproduccion = 0 | 1 | 2 | 4 | 8;

const PASO_MS = 50;

/**
 * Lleva un Reproductor al ritmo del reloj real (o acelerado), para ver la
 * sesión en la pantalla. El resultado no depende del ritmo: la sesión usa el
 * reloj manual del reproductor.
 */
export class ConductorReproduccion {
  private cancelar: Cancelar | null = null;
  private inicioReal = 0;
  private inicioVirtual = 0;

  constructor(
    private readonly reproductor: Reproductor,
    private readonly relojReal: Reloj,
    private readonly temporizadorReal: Temporizador,
    private readonly alTerminar: () => void,
  ) {}

  get duracionMs(): number {
    return this.reproductor.duracionMs;
  }

  iniciar(velocidad: VelocidadReproduccion, desdeMs = 0): void {
    this.detener();
    if (velocidad === 0) {
      this.reproductor.reproducirTodo();
      this.alTerminar();
      return;
    }
    this.inicioReal = this.relojReal.ahoraMs();
    this.inicioVirtual = desdeMs;
    const paso = () => {
      const objetivo = this.inicioVirtual + (this.relojReal.ahoraMs() - this.inicioReal) * velocidad;
      this.reproductor.avanzarHasta(objetivo);
      if (this.reproductor.terminado) {
        this.cancelar = null;
        this.alTerminar();
        return;
      }
      this.cancelar = this.temporizadorReal.programar(PASO_MS, paso);
    };
    paso();
  }

  detener(): void {
    this.cancelar?.();
    this.cancelar = null;
  }
}
