import type { EventoTecla } from '../puertos/teclas';
import type { Temporizador } from '../puertos/temporizador';
import type { IdPerfil } from '../perfiles/perfiles';
import type { TipoProblema } from '../tipos/tipoProblema';
import { botonDeTecla, type ConfigControl, type IdBoton } from './asignacion';
import { MaquinaBoton, type AccionBoton } from './maquinaBoton';

export type AccionControl =
  | { readonly accion: 'marcar'; readonly tipo: TipoProblema; readonly boton: IdBoton; readonly t: number }
  | { readonly accion: 'deshacer'; readonly t: number };

/**
 * Traduce los eventos de teclas (control Bluetooth, teclado o botones en
 * pantalla) en marcas y «deshacer», según la configuración y el perfil.
 * Cada tecla tiene su propia máquina de estados.
 */
export class Control {
  private readonly maquinas = new Map<string, MaquinaBoton>();

  constructor(
    private readonly config: ConfigControl,
    private readonly perfil: IdPerfil,
    private readonly temporizador: Temporizador,
    private readonly alAccionar: (accion: AccionControl) => void,
  ) {}

  /** Devuelve true si el evento corresponde a un botón asignado. */
  procesar(e: EventoTecla): boolean {
    const resuelta = botonDeTecla(this.config, e);
    if (!resuelta) return false;
    const id = `${e.key}\u0000${e.code}`;
    let maquina = this.maquinas.get(id);
    if (!maquina) {
      const boton = resuelta.boton;
      maquina = new MaquinaBoton(
        {
          dobleClic: this.config.modoUnBoton && boton === 1,
          dobleClicMs: this.config.dobleClicMs,
          mantenerMs: this.config.mantenerMs,
          emiteSoltar: resuelta.emiteSoltar,
        },
        this.temporizador,
        (accion, t) => this.traducir(boton, accion, t),
      );
      this.maquinas.set(id, maquina);
    }
    if (e.tipo === 'pulsar') maquina.pulsar(e.t, e.repeticion);
    else maquina.soltar();
    return true;
  }

  reiniciar(): void {
    for (const m of this.maquinas.values()) m.reiniciar();
  }

  private traducir(boton: IdBoton, accion: AccionBoton, t: number): void {
    if (accion === 'mantener') {
      this.alAccionar({ accion: 'deshacer', t });
      return;
    }
    const tipos = this.config.tipos[this.perfil];
    const efectivo: IdBoton = accion === 'doble-clic' ? 2 : boton;
    this.alAccionar({ accion: 'marcar', tipo: tipos[efectivo], boton: efectivo, t });
  }
}
