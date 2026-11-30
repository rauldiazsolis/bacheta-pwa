import { strFromU8, strToU8 } from 'fflate';
import type { Cancelar } from '../puertos/comunes';
import type { Reloj } from '../puertos/reloj';
import type { Temporizador } from '../puertos/temporizador';
import type { MetaGrabacion, Repositorio } from '../puertos/repositorio';
import type { IdPerfil } from '../perfiles/perfiles';
import type { ConfigControl } from '../control/asignacion';
import { desplazarEventos, type EventoEntrada } from './eventos';
import {
  FORMATO,
  VERSION_FORMATO,
  extensionVideo,
  jsonlAEventos,
  eventosAJsonl,
  leerManifiesto,
  nombreGrabacion,
  type Grabacion,
  type ManifiestoGrabacion,
} from './formato';

export const DURACION_MAXIMA_GRABACION_MS = 2 * 60_000;
const INTERVALO_GUARDADO_MS = 5000;

export interface OpcionesGrabador {
  readonly repositorio: Repositorio;
  readonly reloj: Reloj;
  readonly temporizador: Temporizador;
  readonly perfil: IdPerfil;
  readonly control: ConfigControl;
  readonly versionApp: string;
  readonly dispositivo: string | null;
  readonly sesionId: string | null;
  readonly origen: 'real' | 'simulacion';
  readonly escenario?: string | null;
  readonly duracionMaximaMs?: number;
  /** Se llama cuando la grabación termina sola por llegar al máximo. */
  readonly alLlegarAlMaximo?: () => void;
}

/**
 * Graba una sesión cruda: los eventos de entrada (relativos al inicio) y los
 * trozos de video se guardan en el repositorio cada pocos segundos, así un
 * cierre inesperado no pierde todo. Corta sola al llegar al máximo (2 min).
 */
export class Grabador {
  private readonly id: string;
  private readonly inicioT: number;
  private readonly inicioFechaHora: number;
  private pendientes: EventoEntrada[] = [];
  private contadorEventos = 0;
  private indiceParte = 0;
  private bytesVideo = 0;
  private video: { tipoMime: string; inicioMs: number } | null = null;
  private activa = true;
  private cola: Promise<void> = Promise.resolve();
  private readonly cancelaciones: Cancelar[] = [];

  constructor(private readonly op: OpcionesGrabador) {
    this.inicioT = op.reloj.ahoraMs();
    this.inicioFechaHora = op.reloj.fechaHoraMs();
    this.id = `g${this.inicioFechaHora.toString(36)}`;
    this.encolar(() => op.repositorio.guardarGrabacion(this.meta(false)));
    const guardar = () => {
      this.cancelaciones.push(
        op.temporizador.programar(INTERVALO_GUARDADO_MS, () => {
          this.volcarEventos();
          guardar();
        }),
      );
    };
    guardar();
    this.cancelaciones.push(
      op.temporizador.programar(op.duracionMaximaMs ?? DURACION_MAXIMA_GRABACION_MS, () => {
        if (this.activa) op.alLlegarAlMaximo?.();
      }),
    );
  }

  get grabacionId(): string {
    return this.id;
  }

  get grabando(): boolean {
    return this.activa;
  }

  get transcurridoMs(): number {
    return this.op.reloj.ahoraMs() - this.inicioT;
  }

  get duracionMaximaMs(): number {
    return this.op.duracionMaximaMs ?? DURACION_MAXIMA_GRABACION_MS;
  }

  /** Espera a que se terminen de guardar las partes encoladas. */
  esperar(): Promise<void> {
    return this.cola;
  }

  registrar(e: EventoEntrada): void {
    if (!this.activa || this.transcurridoMs > this.duracionMaximaMs) return;
    this.pendientes.push(e);
  }

  /** Avisa que el video empezó (su primer cuadro corresponde a este instante). */
  videoIniciado(tipoMime: string): void {
    this.video = { tipoMime, inicioMs: this.op.reloj.ahoraMs() - this.inicioT };
  }

  agregarVideo(datos: Uint8Array): void {
    if (datos.length === 0) return;
    this.bytesVideo += datos.length;
    const indice = ++this.indiceParte;
    this.encolar(() =>
      this.op.repositorio.agregarParteGrabacion({ grabacionId: this.id, indice, tipo: 'video', datos }),
    );
  }

  /** Termina la grabación y guarda el manifiesto. Lo que llegue después se ignora. */
  async detener(): Promise<MetaGrabacion> {
    if (this.activa) {
      this.activa = false;
      this.cancelaciones.forEach((c) => c());
      this.volcarEventos();
      const indice = ++this.indiceParte;
      const manifiesto = this.manifiesto();
      this.encolar(() =>
        this.op.repositorio.agregarParteGrabacion({
          grabacionId: this.id,
          indice,
          tipo: 'manifiesto',
          datos: strToU8(JSON.stringify(manifiesto)),
        }),
      );
      this.encolar(() => this.op.repositorio.guardarGrabacion(this.meta(true)));
    }
    await this.cola;
    return this.meta(true);
  }

  private volcarEventos(): void {
    if (this.pendientes.length === 0) return;
    const eventos = desplazarEventos(this.pendientes, -this.inicioT);
    this.pendientes = [];
    this.contadorEventos += eventos.length;
    const indice = ++this.indiceParte;
    const datos = strToU8(eventosAJsonl(eventos));
    this.encolar(async () => {
      await this.op.repositorio.agregarParteGrabacion({
        grabacionId: this.id,
        indice,
        tipo: 'eventos',
        datos,
      });
      await this.op.repositorio.guardarGrabacion(this.meta(false));
    });
  }

  private manifiesto(): ManifiestoGrabacion {
    return {
      formato: FORMATO,
      version: VERSION_FORMATO,
      versionApp: this.op.versionApp,
      nombre: nombreGrabacion(this.inicioFechaHora, this.op.perfil),
      creadaFechaHoraMs: this.inicioFechaHora,
      perfil: this.op.perfil,
      control: this.op.control,
      duracionMs: Math.min(this.transcurridoMs, this.duracionMaximaMs),
      origen: this.op.origen,
      escenario: this.op.escenario ?? null,
      dispositivo: this.op.dispositivo,
      video: this.video ? { ...this.video, archivo: `video.${extensionVideo(this.video.tipoMime)}` } : null,
    };
  }

  private meta(completa: boolean): MetaGrabacion {
    return {
      id: this.id,
      nombre: nombreGrabacion(this.inicioFechaHora, this.op.perfil),
      creadaFechaHoraMs: this.inicioFechaHora,
      perfil: this.op.perfil,
      sesionId: this.op.sesionId,
      duracionMs: Math.min(this.transcurridoMs, this.duracionMaximaMs),
      eventos: this.contadorEventos,
      bytesVideo: this.bytesVideo,
      tipoMimeVideo: this.video?.tipoMime ?? null,
      completa,
    };
  }

  private encolar(tarea: () => Promise<void>): void {
    this.cola = this.cola.then(tarea).catch(() => undefined);
  }
}

/**
 * Arma la grabación completa a partir de las partes guardadas. Si se cortó
 * antes de terminar (sin manifiesto), arma uno con lo que hay.
 */
export async function leerGrabacion(repo: Repositorio, id: string, versionApp: string): Promise<Grabacion> {
  const meta = await repo.obtenerGrabacion(id);
  if (!meta) throw new Error('La grabación no existe');
  const partes = await repo.leerPartesGrabacion(id);
  const eventos = partes
    .filter((p) => p.tipo === 'eventos')
    .flatMap((p) => jsonlAEventos(strFromU8(p.datos)));
  const trozos = partes.filter((p) => p.tipo === 'video').map((p) => p.datos);
  const total = trozos.reduce((s, t) => s + t.length, 0);
  const video = total ? new Uint8Array(total) : null;
  let desde = 0;
  for (const t of trozos) {
    video?.set(t, desde);
    desde += t.length;
  }
  const parteManifiesto = partes.find((p) => p.tipo === 'manifiesto');
  const manifiesto = parteManifiesto
    ? leerManifiesto(JSON.parse(strFromU8(parteManifiesto.datos)))
    : leerManifiesto({
        formato: FORMATO,
        version: VERSION_FORMATO,
        versionApp,
        nombre: meta.nombre,
        creadaFechaHoraMs: meta.creadaFechaHoraMs,
        perfil: meta.perfil,
        duracionMs: meta.duracionMs,
        origen: 'real',
        video: meta.tipoMimeVideo
          ? {
              tipoMime: meta.tipoMimeVideo,
              archivo: `video.${extensionVideo(meta.tipoMimeVideo)}`,
              inicioMs: 0,
            }
          : null,
      });
  return { manifiesto, eventos, video: manifiesto.video ? video : null };
}
