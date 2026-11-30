import type { Sesion } from '../core/dominio/sesion';
import type { Reloj } from '../core/puertos/reloj';
import type { Repositorio } from '../core/puertos/repositorio';
import type { Exportador } from '../core/puertos/exportador';
import type { FuenteTeclas } from '../core/puertos/teclas';
import type { IdPerfil } from '../core/perfiles/perfiles';
import type { ConfigControl, IdBoton } from '../core/control/asignacion';
import type { Grabacion } from '../core/grabacion/formato';
import type { VelocidadReproduccion } from '../core/grabacion/conductor';
import type { EstadoRelevamiento } from '../core/sesion/servicioRelevamiento';
import type { Cancelar } from '../core/puertos/comunes';

/** Una sesión en curso (en la calle o reproducida), tal como la ve la interfaz. */
export interface SesionEnCurso {
  readonly tipo: 'relevamiento' | 'reproduccion';
  readonly perfil: IdPerfil;
  readonly control: ConfigControl;
  readonly estado: () => EstadoRelevamiento;
  readonly suscribir: (oyente: (e: EstadoRelevamiento) => void) => Cancelar;
  /** Botones en pantalla: pasan por la misma máquina que el control Bluetooth. */
  pulsar(boton: IdBoton): void;
  soltar(boton: IdBoton): void;
  detener(): Promise<Sesion | null>;
  /** Se resuelve cuando la sesión termina (al detenerla o al terminar la reproducción). */
  readonly terminada: Promise<Sesion | null>;
  /** Reloj de la sesión (para mostrar el avance de una reproducción). */
  readonly reloj: Reloj;
  readonly duracionMs: number | null;
  readonly nombre: string | null;
}

export interface EscenarioVisible {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly perfil: IdPerfil;
}

/** Todo lo que la interfaz necesita, armado en src/app/composicion.ts. */
export interface ServiciosApp {
  readonly modo: 'real' | 'simulacion';
  readonly version: string;
  readonly repositorio: Repositorio;
  readonly exportador: Exportador;
  /** Teclado / control Bluetooth para «Detectar tecla». */
  readonly teclado: FuenteTeclas;
  readonly escenarios: readonly EscenarioVisible[];
  /** Habilita el sonido: hay que llamarlo dentro de un toque del usuario. */
  prepararAudio(): Promise<void>;
  iniciar(op: {
    readonly perfil: IdPerfil;
    readonly control: ConfigControl;
    readonly grabar: boolean;
  }): Promise<SesionEnCurso>;
  reproducir(op: {
    readonly grabacion: Grabacion;
    readonly velocidad: VelocidadReproduccion;
  }): Promise<SesionEnCurso>;
  grabacionDeEscenario(id: string): Grabacion;
}
