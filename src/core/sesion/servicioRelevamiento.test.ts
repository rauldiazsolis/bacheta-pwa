import { describe, expect, it } from 'vitest';
import type { Deteccion } from '../dominio/deteccion';
import type { PantallaEncendida } from '../puertos/dispositivo';
import type { GrabadoraVideo } from '../puertos/video';
import { RelojManual } from '../../simulacion/relojManual';
import { RepositorioMemoria } from '../../simulacion/repositorioMemoria';
import { SonidoRegistro } from '../../simulacion/sonidoRegistro';
import { CanalesReproduccion } from '../../simulacion/canalesReproduccion';
import { prepararReproduccion } from '../../simulacion/reproduccion';
import { generarRecorrido } from '../../simulacion/recorridoSintetico';
import { PERFILES } from '../perfiles/perfiles';
import { CONFIG_CONTROL_POR_DEFECTO } from '../control/asignacion';
import { Reproductor } from '../grabacion/reproductor';
import { desplazarEventos } from '../grabacion/eventos';
import { desempaquetar, empaquetar } from '../grabacion/formato';
import { leerGrabacion } from '../grabacion/grabador';
import { ServicioRelevamiento } from './servicioRelevamiento';

const INICIO = Date.UTC(2026, 10, 30, 19);

const recorrido = generarRecorrido({
  semilla: 11,
  origen: { latitud: -26.83, longitud: -65.2 },
  rumboGrados: 45,
  superficie: () => 'asfalto',
  orientacion: [5, 70, 0],
  tramos: [
    { duracionS: 10, velocidadKmh: 0 },
    { duracionS: 60, velocidadKmh: 14 },
    { duracionS: 8, velocidadKmh: 0 },
  ],
  golpes: [
    { odometroM: 50, amplitud: 14 },
    { odometroM: 150, amplitud: 12 },
  ],
  esquives: [{ tS: 50, amplitudGradosS: 110, periodoS: 1.2 }],
  teclas: [
    { tS: 30, key: 'PageUp' },
    { tS: 40, key: 'Enter' },
    { tS: 45, key: 'Enter', duracionMs: 1000 },
    { tS: 74, key: 'BotonPantalla1', code: 'Pantalla' },
  ],
});

/** Lo que importa de una detección (sin ids, que dependen de la sesión). */
const comparable = (ds: readonly Deteccion[]) =>
  ds.map((d) => ({ ...d, id: '', sesionId: '', fotoId: null }));

class PantallaFalsa implements PantallaEncendida {
  activa = false;
  async activar() {
    this.activa = true;
    return true;
  }
  async desactivar() {
    this.activa = false;
  }
  alCambiar() {
    return () => undefined;
  }
}

/** Corre el recorrido «en vivo» (como si viniera del hardware), grabándolo. */
async function sesionEnVivo(video: GrabadoraVideo | null) {
  // El reloj arranca en un instante cualquiera: la grabación es relativa a su inicio.
  const reloj = new RelojManual(5000, INICIO - 5000);
  const repositorio = new RepositorioMemoria();
  const sonido = new SonidoRegistro(reloj);
  const pantalla = new PantallaFalsa();
  const servicio = new ServicioRelevamiento({
    reloj,
    temporizador: reloj,
    repositorio,
    sonido,
    pantalla,
    versionApp: 'test',
    dispositivo: 'pc',
  });
  const entradas = new CanalesReproduccion();
  const estados: boolean[] = [];
  servicio.suscribir((e) => estados.push(e.activa));
  await servicio.iniciar(entradas, {
    perfil: PERFILES.bici,
    control: CONFIG_CONTROL_POR_DEFECTO,
    origen: 'real',
    fuenteDatos: null,
    fotos: null,
    grabar: { video },
  });
  expect(pantalla.activa).toBe(true);
  // Los eventos llegan con el reloj del «teléfono» (desplazados 5 s).
  const desplazados = desplazarEventos(recorrido.eventos, 5000);
  new Reproductor(desplazados, reloj, entradas, recorrido.duracionMs + 5000).reproducirTodo();
  const vivo = servicio.estado.detecciones;
  const sesion = await servicio.detener();
  expect(pantalla.activa).toBe(false);
  expect(estados.at(-1)).toBe(false);
  return { sesion, repositorio, vivo, sonido };
}

describe('ServicioRelevamiento', () => {
  it('guarda la sesión y sus detecciones, y emite los tonos', async () => {
    const { sesion, repositorio, vivo, sonido } = await sesionEnVivo(null);
    if (!sesion) throw new Error('sin sesión');
    const guardadas = await repositorio.listarDetecciones(sesion.id);
    expect(comparable(guardadas)).toEqual(comparable(vivo));
    // El bache marcado a los 40 s se deshizo a los 45 s (mantener).
    expect(guardadas.map((d) => d.tipo)).toEqual(['bache', 'agua', 'bache', 'esquive', 'bache']);
    expect((await repositorio.obtenerSesion(sesion.id))?.finFechaHoraMs).not.toBeNull();
    expect(sonido.tonos.map((t) => t.tono)).toContain('deshacer');
  });

  it('grabar → exportar → reproducir da exactamente las mismas detecciones', async () => {
    const trozos = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])];
    let entregar: ((d: Uint8Array) => void) | null = null;
    const video: GrabadoraVideo = {
      iniciar: async (alRecibir) => {
        entregar = alRecibir;
        return { tipoMime: 'video/webm' };
      },
      detener: async () => trozos.forEach((t) => entregar?.(t)),
    };
    const { sesion, repositorio, vivo } = await sesionEnVivo(video);
    if (!sesion?.grabacionId) throw new Error('sin grabación');

    const meta = await repositorio.obtenerGrabacion(sesion.grabacionId);
    expect(meta?.completa).toBe(true);
    expect(meta?.bytesVideo).toBe(5);
    const grabacion = desempaquetar(empaquetar(await leerGrabacion(repositorio, sesion.grabacionId, 'test')));
    expect(grabacion.manifiesto.creadaFechaHoraMs).toBe(INICIO);
    expect(grabacion.video).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
    // Solo se graban los primeros 2 minutos; este recorrido dura 78 s.
    expect(grabacion.eventos.length).toBe(recorrido.eventos.length);

    for (let i = 0; i < 2; i++) {
      const otroRepo = new RepositorioMemoria();
      const relojReal = new RelojManual();
      const rep = await prepararReproduccion({
        grabacion,
        repositorio: otroRepo,
        sonido: new SonidoRegistro(),
        relojReal,
        temporizadorReal: relojReal,
        versionApp: 'test',
      });
      const s = await rep.correr(0);
      const reproducidas = await otroRepo.listarDetecciones(s?.id ?? '');
      // El reloj de la reproducción empieza en 0: se compara con los tiempos relativos.
      expect(comparable(reproducidas)).toEqual(
        comparable(
          vivo.map((d) => ({
            ...d,
            t: d.t - 5000,
            candidatos: d.candidatos.map((c) => ({ ...c, t: c.t - 5000 })),
          })),
        ),
      );
      expect(s?.origen).toBe('reproduccion');
    }
  });

  it('la grabación corta sola a los 2 minutos con un tono, y la sesión sigue', async () => {
    const reloj = new RelojManual(0, INICIO);
    const repositorio = new RepositorioMemoria();
    const sonido = new SonidoRegistro(reloj);
    const servicio = new ServicioRelevamiento({
      reloj,
      temporizador: reloj,
      repositorio,
      sonido,
      pantalla: null,
      versionApp: 't',
      dispositivo: null,
    });
    const entradas = new CanalesReproduccion();
    await servicio.iniciar(entradas, {
      perfil: PERFILES.bici,
      control: CONFIG_CONTROL_POR_DEFECTO,
      origen: 'real',
      fuenteDatos: null,
      fotos: null,
      grabar: { video: null },
    });
    for (let t = 0; t <= 150_000; t += 1000) {
      reloj.avanzarHasta(t);
      entradas.alGPS({
        t,
        latitud: -26.83,
        longitud: -65.2,
        precisionM: 5,
        velocidadMs: 0,
        rumboGrados: null,
      });
    }
    await servicio.esperarGuardado();
    expect(servicio.estado.activa).toBe(true);
    expect(servicio.estado.grabacion?.grabando).toBe(false);
    expect(sonido.tonos.map((t) => t.tono)).toContain('grabacion-terminada');
    const id = servicio.estado.grabacion?.grabacionId ?? '';
    const g = await leerGrabacion(repositorio, id, 't');
    expect(g.manifiesto.duracionMs).toBe(120_000);
    expect(Math.max(...g.eventos.map((e) => (e.k === 'gps' ? e.l.t : 0)))).toBeLessThanOrEqual(120_000);
    await servicio.detener();
  });

  it('una grabación cortada (sin manifiesto) igual se puede leer', async () => {
    const reloj = new RelojManual(0, INICIO);
    const repositorio = new RepositorioMemoria();
    const servicio = new ServicioRelevamiento({
      reloj,
      temporizador: reloj,
      repositorio,
      sonido: new SonidoRegistro(),
      pantalla: null,
      versionApp: 't',
      dispositivo: null,
    });
    const entradas = new CanalesReproduccion();
    await servicio.iniciar(entradas, {
      perfil: PERFILES.auto,
      control: CONFIG_CONTROL_POR_DEFECTO,
      origen: 'real',
      fuenteDatos: null,
      fotos: null,
      grabar: { video: null },
    });
    for (let t = 0; t <= 12_000; t += 1000) {
      reloj.avanzarHasta(t);
      entradas.alGPS({
        t,
        latitud: -26.83,
        longitud: -65.2,
        precisionM: 5,
        velocidadMs: 0,
        rumboGrados: null,
      });
    }
    await servicio.esperarGuardado();
    // El teléfono «se apaga» acá: no se llama a detener().
    const id = servicio.estado.grabacion?.grabacionId ?? '';
    expect((await repositorio.obtenerGrabacion(id))?.completa).toBe(false);
    const g = await leerGrabacion(repositorio, id, 't');
    expect(g.manifiesto.perfil).toBe('auto');
    expect(g.eventos.length).toBeGreaterThanOrEqual(10);
  });
});
