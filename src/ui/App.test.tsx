// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import type { Deteccion } from '../core/dominio/deteccion';
import type { EstadoRelevamiento } from '../core/sesion/servicioRelevamiento';
import { CONFIG_CONTROL_POR_DEFECTO } from '../core/control/asignacion';
import { RepositorioMemoria } from '../simulacion/repositorioMemoria';
import { RelojManual } from '../simulacion/relojManual';
import { App } from './App';
import { PantallaRelevamiento } from './PantallaRelevamiento';
import { PantallaRevision } from './PantallaRevision';
import type { ServiciosApp, SesionEnCurso } from './servicios';

afterEach(cleanup);

function servicios(modo: 'real' | 'simulacion' = 'real'): ServiciosApp {
  return {
    modo,
    version: '1.2.3',
    repositorio: new RepositorioMemoria(),
    exportador: {
      puedeCompartir: () => false,
      compartir: async () => 'no-soportado',
      descargar: () => undefined,
    },
    teclado: { escuchar: () => () => undefined },
    escenarios: [
      { id: 'adoquin', nombre: 'Adoquín sin baches', descripcion: 'Vibración constante.', perfil: 'bici' },
    ],
    prepararAudio: async () => undefined,
    iniciar: vi.fn(),
    reproducir: vi.fn(),
    grabacionDeEscenario: vi.fn(),
  };
}

const ESTADO: EstadoRelevamiento = {
  activa: true,
  sesion: null,
  resumen: {
    estado: 'esperando',
    gpsListo: false,
    lecturasPrecisas: 1,
    lecturasNecesarias: 3,
    precisionM: 40,
    velocidadMs: null,
    distanciaM: 0,
    detecciones: 0,
    pendientes: 0,
  },
  detecciones: [],
  grabacion: { grabacionId: 'g', grabando: true, transcurridoMs: 65_000, maximoMs: 120_000, conVideo: true },
  avisos: ['No se pudo abrir la cámara: las detecciones quedan sin foto'],
};

function sesionFalsa(): SesionEnCurso & { registro: string[] } {
  const registro: string[] = [];
  return {
    registro,
    tipo: 'relevamiento',
    perfil: 'caminando',
    control: CONFIG_CONTROL_POR_DEFECTO,
    estado: () => ESTADO,
    suscribir: () => () => undefined,
    pulsar: (b) => registro.push(`pulsar ${b}`),
    soltar: (b) => registro.push(`soltar ${b}`),
    detener: async () => {
      registro.push('detener');
      return null;
    },
    terminada: new Promise(() => undefined),
    reloj: new RelojManual(),
    duracionMs: null,
    nombre: null,
  };
}

describe('<App />', () => {
  it('muestra el inicio con el perfil y la versión, y recuerda el perfil elegido', async () => {
    const s = servicios();
    render(<App servicios={s} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Bacheta' })).toBeTruthy();
    expect(screen.getByText('Versión 1.2.3')).toBeTruthy();
    expect(screen.getByText(/Botón 1: Bache · Botón 2: Agua/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Caminando' }));
    expect(screen.getByText(/Botón 1: Vereda rota/)).toBeTruthy();
    await waitFor(async () => expect(await s.repositorio.leerAjuste('perfil')).toBe('caminando'));
  });

  it('en modo simulación ofrece los escenarios en lugar del hardware', async () => {
    render(<App servicios={servicios('simulacion')} />);
    expect(await screen.findByText('MODO SIMULACIÓN · datos sintéticos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Iniciar simulación' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Iniciar relevamiento' })).toBeNull();
  });
});

describe('<PantallaRelevamiento />', () => {
  it('muestra el estado del GPS, la grabación y los avisos', () => {
    render(<PantallaRelevamiento sesion={sesionFalsa()} />);
    expect(screen.getByText('Esperando GPS 1/3')).toBeTruthy();
    expect(screen.getByText('● Grabando 1:05 / 2:00')).toBeTruthy();
    expect(screen.getByText(/No se pudo abrir la cámara/)).toBeTruthy();
  });

  it('los botones grandes mandan pulsar/soltar, con el tipo del perfil, y no toman el foco', () => {
    const sesion = sesionFalsa();
    render(<PantallaRelevamiento sesion={sesion} />);
    const vereda = screen.getByRole('button', { name: 'Vereda rota' });
    const agua = screen.getByRole('button', { name: 'Agua / derrame' });
    expect(vereda.tabIndex).toBe(-1);
    fireEvent.pointerDown(vereda);
    fireEvent.pointerUp(vereda);
    fireEvent.pointerDown(agua);
    fireEvent.pointerCancel(agua);
    expect(sesion.registro).toEqual(['pulsar 1', 'soltar 1', 'pulsar 2', 'soltar 2']);
    expect(screen.getByRole('button', { name: 'Detener' }).tabIndex).toBe(-1);
  });

  it('la pantalla negra sigue marcando con las dos mitades', () => {
    const sesion = sesionFalsa();
    render(<PantallaRelevamiento sesion={sesion} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla negra' }));
    const mitades = screen.getAllByRole('button');
    expect(mitades.map((b) => b.getAttribute('aria-label'))).toEqual(['Vereda rota', 'Agua / derrame']);
    fireEvent.pointerDown(mitades[1] as HTMLElement);
    fireEvent.pointerUp(mitades[1] as HTMLElement);
    expect(sesion.registro).toEqual(['pulsar 2', 'soltar 2']);
  });
});

describe('<PantallaRevision />', () => {
  const det = (id: string, estado: Deteccion['estado']): Deteccion => ({
    id,
    sesionId: 's',
    tipo: 'bache',
    tipoOriginal: null,
    estado,
    candidatos: [{ fuente: 'impacto', t: 0, confianza: 0.6, severidad: 1.5 }],
    confianza: 0.6,
    t: 0,
    fechaHoraMs: Date.UTC(2026, 10, 30, 18),
    ubicacion: null,
    odometroM: 0,
    severidad: 1.5,
    fotoId: null,
  });

  it('confirma, descarta y reclasifica guardando en el repositorio', async () => {
    const repo = new RepositorioMemoria();
    await repo.guardarDeteccion(det('s-1', 'pendiente'));
    await repo.guardarDeteccion(det('s-2', 'pendiente'));
    render(<PantallaRevision repositorio={repo} sesionId="s" alVolver={() => undefined} />);
    expect(
      await screen.findByText('2 detecciones · 2 pendientes · 0 confirmadas · 0 descartadas'),
    ).toBeTruthy();
    const [confirmar] = screen.getAllByRole('button', { name: 'Confirmar' });
    fireEvent.click(confirmar as HTMLElement);
    await waitFor(async () => expect((await repo.obtenerDeteccion('s-1'))?.estado).toBe('confirmada'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Descartar' })[1] as HTMLElement);
    await waitFor(async () => expect((await repo.obtenerDeteccion('s-2'))?.estado).toBe('descartada'));
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Reclasificar' })[1] as HTMLElement, {
      target: { value: 'obstaculo' },
    });
    await waitFor(async () => {
      const d = await repo.obtenerDeteccion('s-2');
      expect([d?.tipo, d?.tipoOriginal, d?.estado]).toEqual(['obstaculo', 'bache', 'confirmada']);
    });
    expect(screen.getByText('2 detecciones · 0 pendientes · 2 confirmadas · 0 descartadas')).toBeTruthy();
  });
});
