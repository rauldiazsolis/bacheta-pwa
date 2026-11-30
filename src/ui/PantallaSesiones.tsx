import { useEffect, useState } from 'preact/hooks';
import type { Sesion } from '../core/dominio/sesion';
import type { Repositorio } from '../core/puertos/repositorio';
import { PERFILES } from '../core/perfiles/perfiles';
import { distancia, fechaHora } from './formato';

export function PantallaSesiones(props: {
  readonly repositorio: Repositorio;
  readonly alAbrir: (sesionId: string) => void;
  readonly alVolver: () => void;
}) {
  const [sesiones, setSesiones] = useState<Sesion[] | null>(null);
  useEffect(() => {
    void props.repositorio.listarSesiones().then(setSesiones);
  }, [props.repositorio]);
  return (
    <main class="pantalla">
      <h1>Sesiones</h1>
      {!sesiones && <p>Cargando…</p>}
      {sesiones?.length === 0 && <p>Todavía no hay sesiones.</p>}
      <ul class="lista">
        {sesiones?.map((s) => (
          <li key={s.id}>
            <button type="button" class="fila" onClick={() => props.alAbrir(s.id)}>
              <strong>{fechaHora(s.inicioFechaHoraMs)}</strong> · {PERFILES[s.perfil].nombre} ·{' '}
              {distancia(s.distanciaM)}
              {s.origen !== 'real' && ` · ${s.fuenteDatos ?? s.origen}`}
            </button>
          </li>
        ))}
      </ul>
      <nav class="navegacion">
        <button type="button" onClick={props.alVolver}>
          Volver
        </button>
      </nav>
    </main>
  );
}
