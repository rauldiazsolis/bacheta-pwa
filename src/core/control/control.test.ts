import { describe, expect, it } from 'vitest';
import type { EventoTecla } from '../puertos/teclas';
import { RelojManual } from '../../simulacion/relojManual';
import {
  CONFIG_CONTROL_POR_DEFECTO,
  asignarTecla,
  botonDeTecla,
  cambiarTipo,
  leerConfigControl,
  type ConfigControl,
} from './asignacion';
import { Control, type AccionControl } from './control';
import { CanalBotonesPantalla, combinarFuentesTeclas } from './botonesPantalla';
import { teclaDeDeteccion, teclaPrincipal } from './deteccionTecla';
import type { IdPerfil } from '../perfiles/perfiles';

const ev = (t: number, tipo: EventoTecla['tipo'], key: string, code = ''): EventoTecla => ({
  t,
  tipo,
  key,
  code,
  repeticion: false,
});

function correr(
  eventos: EventoTecla[],
  perfil: IdPerfil = 'bici',
  config: ConfigControl = CONFIG_CONTROL_POR_DEFECTO,
) {
  const reloj = new RelojManual();
  const acciones: AccionControl[] = [];
  const control = new Control(config, perfil, reloj, (a) => acciones.push(a));
  const ignoradas: string[] = [];
  for (const e of eventos) {
    reloj.avanzarHasta(e.t);
    if (!control.procesar(e)) ignoradas.push(e.key);
  }
  reloj.avanzar(2000);
  return { acciones, ignoradas };
}

describe('asignación de teclas', () => {
  it('por defecto: Enter, PageDown y flechas derecha/abajo = botón 1; PageUp y flechas izquierda/arriba = botón 2', () => {
    for (const key of ['Enter', 'PageDown', 'ArrowRight', 'ArrowDown'])
      expect(botonDeTecla(CONFIG_CONTROL_POR_DEFECTO, { key, code: key })?.boton).toBe(1);
    for (const key of ['PageUp', 'ArrowLeft', 'ArrowUp'])
      expect(botonDeTecla(CONFIG_CONTROL_POR_DEFECTO, { key, code: key })?.boton).toBe(2);
    expect(botonDeTecla(CONFIG_CONTROL_POR_DEFECTO, { key: 'a', code: 'KeyA' })).toBeNull();
    expect(botonDeTecla(CONFIG_CONTROL_POR_DEFECTO, { key: 'BotonPantalla2', code: 'Pantalla' })?.boton).toBe(
      2,
    );
  });

  it('asignar una tecla la mueve de botón y respeta el code si se detectó', () => {
    const config = asignarTecla(CONFIG_CONTROL_POR_DEFECTO, 2, {
      key: 'Enter',
      code: 'NumpadEnter',
      emiteSoltar: true,
    });
    expect(botonDeTecla(config, { key: 'Enter', code: 'NumpadEnter' })?.boton).toBe(2);
    // El Enter genérico (code vacío) sigue en el botón 1.
    expect(botonDeTecla(config, { key: 'Enter', code: 'Enter' })?.boton).toBe(1);
    const otra = asignarTecla(CONFIG_CONTROL_POR_DEFECTO, 2, { key: 'Enter', code: '', emiteSoltar: true });
    expect(botonDeTecla(otra, { key: 'Enter', code: 'Enter' })?.boton).toBe(2);
  });

  it('lee una configuración guardada y completa lo inválido con el valor por defecto', () => {
    expect(leerConfigControl(null)).toEqual(CONFIG_CONTROL_POR_DEFECTO);
    const leida = leerConfigControl({
      modoUnBoton: true,
      teclas: { 1: [{ key: 'x', code: 'KeyX' }], 2: 'roto' },
      tipos: { bici: { 1: 'agua', 2: 'bache' }, auto: { 1: 'inventado', 2: 'agua' } },
      dobleClicMs: -3,
    });
    expect(leida.modoUnBoton).toBe(true);
    expect(leida.teclas[1]).toEqual([{ key: 'x', code: 'KeyX', emiteSoltar: true }]);
    expect(leida.teclas[2]).toEqual(CONFIG_CONTROL_POR_DEFECTO.teclas[2]);
    expect(leida.tipos.bici).toEqual({ 1: 'agua', 2: 'bache' });
    expect(leida.tipos.auto).toEqual(CONFIG_CONTROL_POR_DEFECTO.tipos.auto);
    expect(leida.dobleClicMs).toBe(400);
  });
});

describe('Control', () => {
  it('cada botón marca el tipo asignado a ese perfil', () => {
    const eventos = [
      ev(0, 'pulsar', 'Enter'),
      ev(100, 'soltar', 'Enter'),
      ev(500, 'pulsar', 'PageUp'),
      ev(600, 'soltar', 'PageUp'),
    ];
    expect(correr(eventos, 'bici').acciones).toEqual([
      { accion: 'marcar', tipo: 'bache', boton: 1, t: 0 },
      { accion: 'marcar', tipo: 'agua', boton: 2, t: 500 },
    ]);
    expect(correr(eventos, 'caminando').acciones.map((a) => a.accion === 'marcar' && a.tipo)).toEqual([
      'vereda-rota',
      'agua',
    ]);
    const config = cambiarTipo(CONFIG_CONTROL_POR_DEFECTO, 'bici', 2, 'obstaculo');
    expect(correr(eventos, 'bici', config).acciones[1]).toMatchObject({ tipo: 'obstaculo' });
  });

  it('mantener deshace e ignora teclas no asignadas', () => {
    const { acciones, ignoradas } = correr([
      ev(0, 'pulsar', 'Enter'),
      ev(1200, 'soltar', 'Enter'),
      ev(1300, 'pulsar', 'a'),
    ]);
    expect(acciones).toEqual([{ accion: 'deshacer', t: 0 }]);
    expect(ignoradas).toEqual(['a']);
  });

  it('en modo de un botón, el doble clic marca el tipo del botón 2', () => {
    const config = { ...CONFIG_CONTROL_POR_DEFECTO, modoUnBoton: true };
    const eventos = [
      ev(0, 'pulsar', 'Enter'),
      ev(80, 'soltar', 'Enter'),
      ev(250, 'pulsar', 'Enter'),
      ev(330, 'soltar', 'Enter'),
    ];
    expect(correr(eventos, 'bici', config).acciones).toEqual([
      { accion: 'marcar', tipo: 'agua', boton: 2, t: 0 },
    ]);
    // El botón 2 (o el de pantalla) no espera el doble clic.
    const b2 = [
      ev(0, 'pulsar', 'BotonPantalla2', 'Pantalla'),
      ev(50, 'soltar', 'BotonPantalla2', 'Pantalla'),
    ];
    expect(correr(b2, 'bici', config).acciones).toEqual([{ accion: 'marcar', tipo: 'agua', boton: 2, t: 0 }]);
  });

  it('los botones en pantalla pasan por la misma máquina (mantener deshace)', () => {
    const canal = new CanalBotonesPantalla();
    const otros: EventoTecla[] = [];
    const recibidos: EventoTecla[] = [];
    const combinada = combinarFuentesTeclas(canal, {
      escuchar: (f) => {
        otros.forEach(f);
        return () => undefined;
      },
    });
    otros.push(ev(5, 'pulsar', 'Enter'));
    const cancelar = combinada.escuchar((e) => recibidos.push(e), { bloquearAccionPorDefecto: true });
    canal.pulsar(1, 10);
    canal.soltar(1, 1000);
    cancelar();
    canal.pulsar(2, 2000);
    expect(recibidos.map((e) => [e.key, e.tipo])).toEqual([
      ['Enter', 'pulsar'],
      ['BotonPantalla1', 'pulsar'],
      ['BotonPantalla1', 'soltar'],
    ]);
    expect(correr(recibidos.slice(1)).acciones).toEqual([{ accion: 'deshacer', t: 10 }]);
  });
});

describe('Detectar tecla', () => {
  const detectada = {
    key: 'Enter',
    code: 'Enter',
    pulsaciones: 3,
    repeticiones: 0,
    sinSoltar: 0,
    duracionMedianaMs: 90,
  };

  it('elige la tecla con más pulsaciones y la convierte en asignable', () => {
    const principal = teclaPrincipal([{ ...detectada, key: 'Shift', pulsaciones: 1 }, detectada]);
    expect(principal?.key).toBe('Enter');
    expect(teclaDeDeteccion(detectada)).toEqual({
      tecla: { key: 'Enter', code: 'Enter', emiteSoltar: true },
      aviso: null,
    });
    expect(teclaPrincipal([])).toBeNull();
  });

  it('avisa si el control no manda «soltar» o si es una tecla de volumen', () => {
    const sinSoltar = teclaDeDeteccion({ ...detectada, sinSoltar: 3, duracionMedianaMs: null });
    expect(sinSoltar.tecla.emiteSoltar).toBe(false);
    expect(sinSoltar.aviso).toMatch(/suelta/);
    expect(teclaDeDeteccion({ ...detectada, key: 'AudioVolumeUp' }).aviso).toMatch(/volumen/);
  });
});
