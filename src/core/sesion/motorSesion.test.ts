import { describe, expect, it } from 'vitest';
import { RelojManual } from '../../simulacion/relojManual';
import { generarRecorrido, type OpcionesRecorrido } from '../../simulacion/recorridoSintetico';
import { PERFILES, type IdPerfil } from '../perfiles/perfiles';
import { CONFIG_CONTROL_POR_DEFECTO } from '../control/asignacion';
import { Reproductor } from '../grabacion/reproductor';
import { fuentesDe } from '../dominio/deteccion';
import { ProyeccionLocal } from '../geo/proyeccionLocal';
import { MotorSesion, type EventoMotor } from './motorSesion';

const ORIGEN = { latitud: -26.8303, longitud: -65.2038 };

/** Corre un recorrido sintético completo por el motor y devuelve lo que emitió. */
function correr(perfil: IdPerfil, opciones: Partial<OpcionesRecorrido> & Pick<OpcionesRecorrido, 'tramos'>) {
  const recorrido = generarRecorrido({
    semilla: 3,
    origen: ORIGEN,
    rumboGrados: 0,
    superficie: () => 'asfalto',
    orientacion: [20, 65, -10],
    ...opciones,
  });
  const reloj = new RelojManual(0, Date.UTC(2026, 10, 30, 15));
  const eventos: EventoMotor[] = [];
  const motor = new MotorSesion(
    {
      sesionId: 's',
      perfil: PERFILES[perfil],
      control: CONFIG_CONTROL_POR_DEFECTO,
      reloj,
      temporizador: reloj,
    },
    (e) => eventos.push(e),
  );
  motor.iniciar();
  new Reproductor(
    recorrido.eventos,
    reloj,
    {
      alGPS: (l) => motor.procesarGPS(l),
      alMovimiento: (l) => motor.procesarMovimiento(l),
      alTecla: (e) => motor.procesarTecla(e),
    },
    recorrido.duracionMs + 2000,
  ).reproducirTodo();
  motor.detener();
  return { motor, eventos, recorrido };
}

const estados = (eventos: EventoMotor[]) => eventos.flatMap((e) => (e.tipo === 'estado' ? [e.estado] : []));
const tonos = (eventos: EventoMotor[]) => eventos.flatMap((e) => (e.tipo === 'tono' ? [e.tono] : []));

describe('MotorSesion', () => {
  // 10 s quieto (GPS en frío) + 40 s a 12 km/h + 10 s quieto.
  const tramos = [
    { duracionS: 10, velocidadKmh: 0 },
    { duracionS: 40, velocidadKmh: 12 },
    { duracionS: 10, velocidadKmh: 0 },
  ];

  it('recorre los estados con sus tonos', () => {
    const { eventos } = correr('bici', { tramos });
    expect(estados(eventos)).toEqual(['esperando', 'relevando', 'pausada', 'detenida']);
    expect(tonos(eventos)).toEqual(['sesion-iniciada', 'gps-listo', 'relevando', 'pausa', 'sesion-detenida']);
  });

  it('detecta los baches con el IMU, ubicados bajo la rueda y pendientes de revisión', () => {
    const golpes = [
      { odometroM: 40, amplitud: 14 },
      { odometroM: 90, amplitud: 14 },
    ];
    const { motor, recorrido } = correr('bici', { tramos, golpes });
    const detecciones = motor.detecciones;
    expect(detecciones.map((d) => [d.tipo, fuentesDe(d), d.estado])).toEqual([
      ['bache', ['impacto'], 'pendiente'],
      ['bache', ['impacto'], 'pendiente'],
    ]);
    const proy = new ProyeccionLocal(ORIGEN);
    // El odómetro (v·dt) cuenta desde que arranca el relevamiento y es mucho
    // más preciso que el GPS: la distancia entre los dos baches es de 50 m.
    const [a, b] = detecciones;
    expect(Math.abs((b?.odometroM ?? 0) - (a?.odometroM ?? 0) - 50)).toBeLessThan(1);
    detecciones.forEach((d, i) => {
      // El instante del pico, a menos de 60 ms del golpe real.
      expect(d.t - (recorrido.instantesGolpes[i] ?? 0)).toBeLessThan(60);
      expect(d.t - (recorrido.instantesGolpes[i] ?? 0)).toBeGreaterThanOrEqual(0);
      // Ubicación hacia el norte, cerca del punto real (el GPS tiene ~5 m de error).
      const y = proy.aLocal(d.ubicacion ?? ORIGEN).y;
      expect(Math.abs(y - (golpes[i]?.odometroM ?? 0))).toBeLessThan(12);
      expect(d.severidad).toBeGreaterThan(0);
    });
  });

  it('no detecta impactos fuera de «relevando» ni en Caminando', () => {
    // Golpe a los 5 s quieto (antes de arrancar): no cuenta.
    const quieto = correr('bici', { tramos, golpes: [{ odometroM: 0, amplitud: 20 }] });
    expect(quieto.motor.detecciones).toEqual([]);
    const caminando = correr('caminando', {
      tramos: [
        { duracionS: 10, velocidadKmh: 0 },
        { duracionS: 40, velocidadKmh: 4.5 },
      ],
      caminando: true,
      golpes: [{ odometroM: 30, amplitud: 14 }],
    });
    expect(estados(caminando.eventos)).toContain('relevando');
    expect(caminando.motor.detecciones).toEqual([]);
  });

  it('el botón marca el tipo del perfil y confirma un impacto cercano', () => {
    // A 12 km/h (3,33 m/s): el golpe en 50 m ocurre a ~10 + 1 + 15 s ≈ 25,6 s.
    const { motor, eventos } = correr('bici', {
      tramos,
      golpes: [{ odometroM: 50, amplitud: 14 }],
      teclas: [
        { tS: 25.9, key: 'Enter' },
        { tS: 35, key: 'PageUp' },
        { tS: 55, key: 'Enter' },
      ],
    });
    expect(motor.detecciones.map((d) => [d.tipo, fuentesDe(d), d.estado])).toEqual([
      ['bache', ['impacto', 'boton'], 'confirmada'],
      ['agua', ['boton'], 'confirmada'],
      // En pausa los botones siguen marcando.
      ['bache', ['boton'], 'confirmada'],
    ]);
    expect(tonos(eventos).filter((t) => t.startsWith('marca'))).toEqual(['marca-1', 'marca-2', 'marca-1']);
    expect(motor.detecciones[0]?.confianza).toBe(1);
  });

  it('mantener deshace la última marca; sin marcas avisa', () => {
    const { motor, eventos } = correr('bici', {
      tramos,
      teclas: [
        { tS: 20, key: 'Enter' },
        { tS: 22, key: 'PageUp' },
        { tS: 24, key: 'Enter', duracionMs: 1000 },
        { tS: 26, key: 'Enter', duracionMs: 1000 },
        { tS: 28, key: 'Enter', duracionMs: 1000 },
      ],
    });
    expect(motor.detecciones).toEqual([]);
    expect(eventos.filter((e) => e.tipo === 'deteccion-eliminada')).toHaveLength(2);
    expect(tonos(eventos).filter((t) => t.includes('deshacer'))).toEqual([
      'deshacer',
      'deshacer',
      'nada-que-deshacer',
    ]);
  });

  it('deshacer una marca que confirmó un impacto deja el impacto pendiente', () => {
    const { motor } = correr('bici', {
      tramos,
      golpes: [{ odometroM: 50, amplitud: 14 }],
      teclas: [
        { tS: 25.9, key: 'Enter' },
        { tS: 30, key: 'Enter', duracionMs: 1000 },
      ],
    });
    expect(motor.detecciones.map((d) => [fuentesDe(d), d.estado])).toEqual([[['impacto'], 'pendiente']]);
  });

  it('pide la foto del impacto de cuando el bache estaba 2,5 m adelante', () => {
    const { eventos, motor } = correr('bici', { tramos, golpes: [{ odometroM: 50, amplitud: 14 }] });
    const pedido = eventos.find((e) => e.tipo === 'foto');
    const d = motor.detecciones[0];
    if (!pedido || pedido.tipo !== 'foto' || !d) throw new Error('Falta el pedido de foto');
    // 2,5 m a ~3,33 m/s ≈ 750 ms antes del pico.
    expect(d.t - pedido.tObjetivo).toBeGreaterThan(650);
    expect(d.t - pedido.tObjetivo).toBeLessThan(850);
  });

  it('detecta un esquive y lo ubica 2 m adelante del inicio de la maniobra', () => {
    const { motor } = correr('bici', { tramos, esquives: [{ tS: 30, amplitudGradosS: 110, periodoS: 1.2 }] });
    expect(motor.detecciones.map((d) => [d.tipo, fuentesDe(d)])).toEqual([['esquive', ['esquive']]]);
  });

  it('adoquín sin baches no genera detecciones', () => {
    const { motor } = correr('bici', { tramos, superficie: () => 'adoquin' });
    expect(motor.detecciones).toEqual([]);
  });

  it('ignora todo mientras está detenida', () => {
    const reloj = new RelojManual();
    const eventos: EventoMotor[] = [];
    const motor = new MotorSesion(
      {
        sesionId: 's',
        perfil: PERFILES.bici,
        control: CONFIG_CONTROL_POR_DEFECTO,
        reloj,
        temporizador: reloj,
      },
      (e) => eventos.push(e),
    );
    motor.procesarTecla({ t: 0, tipo: 'pulsar', key: 'Enter', code: 'Enter', repeticion: false });
    motor.procesarTecla({ t: 50, tipo: 'soltar', key: 'Enter', code: 'Enter', repeticion: false });
    expect(eventos).toEqual([]);
  });

  it('la misma secuencia de eventos produce exactamente las mismas salidas', () => {
    const opciones = {
      tramos,
      golpes: [{ odometroM: 50, amplitud: 14 }],
      esquives: [{ tS: 40, amplitudGradosS: 110, periodoS: 1.2 }],
      teclas: [{ tS: 20, key: 'Enter' }],
    };
    expect(correr('bici', opciones).eventos).toEqual(correr('bici', opciones).eventos);
  });
});
