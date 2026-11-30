import { useEffect, useRef, useState } from 'preact/hooks';
import type { EventoTecla } from '../core/puertos/teclas';
import { IDS_PERFIL, PERFILES } from '../core/perfiles/perfiles';
import { DESCRIPCION_TIPOS, tiposMarcables, type TipoProblema } from '../core/tipos/tipoProblema';
import {
  CONFIG_CONTROL_POR_DEFECTO,
  IDS_BOTON,
  asignarTecla,
  cambiarTipo,
  type IdBoton,
  type TeclaAsignada,
} from '../core/control/asignacion';
import { analizarTeclas } from '../core/control/analizadorTeclas';
import { teclaDeDeteccion, teclaPrincipal } from '../core/control/deteccionTecla';
import type { Ajustes } from './ajustes';
import type { ServiciosApp } from './servicios';
import { soltarFoco } from './usarSesion';

const describirTecla = (t: TeclaAsignada) =>
  `${t.key}${t.code && t.code !== t.key ? ` (${t.code})` : ''}${t.emiteSoltar ? '' : ' · sin soltar'}`;

export interface PropsAjustes {
  readonly servicios: ServiciosApp;
  readonly ajustes: Ajustes;
  readonly alCambiar: (a: Ajustes) => void;
  readonly alVolver: () => void;
}

export function PantallaAjustes({ servicios, ajustes, alCambiar, alVolver }: PropsAjustes) {
  const control = ajustes.control;
  const [detectando, setDetectando] = useState<IdBoton | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const eventos = useRef<EventoTecla[]>([]);

  // «Detectar tecla»: se escucha hasta que el usuario toca «Listo».
  useEffect(() => {
    if (detectando === null) return;
    eventos.current = [];
    soltarFoco();
    return servicios.teclado.escuchar((e) => eventos.current.push(e), { bloquearAccionPorDefecto: true });
  }, [detectando, servicios]);

  const terminarDeteccion = () => {
    const boton = detectando;
    setDetectando(null);
    if (boton === null) return;
    const principal = teclaPrincipal(analizarTeclas(eventos.current));
    if (!principal) {
      setMensaje(
        'No llegó ninguna tecla. Si el control manda «subir volumen», Android no se la pasa a Chrome.',
      );
      return;
    }
    const { tecla, aviso } = teclaDeDeteccion(principal);
    alCambiar({ ...ajustes, control: asignarTecla(control, boton, tecla) });
    setMensaje(`Botón ${boton}: ${describirTecla(tecla)}.${aviso ? ` ${aviso}` : ''}`);
  };

  return (
    <main class="pantalla">
      <h1>Ajustes</h1>

      <h2>Qué marca cada botón</h2>
      <table class="tabla">
        <thead>
          <tr>
            <th>Perfil</th>
            <th>Botón 1</th>
            <th>Botón 2</th>
          </tr>
        </thead>
        <tbody>
          {IDS_PERFIL.map((perfil) => (
            <tr key={perfil}>
              <td>{PERFILES[perfil].nombre}</td>
              {IDS_BOTON.map((boton) => (
                <td key={boton}>
                  <select
                    aria-label={`${PERFILES[perfil].nombre}, botón ${boton}`}
                    value={control.tipos[perfil][boton]}
                    onChange={(e) =>
                      alCambiar({
                        ...ajustes,
                        control: cambiarTipo(
                          control,
                          perfil,
                          boton,
                          (e.currentTarget as HTMLSelectElement).value as TipoProblema,
                        ),
                      })
                    }
                  >
                    {tiposMarcables().map((t) => (
                      <option key={t} value={t}>
                        {DESCRIPCION_TIPOS[t].etiqueta}
                      </option>
                    ))}
                  </select>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Control Bluetooth</h2>
      <label class="campo-check">
        <input
          type="checkbox"
          checked={control.modoUnBoton}
          onChange={() =>
            alCambiar({ ...ajustes, control: { ...control, modoUnBoton: !control.modoUnBoton } })
          }
        />{' '}
        Control de un solo botón (doble clic = tipo del botón 2; agrega una espera de {control.dobleClicMs}{' '}
        ms)
      </label>
      {IDS_BOTON.map((boton) => (
        <div key={boton} class="tecla">
          <strong>Botón {boton}:</strong> {control.teclas[boton].map(describirTecla).join(', ') || 'ninguna'}
          <div>
            {detectando === boton ? (
              <button type="button" class="boton-principal chico" onClick={terminarDeteccion}>
                Listo
              </button>
            ) : (
              <button type="button" disabled={detectando !== null} onClick={() => setDetectando(boton)}>
                Detectar tecla
              </button>
            )}
          </div>
        </div>
      ))}
      {detectando !== null && (
        <p class="aviso" role="status">
          Apretá 2 o 3 veces el botón del control y después tocá «Listo».
        </p>
      )}
      {mensaje && (
        <p class="aviso" role="status" data-prueba="mensaje-ajustes">
          {mensaje}
        </p>
      )}
      <p class="ayuda">
        Mantener apretado cualquier botón ({control.mantenerMs} ms) deshace la última marca.
      </p>
      <button type="button" onClick={() => alCambiar({ ...ajustes, control: CONFIG_CONTROL_POR_DEFECTO })}>
        Restaurar valores por defecto
      </button>

      <nav class="navegacion">
        <button type="button" onClick={alVolver}>
          Volver
        </button>
      </nav>
    </main>
  );
}
