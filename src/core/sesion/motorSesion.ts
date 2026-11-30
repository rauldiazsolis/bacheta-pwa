import type { Candidato, Deteccion, Fuente } from '../dominio/deteccion';
import type { Reloj } from '../puertos/reloj';
import type { LecturaGPS, LecturaMovimiento } from '../puertos/sensores';
import type { EventoTecla } from '../puertos/teclas';
import type { Temporizador } from '../puertos/temporizador';
import type { Perfil } from '../perfiles/perfiles';
import type { TipoProblema } from '../tipos/tipoProblema';
import type { Tono } from '../sonido/tonos';
import type { ConfigControl } from '../control/asignacion';
import { Control, type AccionControl } from '../control/control';
import { EstimadorVertical } from '../movimiento/gravedad';
import { DetectorImpactos, type Impacto } from '../movimiento/impactos';
import { DetectorEsquive, type Esquive } from '../movimiento/esquive';
import { EstimadorPosicion, type PosicionEstimada } from '../geo/estimadorPosicion';
import { Odometro } from '../geo/odometro';
import {
  agregarCandidato,
  buscarGrupoEnPasada,
  nuevaDeteccion,
  quitarUltimaMarca,
} from '../geo/agrupamiento';
import { MaquinaArranque, type EstadoArranque } from './arranque';

export type EstadoSesion = 'detenida' | EstadoArranque;

export type EventoMotor =
  | { readonly tipo: 'estado'; readonly estado: EstadoSesion; readonly t: number }
  | { readonly tipo: 'gps-listo'; readonly t: number }
  | { readonly tipo: 'deteccion'; readonly deteccion: Deteccion; readonly nueva: boolean }
  | { readonly tipo: 'deteccion-eliminada'; readonly id: string; readonly fotoId: string | null }
  | { readonly tipo: 'tono'; readonly tono: Tono }
  /** Pide la foto de evidencia del instante `tObjetivo` para una detección nueva. */
  | { readonly tipo: 'foto'; readonly deteccionId: string; readonly tObjetivo: number };

export interface ConfigMotor {
  readonly sesionId: string;
  readonly perfil: Perfil;
  readonly control: ConfigControl;
  readonly reloj: Reloj;
  readonly temporizador: Temporizador;
}

export interface ResumenMotor {
  readonly estado: EstadoSesion;
  readonly gpsListo: boolean;
  readonly lecturasPrecisas: number;
  readonly lecturasNecesarias: number;
  readonly precisionM: number | null;
  readonly velocidadMs: number | null;
  readonly distanciaM: number;
  readonly detecciones: number;
  readonly pendientes: number;
}

/**
 * Motor de una sesión de relevamiento. Es una función pura de la secuencia
 * de eventos (GPS, movimiento, teclas y vencimientos del temporizador): la
 * misma secuencia produce siempre los mismos eventos de salida. No guarda
 * nada ni toca hardware; quien lo usa reacciona a lo que emite.
 */
export class MotorSesion {
  private estadoActual: EstadoSesion = 'detenida';
  private readonly arranque: MaquinaArranque;
  private readonly vertical: EstimadorVertical;
  private readonly impactos: DetectorImpactos;
  private readonly esquives: DetectorEsquive;
  private readonly posicion: EstimadorPosicion;
  private readonly odometro: Odometro;
  private readonly control: Control;
  private readonly lista: Deteccion[] = [];
  /** Ids de las detecciones con marcas manuales, en el orden en que se marcaron (para deshacer). */
  private readonly pilaMarcas: string[] = [];
  private contador = 0;
  private ultimaPrecision: number | null = null;

  constructor(
    private readonly config: ConfigMotor,
    private readonly emitir: (evento: EventoMotor) => void,
  ) {
    const p = config.perfil;
    this.arranque = new MaquinaArranque(p.arranque);
    this.vertical = new EstimadorVertical({ constanteS: p.impactos.constanteGravedadS });
    this.impactos = new DetectorImpactos(p.impactos);
    this.esquives = new DetectorEsquive(p.esquive);
    this.posicion = new EstimadorPosicion(p.geo);
    this.odometro = new Odometro(p.geo.extrapolacionMaximaS);
    this.control = new Control(config.control, p.id, config.temporizador, (a) => this.alAccionar(a));
  }

  get estado(): EstadoSesion {
    return this.estadoActual;
  }

  get detecciones(): readonly Deteccion[] {
    return this.lista;
  }

  resumen(): ResumenMotor {
    const t = this.config.reloj.ahoraMs();
    return {
      estado: this.estadoActual,
      gpsListo: this.arranque.gpsListo,
      lecturasPrecisas: this.arranque.lecturasPrecisas,
      lecturasNecesarias: this.config.perfil.arranque.lecturasListo,
      precisionM: this.ultimaPrecision,
      velocidadMs: this.posicion.velocidadEn(t),
      distanciaM: this.odometro.distanciaM,
      detecciones: this.lista.length,
      pendientes: this.lista.filter((d) => d.estado === 'pendiente').length,
    };
  }

  iniciar(): void {
    if (this.estadoActual !== 'detenida') return;
    this.cambiarEstado('esperando', this.config.reloj.ahoraMs());
    this.emitir({ tipo: 'tono', tono: 'sesion-iniciada' });
  }

  detener(): void {
    if (this.estadoActual === 'detenida') return;
    this.control.reiniciar();
    this.cambiarEstado('detenida', this.config.reloj.ahoraMs());
    this.emitir({ tipo: 'tono', tono: 'sesion-detenida' });
  }

  procesarGPS(l: LecturaGPS): void {
    if (this.estadoActual === 'detenida') return;
    const estabaListo = this.arranque.gpsListo;
    const r = this.arranque.procesar(l);
    if (!r.aceptada) return;
    this.ultimaPrecision = l.precisionM;
    this.posicion.actualizar(l, r.velocidadMs);
    this.odometro.actualizar(l.t, r.velocidadMs, this.arranque.estado === 'relevando');
    if (!estabaListo && this.arranque.gpsListo) {
      this.emitir({ tipo: 'gps-listo', t: l.t });
      this.emitir({ tipo: 'tono', tono: 'gps-listo' });
    }
    if (r.cambio) {
      this.cambiarEstado(r.cambio, l.t);
      this.emitir({ tipo: 'tono', tono: r.cambio === 'relevando' ? 'relevando' : 'pausa' });
    }
  }

  procesarMovimiento(l: LecturaMovimiento): void {
    if (this.estadoActual === 'detenida') return;
    // Los filtros se alimentan siempre para estar asentados al arrancar; solo se detecta relevando.
    const av = this.vertical.procesar(l);
    const relevando = this.estadoActual === 'relevando';
    const p = this.config.perfil;
    if (av !== null && p.impactos.activo) {
      const impacto = this.impactos.procesar(l.t, av, this.posicion.velocidadEn(l.t));
      if (impacto && relevando) this.registrarImpacto(impacto);
    }
    if (p.esquive.activo) {
      const esquive = this.esquives.procesar(l, this.vertical.direccion, this.posicion.rumboGrados);
      if (esquive && relevando) this.registrarEsquive(esquive);
    }
  }

  procesarTecla(e: EventoTecla): void {
    if (this.estadoActual === 'detenida') return;
    this.control.procesar(e);
  }

  /** Anota la foto de evidencia de una detección (no cambia nada más, ni emite). */
  asignarFoto(deteccionId: string, fotoId: string): Deteccion | null {
    const d = this.lista.find((x) => x.id === deteccionId);
    if (!d) return null;
    const conFoto = { ...d, fotoId };
    this.reemplazar(conFoto);
    return conFoto;
  }

  private cambiarEstado(estado: EstadoSesion, t: number): void {
    this.estadoActual = estado;
    this.emitir({ tipo: 'estado', estado, t });
  }

  private alAccionar(a: AccionControl): void {
    if (this.estadoActual === 'detenida') return;
    if (a.accion === 'deshacer') {
      this.deshacer();
      return;
    }
    const tFoto = a.t - this.config.perfil.foto.adelantoFotoMarcaS * 1000;
    const d = this.registrar(
      a.tipo,
      { fuente: 'boton', t: a.t, confianza: 1, severidad: null },
      this.posicion.posicionEn(a.t),
      this.odometro.distanciaEn(a.t),
      tFoto,
    );
    this.pilaMarcas.push(d.id);
    this.emitir({ tipo: 'tono', tono: a.boton === 1 ? 'marca-1' : 'marca-2' });
  }

  private registrarImpacto(imp: Impacto): void {
    const p = this.config.perfil;
    const v = Math.max(imp.velocidadMs ?? 0, p.impactos.velocidadMinimaMs);
    // El golpe se siente cuando la rueda ya pasó: la foto es de cuando el bache estaba adelante.
    const tFoto = imp.t - (p.foto.distanciaFotoImpactoM / v) * 1000;
    this.registrar(
      'bache',
      { fuente: 'impacto', t: imp.t, confianza: p.impactos.confianza, severidad: imp.severidad },
      this.posicion.posicionEn(imp.t),
      this.odometro.distanciaEn(imp.t),
      tFoto,
    );
    this.emitir({ tipo: 'tono', tono: 'impacto' });
  }

  private registrarEsquive(e: Esquive): void {
    const p = this.config.perfil.esquive;
    this.registrar(
      'esquive',
      { fuente: 'esquive', t: e.tInicio, confianza: p.confianza, severidad: null },
      this.posicion.proyectarAdelante(e.tInicio, p.proyeccionM),
      this.odometro.distanciaEn(e.tInicio) + p.proyeccionM,
      e.tInicio,
    );
    this.emitir({ tipo: 'tono', tono: 'esquive' });
  }

  /** Agrupa el candidato con una detección cercana o crea una nueva. */
  private registrar(
    tipo: TipoProblema,
    c: Candidato & { fuente: Fuente },
    pos: PosicionEstimada | null,
    odometroM: number,
    tFoto: number,
  ): Deteccion {
    const grupo = buscarGrupoEnPasada(
      this.lista,
      { tipo, fuente: c.fuente, odometroM },
      this.config.perfil.geo.agrupamientoPasadaM,
    );
    if (grupo) {
      const actualizada = agregarCandidato(grupo, c);
      this.reemplazar(actualizada);
      this.emitir({ tipo: 'deteccion', deteccion: actualizada, nueva: false });
      return actualizada;
    }
    const reloj = this.config.reloj;
    const d = nuevaDeteccion(
      {
        id: `${this.config.sesionId}-${++this.contador}`,
        sesionId: this.config.sesionId,
        tipo,
        t: c.t,
        fechaHoraMs: Math.round(reloj.fechaHoraMs() - (reloj.ahoraMs() - c.t)),
        ubicacion: pos
          ? { latitud: pos.geo.latitud, longitud: pos.geo.longitud, precisionM: pos.precisionM }
          : null,
        odometroM,
      },
      c,
    );
    this.lista.push(d);
    this.emitir({ tipo: 'deteccion', deteccion: d, nueva: true });
    this.emitir({ tipo: 'foto', deteccionId: d.id, tObjetivo: tFoto });
    return d;
  }

  private deshacer(): void {
    const id = this.pilaMarcas.pop();
    const d = id === undefined ? undefined : this.lista.find((x) => x.id === id);
    if (!d) {
      this.emitir({ tipo: 'tono', tono: 'nada-que-deshacer' });
      return;
    }
    const restante = quitarUltimaMarca(d);
    if (restante) {
      this.reemplazar(restante);
      this.emitir({ tipo: 'deteccion', deteccion: restante, nueva: false });
    } else {
      this.lista.splice(this.lista.indexOf(d), 1);
      this.emitir({ tipo: 'deteccion-eliminada', id: d.id, fotoId: d.fotoId });
    }
    this.emitir({ tipo: 'tono', tono: 'deshacer' });
  }

  private reemplazar(d: Deteccion): void {
    const i = this.lista.findIndex((x) => x.id === d.id);
    if (i >= 0) this.lista[i] = d;
  }
}
