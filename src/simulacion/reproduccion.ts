import type { Sesion } from '../core/dominio/sesion';
import type { CapturadorFotos } from '../core/puertos/fotos';
import type { Reloj, RelojControlable } from '../core/puertos/reloj';
import type { Repositorio } from '../core/puertos/repositorio';
import type { Sonido } from '../core/puertos/sonido';
import type { Temporizador } from '../core/puertos/temporizador';
import type { Grabacion } from '../core/grabacion/formato';
import { PERFILES } from '../core/perfiles/perfiles';
import { Reproductor } from '../core/grabacion/reproductor';
import { ConductorReproduccion, type VelocidadReproduccion } from '../core/grabacion/conductor';
import { ServicioRelevamiento } from '../core/sesion/servicioRelevamiento';
import { CanalesReproduccion } from './canalesReproduccion';
import { RelojManual } from './relojManual';
import { combinarFuentesTeclas } from '../core/control/botonesPantalla';
import type { FuenteTeclas } from '../core/puertos/teclas';

export interface OpcionesReproduccion {
  readonly grabacion: Grabacion;
  readonly repositorio: Repositorio;
  readonly sonido: Sonido;
  readonly relojReal: Reloj;
  readonly temporizadorReal: Temporizador;
  readonly versionApp: string;
  /** Fotos de evidencia (del video de la grabación o sintéticas), con el reloj de la reproducción. */
  readonly fotos?: (reloj: RelojControlable) => CapturadorFotos | null;
  /**
   * Teclas «en vivo» (teclado y botones en pantalla) sumadas a las grabadas,
   * con el reloj de la reproducción: permiten probar el control en el simulador.
   */
  readonly teclasEnVivo?: (reloj: RelojControlable) => FuenteTeclas;
}

export interface Reproduccion {
  readonly servicio: ServicioRelevamiento;
  readonly reloj: RelojManual;
  readonly duracionMs: number;
  /** Corre la reproducción; la promesa termina con la sesión ya detenida y guardada. */
  correr(velocidad: VelocidadReproduccion): Promise<Sesion | null>;
  /** Corta antes de terminar (la sesión queda guardada con lo que llegó). */
  cortar(): Promise<Sesion | null>;
}

/**
 * Reproduce una grabación (real o de un escenario) como una sesión más:
 * reloj manual sincronizado con la grabación, entradas alimentadas por el
 * reproductor y el mismo ServicioRelevamiento que en la calle.
 */
export async function prepararReproduccion(op: OpcionesReproduccion): Promise<Reproduccion> {
  const m = op.grabacion.manifiesto;
  const reloj = new RelojManual(0, m.creadaFechaHoraMs);
  const servicio = new ServicioRelevamiento({
    reloj,
    temporizador: reloj,
    repositorio: op.repositorio,
    sonido: op.sonido,
    pantalla: null,
    versionApp: op.versionApp,
    dispositivo: m.dispositivo,
  });
  const canales = new CanalesReproduccion();
  const extra = op.teclasEnVivo?.(reloj);
  const entradas = extra
    ? {
        gps: canales.gps,
        movimiento: canales.movimiento,
        teclas: combinarFuentesTeclas(canales.teclas, extra),
      }
    : canales;
  await servicio.iniciar(entradas, {
    perfil: PERFILES[m.perfil],
    control: m.control,
    origen: m.origen === 'simulacion' ? 'simulacion' : 'reproduccion',
    fuenteDatos: m.escenario ?? m.nombre,
    fotos: op.fotos?.(reloj) ?? null,
    grabar: null,
  });
  const reproductor = new Reproductor(op.grabacion.eventos, reloj, canales, m.duracionMs);
  let terminar: (() => void) | null = null;
  const conductor = new ConductorReproduccion(reproductor, op.relojReal, op.temporizadorReal, () =>
    terminar?.(),
  );
  const cerrar = () => servicio.detener();
  return {
    servicio,
    reloj,
    duracionMs: reproductor.duracionMs,
    correr: (velocidad) =>
      new Promise<Sesion | null>((resolver, rechazar) => {
        terminar = () => cerrar().then(resolver, rechazar);
        conductor.iniciar(velocidad);
      }),
    cortar: () => {
      conductor.detener();
      return cerrar();
    },
  };
}
