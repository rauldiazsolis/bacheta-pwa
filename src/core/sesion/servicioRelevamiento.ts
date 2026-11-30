import type { Deteccion } from '../dominio/deteccion';
import type { OrigenSesion, Sesion } from '../dominio/sesion';
import type { Cancelar } from '../puertos/comunes';
import type { PantallaEncendida } from '../puertos/dispositivo';
import type { CapturadorFotos } from '../puertos/fotos';
import type { Reloj } from '../puertos/reloj';
import type { Repositorio } from '../puertos/repositorio';
import type { FuenteGPS, FuenteMovimiento } from '../puertos/sensores';
import type { Sonido } from '../puertos/sonido';
import type { FuenteTeclas } from '../puertos/teclas';
import type { Temporizador } from '../puertos/temporizador';
import type { GrabadoraVideo } from '../puertos/video';
import type { Perfil } from '../perfiles/perfiles';
import type { ConfigControl } from '../control/asignacion';
import { Grabador } from '../grabacion/grabador';
import { MotorSesion, type EventoMotor, type ResumenMotor } from './motorSesion';

export interface EntradasRelevamiento {
  readonly gps: FuenteGPS;
  readonly movimiento: FuenteMovimiento;
  readonly teclas: FuenteTeclas;
}

export interface DependenciasRelevamiento {
  readonly reloj: Reloj;
  readonly temporizador: Temporizador;
  readonly repositorio: Repositorio;
  readonly sonido: Sonido;
  readonly pantalla: PantallaEncendida | null;
  readonly versionApp: string;
  readonly dispositivo: string | null;
}

export interface OpcionesRelevamiento {
  readonly perfil: Perfil;
  readonly control: ConfigControl;
  readonly origen: OrigenSesion;
  /** Nombre de la grabación o escenario reproducido. */
  readonly fuenteDatos: string | null;
  readonly fotos: CapturadorFotos | null;
  /** Si se pasa, se graba un tramo crudo (máximo 2 min); el video es opcional. */
  readonly grabar: { readonly video: GrabadoraVideo | null; readonly escenario?: string | null } | null;
}

export interface EstadoGrabacion {
  readonly grabacionId: string;
  readonly grabando: boolean;
  readonly transcurridoMs: number;
  readonly maximoMs: number;
  readonly conVideo: boolean;
}

export interface EstadoRelevamiento {
  readonly activa: boolean;
  readonly sesion: Sesion | null;
  readonly resumen: ResumenMotor | null;
  readonly detecciones: readonly Deteccion[];
  readonly grabacion: EstadoGrabacion | null;
  readonly avisos: readonly string[];
}

const INACTIVO: EstadoRelevamiento = {
  activa: false,
  sesion: null,
  resumen: null,
  detecciones: [],
  grabacion: null,
  avisos: [],
};

let contadorSesiones = 0;

/**
 * Arma una sesión de relevamiento con sus puertos: conecta las entradas al
 * motor, guarda sesión, detecciones y fotos, emite los tonos, mantiene la
 * pantalla encendida y, si se pide, graba el tramo crudo. Solo usa puertos:
 * funciona igual con hardware real, con una reproducción o en los tests.
 */
export class ServicioRelevamiento {
  private motor: MotorSesion | null = null;
  private sesion: Sesion | null = null;
  private opciones: OpcionesRelevamiento | null = null;
  private grabador: Grabador | null = null;
  private videoActivo: GrabadoraVideo | null = null;
  private cancelaciones: Cancelar[] = [];
  private avisos: string[] = [];
  /** Fotos ya guardadas por detección: una actualización encolada antes no las pisa. */
  private fotosAsignadas = new Map<string, string>();
  private cola: Promise<void> = Promise.resolve();
  private terminando: Promise<void> = Promise.resolve();
  private readonly oyentes = new Set<(e: EstadoRelevamiento) => void>();
  private ultimoEstado: EstadoRelevamiento = INACTIVO;

  constructor(private readonly deps: DependenciasRelevamiento) {}

  get estado(): EstadoRelevamiento {
    return this.ultimoEstado;
  }

  suscribir(oyente: (e: EstadoRelevamiento) => void): Cancelar {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  }

  /** Espera a que terminen de guardarse las detecciones, fotos y partes pendientes. */
  async esperarGuardado(): Promise<void> {
    await this.terminando;
    await this.cola;
    await this.grabador?.esperar();
  }

  async iniciar(entradas: EntradasRelevamiento, op: OpcionesRelevamiento): Promise<Sesion> {
    if (this.motor) throw new Error('Ya hay una sesión activa');
    const { reloj, repositorio } = this.deps;
    const inicio = reloj.fechaHoraMs();
    const id = `s${inicio.toString(36)}${(++contadorSesiones).toString(36)}`;
    this.opciones = op;
    this.avisos = [];
    this.fotosAsignadas = new Map();

    if (op.grabar) {
      this.grabador = new Grabador({
        repositorio,
        reloj,
        temporizador: this.deps.temporizador,
        perfil: op.perfil.id,
        control: op.control,
        versionApp: this.deps.versionApp,
        dispositivo: this.deps.dispositivo,
        sesionId: id,
        origen: op.origen === 'simulacion' ? 'simulacion' : 'real',
        escenario: op.grabar.escenario ?? null,
        alLlegarAlMaximo: () => {
          this.deps.sonido.reproducir('grabacion-terminada');
          this.terminando = this.terminarGrabacion();
        },
      });
    }
    this.sesion = {
      id,
      perfil: op.perfil.id,
      origen: op.origen,
      fuenteDatos: op.fuenteDatos,
      inicioFechaHoraMs: inicio,
      finFechaHoraMs: null,
      distanciaM: 0,
      grabacionId: this.grabador?.grabacionId ?? null,
    };
    const sesion = this.sesion;
    this.encolar(() => repositorio.guardarSesion(sesion));

    const motor = new MotorSesion(
      { sesionId: id, perfil: op.perfil, control: op.control, reloj, temporizador: this.deps.temporizador },
      (e) => this.alEmitir(e),
    );
    this.motor = motor;
    motor.iniciar();

    const grabador = this.grabador;
    this.cancelaciones = [
      entradas.gps.escuchar(
        (l) => {
          grabador?.registrar({ k: 'gps', l });
          motor.procesarGPS(l);
          this.notificar();
        },
        (motivo) => this.avisar(`GPS: ${motivo}`),
      ),
      entradas.movimiento.escuchar((l) => {
        grabador?.registrar({ k: 'mov', l });
        motor.procesarMovimiento(l);
      }),
      entradas.teclas.escuchar(
        (e) => {
          grabador?.registrar({ k: 'tecla', e });
          motor.procesarTecla(e);
        },
        { bloquearAccionPorDefecto: true },
      ),
    ];

    // Lo que depende de permisos o de hardware no frena el arranque.
    if (this.deps.pantalla && !(await this.deps.pantalla.activar())) {
      this.avisar('No se pudo mantener la pantalla encendida');
    }
    if (op.fotos && !(await op.fotos.iniciar()))
      this.avisar('No se pudo abrir la cámara: las detecciones quedan sin foto');
    if (op.grabar?.video && grabador) {
      const video = op.grabar.video;
      const r = await video.iniciar((datos) => grabador.agregarVideo(datos));
      if (r) {
        grabador.videoIniciado(r.tipoMime);
        this.videoActivo = video;
      } else {
        this.avisar('No se pudo grabar video: se graban solo los sensores');
      }
    }
    this.notificar();
    return sesion;
  }

  async detener(): Promise<Sesion | null> {
    const motor = this.motor;
    const sesion = this.sesion;
    if (!motor || !sesion) return null;
    this.cancelaciones.forEach((c) => c());
    this.cancelaciones = [];
    motor.detener();
    await this.terminando;
    await this.terminarGrabacion();
    this.opciones?.fotos?.detener();
    await this.deps.pantalla?.desactivar();
    const final: Sesion = {
      ...sesion,
      finFechaHoraMs: this.deps.reloj.fechaHoraMs(),
      distanciaM: motor.resumen().distanciaM,
    };
    this.encolar(() => this.deps.repositorio.guardarSesion(final));
    await this.cola;
    this.motor = null;
    this.sesion = null;
    this.opciones = null;
    this.grabador = null;
    this.ultimoEstado = INACTIVO;
    this.emitirEstado();
    return final;
  }

  /** Corta la grabación (al llegar a los 2 min o al detener la sesión); la sesión sigue. */
  async terminarGrabacion(): Promise<void> {
    const grabador = this.grabador;
    if (!grabador?.grabando) return;
    const video = this.videoActivo;
    this.videoActivo = null;
    if (video) await video.detener();
    await grabador.detener();
    this.notificar();
  }

  private alEmitir(e: EventoMotor): void {
    const { repositorio, sonido } = this.deps;
    switch (e.tipo) {
      case 'tono':
        sonido.reproducir(e.tono);
        return;
      case 'deteccion': {
        const d = e.deteccion;
        this.encolar(() =>
          repositorio.guardarDeteccion({ ...d, fotoId: this.fotosAsignadas.get(d.id) ?? d.fotoId }),
        );
        break;
      }
      case 'deteccion-eliminada':
        this.encolar(() => repositorio.borrarDeteccion(e.id));
        break;
      case 'foto':
        this.pedirFoto(e.deteccionId, e.tObjetivo);
        return;
      default:
        break;
    }
    this.notificar();
  }

  private pedirFoto(deteccionId: string, tObjetivo: number): void {
    const fotos = this.opciones?.fotos;
    const sesion = this.sesion;
    if (!fotos || !sesion) return;
    const pedido = fotos.fotoEn(tObjetivo);
    this.encolar(async () => {
      const imagen = await pedido.catch(() => null);
      const motor = this.motor;
      if (!imagen || !motor) return;
      const fotoId = `${deteccionId}-foto`;
      const conFoto = motor.asignarFoto(deteccionId, fotoId);
      if (!conFoto) return; // se deshizo mientras tanto
      this.fotosAsignadas.set(deteccionId, fotoId);
      await this.deps.repositorio.guardarFoto({ ...imagen, id: fotoId, sesionId: sesion.id, deteccionId });
      await this.deps.repositorio.guardarDeteccion(conFoto);
      this.notificar();
    });
  }

  private avisar(mensaje: string): void {
    if (!this.avisos.includes(mensaje)) this.avisos = [...this.avisos, mensaje];
    this.deps.sonido.reproducir('aviso');
    this.notificar();
  }

  private notificar(): void {
    const motor = this.motor;
    if (!motor) return;
    const g = this.grabador;
    this.ultimoEstado = {
      activa: true,
      sesion: this.sesion,
      resumen: motor.resumen(),
      detecciones: [...motor.detecciones],
      grabacion: g
        ? {
            grabacionId: g.grabacionId,
            grabando: g.grabando,
            transcurridoMs: Math.min(g.transcurridoMs, g.duracionMaximaMs),
            maximoMs: g.duracionMaximaMs,
            conVideo: this.videoActivo !== null,
          }
        : null,
      avisos: this.avisos,
    };
    this.emitirEstado();
  }

  private emitirEstado(): void {
    for (const oyente of this.oyentes) oyente(this.ultimoEstado);
  }

  private encolar(tarea: () => Promise<void>): void {
    this.cola = this.cola.then(tarea).catch((e: unknown) => {
      this.avisar(`No se pudo guardar: ${e instanceof Error ? e.message : String(e)}`);
    });
  }
}
