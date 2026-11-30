/**
 * Raíz de composición: el ÚNICO lugar donde se eligen las implementaciones
 * concretas de cada puerto (hardware real, reproducción de grabaciones o
 * simulación). El resto del código recibe sus dependencias por parámetro.
 *
 *  - `real`: sensores, cámara y control del teléfono; IndexedDB «bacheta».
 *  - `simulacion` (?modo=simulacion): escenarios sintéticos en lugar del
 *    hardware; IndexedDB aparte («bacheta-simulacion»).
 *  - `reproduccion`: en cualquiera de los dos, al abrir una grabación.
 */
import type { CapturadorFotos } from '../core/puertos/fotos';
import type { RelojControlable } from '../core/puertos/reloj';
import type { Sonido } from '../core/puertos/sonido';
import type { Sesion } from '../core/dominio/sesion';
import { PERFILES } from '../core/perfiles/perfiles';
import { CanalBotonesPantalla, combinarFuentesTeclas } from '../core/control/botonesPantalla';
import { CapturadorConBufer } from '../core/fotos/capturadorConBufer';
import { ServicioRelevamiento } from '../core/sesion/servicioRelevamiento';
import { relojNavegador } from '../hardware/relojNavegador';
import { temporizadorNavegador } from '../hardware/temporizadorNavegador';
import { GPSNavegador } from '../hardware/gpsNavegador';
import { MovimientoNavegador } from '../hardware/movimientoNavegador';
import { TecladoNavegador } from '../hardware/tecladoNavegador';
import { PantallaEncendidaNavegador } from '../hardware/pantallaEncendidaNavegador';
import { CamaraNavegador, RESOLUCION_GRABACION, RESOLUCION_NORMAL } from '../hardware/camaraNavegador';
import { GrabadoraVideoNavegador } from '../hardware/grabadoraVideoNavegador';
import { CapturadorFotosVideo } from '../hardware/capturadorFotosVideo';
import { SonidoNavegador } from '../hardware/sonidoNavegador';
import { ExportadorNavegador } from '../hardware/exportadorNavegador';
import { CapacidadesNavegador } from '../hardware/capacidadesNavegador';
import { RepositorioIndexedDB, pedirAlmacenamientoPersistente } from '../hardware/repositorioIndexedDB';
import { ESCENARIOS, IDS_ESCENARIO, esIdEscenario, grabacionDeEscenario } from '../simulacion/escenarios';
import { FuenteCuadrosSintetica } from '../simulacion/fuenteCuadrosSintetica';
import { SonidoRegistro } from '../simulacion/sonidoRegistro';
import { prepararReproduccion } from '../simulacion/reproduccion';
import type { ServiciosApp, SesionEnCurso } from '../ui/servicios';

export type ModoEjecucion = 'real' | 'reproduccion' | 'simulacion';

/** Lee el modo de la URL: `?modo=simulacion`; cualquier otra cosa es `real`. */
export const modoDesdeURL = (busqueda: string): 'real' | 'simulacion' =>
  new URLSearchParams(busqueda).get('modo') === 'simulacion' ? 'simulacion' : 'real';

export async function componerAplicacion(
  modo: 'real' | 'simulacion',
  version: string,
): Promise<ServiciosApp> {
  const reloj = relojNavegador;
  const temporizador = temporizadorNavegador;
  const repositorio = await RepositorioIndexedDB.abrir(
    modo === 'simulacion' ? 'bacheta-simulacion' : 'bacheta',
  );
  const sonido: Sonido = new SonidoNavegador();
  const pantalla = new PantallaEncendidaNavegador();
  const exportador = new ExportadorNavegador();
  const teclado = new TecladoNavegador(reloj);
  let dispositivo: string | null = null;
  void new CapacidadesNavegador().detectar().then(
    (c) => (dispositivo = c.modeloTelefono),
    () => undefined,
  );
  let persistenciaPedida = false;
  const pedirPersistencia = () => {
    if (persistenciaPedida) return;
    persistenciaPedida = true;
    void pedirAlmacenamientoPersistente();
  };

  /** Termina cuando se llama a `detener` (relevamiento en vivo). */
  function promesaDeFin() {
    let resolver: (s: Sesion | null) => void = () => undefined;
    const promesa = new Promise<Sesion | null>((r) => (resolver = r));
    return { promesa, resolver };
  }

  return {
    modo,
    version,
    repositorio,
    exportador,
    teclado,
    escenarios: IDS_ESCENARIO.map((id) => ESCENARIOS[id]),
    prepararAudio: () => sonido.desbloquear(),

    async iniciar({ perfil, control, grabar }): Promise<SesionEnCurso> {
      pedirPersistencia();
      const servicio = new ServicioRelevamiento({
        reloj,
        temporizador,
        repositorio,
        sonido,
        pantalla,
        versionApp: version,
        dispositivo,
      });
      const botones = new CanalBotonesPantalla();
      const camara = new CamaraNavegador(grabar ? RESOLUCION_GRABACION : RESOLUCION_NORMAL);
      const capturador = new CapturadorConBufer(camara.comoFuenteCuadros(), reloj, temporizador);
      const fotos: CapturadorFotos = {
        iniciar: async () => {
          try {
            await camara.iniciar();
          } catch {
            return false;
          }
          return capturador.iniciar();
        },
        fotoEn: (t) => capturador.fotoEn(t),
        detener: () => {
          capturador.detener();
          camara.detener();
        },
      };
      await servicio.iniciar(
        {
          gps: new GPSNavegador(reloj),
          movimiento: new MovimientoNavegador(reloj),
          teclas: combinarFuentesTeclas(teclado, botones),
        },
        {
          perfil: PERFILES[perfil],
          control,
          origen: 'real',
          fuenteDatos: null,
          fotos,
          grabar: grabar ? { video: new GrabadoraVideoNavegador(() => camara.flujoActual) } : null,
        },
      );
      const fin = promesaDeFin();
      return {
        tipo: 'relevamiento',
        perfil,
        control,
        estado: () => servicio.estado,
        suscribir: (o) => servicio.suscribir(o),
        pulsar: (b) => botones.pulsar(b, reloj.ahoraMs()),
        soltar: (b) => botones.soltar(b, reloj.ahoraMs()),
        detener: async () => {
          const s = await servicio.detener();
          fin.resolver(s);
          return s;
        },
        terminada: fin.promesa,
        reloj,
        duracionMs: null,
        nombre: null,
      };
    },

    async reproducir({ grabacion, velocidad }): Promise<SesionEnCurso> {
      const m = grabacion.manifiesto;
      const botones = new CanalBotonesPantalla();
      let relojSesion: RelojControlable | null = null;
      const video = grabacion.video;
      const r = await prepararReproduccion({
        grabacion,
        repositorio,
        // La reproducción instantánea no suena (serían decenas de tonos de golpe).
        sonido: velocidad === 0 ? new SonidoRegistro() : sonido,
        relojReal: reloj,
        temporizadorReal: temporizador,
        versionApp: version,
        fotos: (rel) =>
          video && m.video
            ? new CapturadorFotosVideo(video, m.video.tipoMime, m.video.inicioMs)
            : new CapturadorConBufer(new FuenteCuadrosSintetica(rel), rel, rel),
        teclasEnVivo: (rel) => {
          relojSesion = rel;
          return combinarFuentesTeclas(new TecladoNavegador(rel), botones);
        },
      });
      const ahora = () => relojSesion?.ahoraMs() ?? 0;
      const terminada = r.correr(velocidad);
      return {
        tipo: 'reproduccion',
        perfil: m.perfil,
        control: m.control,
        estado: () => r.servicio.estado,
        suscribir: (o) => r.servicio.suscribir(o),
        pulsar: (b) => botones.pulsar(b, ahora()),
        soltar: (b) => botones.soltar(b, ahora()),
        detener: () => r.cortar(),
        terminada,
        reloj: r.reloj,
        duracionMs: r.duracionMs,
        nombre: m.escenario && esIdEscenario(m.escenario) ? ESCENARIOS[m.escenario].nombre : m.nombre,
      };
    },

    grabacionDeEscenario: (id) => grabacionDeEscenario(esIdEscenario(id) ? id : 'asfalto-baches', version),
  };
}
