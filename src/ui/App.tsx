import { useEffect, useState } from 'preact/hooks';
import type { Sesion } from '../core/dominio/sesion';
import { cargarAjustes, guardarAjustes, type Ajustes } from './ajustes';
import type { ServiciosApp, SesionEnCurso } from './servicios';
import { PantallaInicio } from './PantallaInicio';
import { PantallaRelevamiento } from './PantallaRelevamiento';
import { PantallaRevision } from './PantallaRevision';
import { PantallaSesiones } from './PantallaSesiones';
import { PantallaGrabaciones } from './PantallaGrabaciones';
import { PantallaAjustes } from './PantallaAjustes';

export type Pantalla =
  | { readonly tipo: 'inicio' }
  | { readonly tipo: 'relevamiento'; readonly sesion: SesionEnCurso }
  | { readonly tipo: 'revision'; readonly sesionId: string }
  | { readonly tipo: 'sesiones' }
  | { readonly tipo: 'grabaciones' }
  | { readonly tipo: 'ajustes' };

export interface PropsApp {
  readonly servicios: ServiciosApp;
}

/** Navegación entre pantallas (sin enrutador: son pocas y no hace falta la URL). */
export function App({ servicios }: PropsApp) {
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'inicio' });
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void cargarAjustes(servicios.repositorio).then(setAjustes);
  }, [servicios]);

  const cambiarAjustes = (a: Ajustes) => {
    setAjustes(a);
    void guardarAjustes(servicios.repositorio, a);
  };

  /** Pasa a la pantalla de relevamiento y, cuando la sesión termina, a su revisión. */
  const seguir = (sesion: SesionEnCurso) => {
    setPantalla({ tipo: 'relevamiento', sesion });
    void sesion.terminada.then((s: Sesion | null) =>
      setPantalla(s ? { tipo: 'revision', sesionId: s.id } : { tipo: 'inicio' }),
    );
  };

  const intentar = async (accion: () => Promise<void>) => {
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!ajustes) return <main class="pantalla">Cargando…</main>;
  const volver = () => setPantalla({ tipo: 'inicio' });

  return (
    <>
      {servicios.modo === 'simulacion' && pantalla.tipo !== 'relevamiento' && (
        <div class="banda-simulacion">MODO SIMULACIÓN · datos sintéticos</div>
      )}
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      {pantalla.tipo === 'inicio' && (
        <PantallaInicio
          servicios={servicios}
          ajustes={ajustes}
          alCambiarAjustes={cambiarAjustes}
          alIniciar={(grabar) =>
            intentar(async () => {
              await servicios.prepararAudio();
              seguir(await servicios.iniciar({ perfil: ajustes.perfil, control: ajustes.control, grabar }));
            })
          }
          alReproducir={(grabacion, velocidad) =>
            intentar(async () => {
              if (velocidad > 0) await servicios.prepararAudio();
              seguir(await servicios.reproducir({ grabacion, velocidad }));
            })
          }
          alNavegar={setPantalla}
        />
      )}
      {pantalla.tipo === 'relevamiento' && <PantallaRelevamiento sesion={pantalla.sesion} />}
      {pantalla.tipo === 'revision' && (
        <PantallaRevision
          repositorio={servicios.repositorio}
          sesionId={pantalla.sesionId}
          alVolver={volver}
        />
      )}
      {pantalla.tipo === 'sesiones' && (
        <PantallaSesiones
          repositorio={servicios.repositorio}
          alAbrir={(sesionId) => setPantalla({ tipo: 'revision', sesionId })}
          alVolver={volver}
        />
      )}
      {pantalla.tipo === 'grabaciones' && (
        <PantallaGrabaciones
          servicios={servicios}
          alReproducir={(grabacion, velocidad) =>
            intentar(async () => {
              if (velocidad > 0) await servicios.prepararAudio();
              seguir(await servicios.reproducir({ grabacion, velocidad }));
            })
          }
          alVolver={volver}
        />
      )}
      {pantalla.tipo === 'ajustes' && (
        <PantallaAjustes
          servicios={servicios}
          ajustes={ajustes}
          alCambiar={cambiarAjustes}
          alVolver={volver}
        />
      )}
    </>
  );
}
