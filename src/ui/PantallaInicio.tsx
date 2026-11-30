import { useState } from 'preact/hooks';
import { IDS_PERFIL, PERFILES } from '../core/perfiles/perfiles';
import { DESCRIPCION_TIPOS } from '../core/tipos/tipoProblema';
import { desempaquetar, type Grabacion } from '../core/grabacion/formato';
import type { VelocidadReproduccion } from '../core/grabacion/conductor';
import type { Ajustes } from './ajustes';
import type { Pantalla } from './App';
import type { ServiciosApp } from './servicios';

export interface PropsInicio {
  readonly servicios: ServiciosApp;
  readonly ajustes: Ajustes;
  readonly alCambiarAjustes: (a: Ajustes) => void;
  readonly alIniciar: (grabar: boolean) => void;
  readonly alReproducir: (g: Grabacion, velocidad: VelocidadReproduccion) => void;
  readonly alNavegar: (p: Pantalla) => void;
}

export const VELOCIDADES: readonly { valor: VelocidadReproduccion; etiqueta: string }[] = [
  { valor: 0, etiqueta: 'Instantánea' },
  { valor: 1, etiqueta: 'Tiempo real' },
  { valor: 4, etiqueta: '× 4' },
];

/** Lee un archivo .bacheta.zip elegido por el usuario. */
export async function leerArchivoGrabacion(archivo: File): Promise<Grabacion> {
  return desempaquetar(new Uint8Array(await archivo.arrayBuffer()));
}

export function PantallaInicio({
  servicios,
  ajustes,
  alCambiarAjustes,
  alIniciar,
  alReproducir,
  alNavegar,
}: PropsInicio) {
  const simulacion = servicios.modo === 'simulacion';
  const [escenario, setEscenario] = useState(servicios.escenarios[0]?.id ?? '');
  const [velocidad, setVelocidad] = useState<VelocidadReproduccion>(simulacion ? 1 : 0);
  const [error, setError] = useState<string | null>(null);
  const tipos = ajustes.control.tipos[ajustes.perfil];

  const abrirArchivo = async (e: Event) => {
    const entrada = e.currentTarget as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo) return;
    setError(null);
    try {
      alReproducir(await leerArchivoGrabacion(archivo), velocidad);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <main class="pantalla">
      <h1>Bacheta</h1>
      <p class="subtitulo">Relevamiento vial manos libres</p>

      {!simulacion && (
        <section>
          <h2>Perfil</h2>
          <div class="grupo-perfiles" role="radiogroup" aria-label="Perfil">
            {IDS_PERFIL.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={ajustes.perfil === id}
                class={ajustes.perfil === id ? 'perfil elegido' : 'perfil'}
                onClick={() => alCambiarAjustes({ ...ajustes, perfil: id })}
              >
                {PERFILES[id].nombre}
              </button>
            ))}
          </div>
          <p class="ayuda">
            Botón 1: {DESCRIPCION_TIPOS[tipos[1]].etiqueta} · Botón 2: {DESCRIPCION_TIPOS[tipos[2]].etiqueta}
          </p>
          <button type="button" class="boton-principal" onClick={() => alIniciar(false)}>
            Iniciar relevamiento
          </button>
          <button type="button" class="boton-secundario" onClick={() => alIniciar(true)}>
            Grabar tramo (2 min)
          </button>
          <p class="ayuda">
            «Grabar tramo» releva igual y además guarda video y sensores para probar después en la PC.
          </p>
        </section>
      )}

      {simulacion && (
        <section>
          <h2>Simulador</h2>
          <label class="campo">
            Escenario
            <select
              value={escenario}
              onChange={(e) => setEscenario((e.currentTarget as HTMLSelectElement).value)}
            >
              {servicios.escenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </label>
          <p class="ayuda">{servicios.escenarios.find((s) => s.id === escenario)?.descripcion}</p>
          <button
            type="button"
            class="boton-principal"
            onClick={() => alReproducir(servicios.grabacionDeEscenario(escenario), velocidad)}
          >
            Iniciar simulación
          </button>
        </section>
      )}

      <section>
        <h2>Reproducir una grabación</h2>
        <label class="campo">
          Velocidad
          <select
            value={String(velocidad)}
            onChange={(e) =>
              setVelocidad(Number((e.currentTarget as HTMLSelectElement).value) as VelocidadReproduccion)
            }
          >
            {VELOCIDADES.map((v) => (
              <option key={v.valor} value={String(v.valor)}>
                {v.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label class="boton-secundario boton-archivo">
          Abrir grabación…
          <input type="file" accept=".zip,application/zip" onChange={(e) => void abrirArchivo(e)} />
        </label>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
      </section>

      <nav class="navegacion">
        <button type="button" onClick={() => alNavegar({ tipo: 'sesiones' })}>
          Sesiones
        </button>
        <button type="button" onClick={() => alNavegar({ tipo: 'grabaciones' })}>
          Grabaciones
        </button>
        <button type="button" onClick={() => alNavegar({ tipo: 'ajustes' })}>
          Ajustes
        </button>
      </nav>
      <p class="version">Versión {servicios.version}</p>
    </main>
  );
}
