import type { IdPerfil } from '../core/perfiles/perfiles';
import type { Grabacion } from '../core/grabacion/formato';
import { FORMATO, VERSION_FORMATO, nombreGrabacion } from '../core/grabacion/formato';
import { CONFIG_CONTROL_POR_DEFECTO } from '../core/control/asignacion';
import { generarRecorrido, type OpcionesRecorrido } from './recorridoSintetico';

export const IDS_ESCENARIO = ['asfalto-baches', 'adoquin', 'charco', 'caminando'] as const;
export type IdEscenario = (typeof IDS_ESCENARIO)[number];

export interface Escenario {
  readonly id: IdEscenario;
  readonly nombre: string;
  readonly descripcion: string;
  readonly perfil: IdPerfil;
  readonly opciones: Omit<OpcionesRecorrido, 'origen' | 'semilla'>;
}

/** Calle Muñecas, San Miguel de Tucumán (solo un punto de partida plausible). */
const ORIGEN = { latitud: -26.8241, longitud: -65.2049 };
const QUIETO = { duracionS: 12, velocidadKmh: 0 };

export const ESCENARIOS: Readonly<Record<IdEscenario, Escenario>> = {
  'asfalto-baches': {
    id: 'asfalto-baches',
    nombre: 'Asfalto con baches',
    descripcion: 'Bici a 15 km/h: 3 baches (uno marcado también con el botón) y un esquive.',
    perfil: 'bici',
    opciones: {
      rumboGrados: 0,
      tramos: [QUIETO, { duracionS: 70, velocidadKmh: 15 }, { duracionS: 10, velocidadKmh: 0 }],
      superficie: () => 'asfalto',
      orientacion: [10, 70, -5],
      golpes: [
        { odometroM: 60, amplitud: 13 },
        { odometroM: 140, amplitud: 16 },
        { odometroM: 230, amplitud: 11 },
      ],
      // A 15 km/h (4,17 m/s) el golpe de 140 m ocurre a los ~46 s.
      teclas: [{ tS: 46.2, key: 'Enter' }],
      esquives: [{ tS: 60, amplitudGradosS: 110, periodoS: 1.2 }],
    },
  },
  adoquin: {
    id: 'adoquin',
    nombre: 'Adoquín sin baches',
    descripcion: 'Bici a 12 km/h sobre adoquín: vibración constante y ningún bache.',
    perfil: 'bici',
    opciones: {
      rumboGrados: 90,
      tramos: [QUIETO, { duracionS: 70, velocidadKmh: 12 }, { duracionS: 10, velocidadKmh: 0 }],
      superficie: () => 'adoquin',
      orientacion: [-30, 60, 10],
    },
  },
  charco: {
    id: 'charco',
    nombre: 'Un charco',
    descripcion: 'Bici a 12 km/h: se esquiva un charco y se marca con el botón de agua.',
    perfil: 'bici',
    opciones: {
      rumboGrados: 180,
      tramos: [QUIETO, { duracionS: 50, velocidadKmh: 12 }, { duracionS: 10, velocidadKmh: 0 }],
      superficie: (m) => (m > 120 ? 'adoquin' : 'asfalto'),
      orientacion: [0, 75, 0],
      esquives: [{ tS: 35, amplitudGradosS: 100, periodoS: 1.3 }],
      teclas: [{ tS: 37, key: 'PageUp' }],
    },
  },
  caminando: {
    id: 'caminando',
    nombre: 'Caminando',
    descripcion: 'A pie a 4,5 km/h con el teléfono en la mano: 2 veredas rotas y un charco marcados a mano.',
    perfil: 'caminando',
    opciones: {
      rumboGrados: 270,
      tramos: [QUIETO, { duracionS: 90, velocidadKmh: 4.5 }, { duracionS: 15, velocidadKmh: 0 }],
      superficie: () => 'asfalto',
      orientacion: [0, 50, 15],
      caminando: true,
      teclas: [
        { tS: 40, key: 'Enter' },
        { tS: 70, key: 'Enter' },
        { tS: 85, key: 'PageUp' },
      ],
    },
  },
};

/** Fecha fija para que los escenarios sean idénticos en cada ejecución. */
const CREADA = Date.UTC(2026, 10, 30, 18, 0, 0);

/** Genera el escenario como una grabación (mismo formato que una real, sin video). */
export function grabacionDeEscenario(id: IdEscenario, versionApp: string, semilla = 1): Grabacion {
  const esc = ESCENARIOS[id];
  const r = generarRecorrido({ ...esc.opciones, origen: ORIGEN, semilla });
  return {
    manifiesto: {
      formato: FORMATO,
      version: VERSION_FORMATO,
      versionApp,
      nombre: `${nombreGrabacion(CREADA, esc.perfil)}-${id}`,
      creadaFechaHoraMs: CREADA,
      perfil: esc.perfil,
      control: CONFIG_CONTROL_POR_DEFECTO,
      duracionMs: r.duracionMs,
      origen: 'simulacion',
      escenario: id,
      dispositivo: null,
      video: null,
    },
    eventos: r.eventos,
    video: null,
  };
}

export function esIdEscenario(v: unknown): v is IdEscenario {
  return typeof v === 'string' && (IDS_ESCENARIO as readonly string[]).includes(v);
}
