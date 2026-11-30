import { useEffect, useState } from 'preact/hooks';
import type { Deteccion, EstadoDeteccion } from '../core/dominio/deteccion';
import type { Sesion } from '../core/dominio/sesion';
import type { Repositorio } from '../core/puertos/repositorio';
import { PERFILES } from '../core/perfiles/perfiles';
import { DESCRIPCION_TIPOS, TIPOS_PROBLEMA, type TipoProblema } from '../core/tipos/tipoProblema';
import { ETIQUETA_FUENTE, distancia, fechaHora, hora } from './formato';
import { Foto } from './Foto';

const ETIQUETA_ESTADO_DETECCION: Readonly<Record<EstadoDeteccion, string>> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  descartada: 'Descartada',
};

export interface PropsRevision {
  readonly repositorio: Repositorio;
  readonly sesionId: string;
  readonly alVolver: () => void;
}

/** Revisión de una sesión: confirmar, descartar o reclasificar cada detección. */
export function PantallaRevision({ repositorio, sesionId, alVolver }: PropsRevision) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [detecciones, setDetecciones] = useState<Deteccion[] | null>(null);
  const [soloPendientes, setSoloPendientes] = useState(false);

  useEffect(() => {
    void repositorio.obtenerSesion(sesionId).then(setSesion);
    void repositorio.listarDetecciones(sesionId).then(setDetecciones);
  }, [repositorio, sesionId]);

  const actualizar = async (d: Deteccion) => {
    await repositorio.guardarDeteccion(d);
    setDetecciones((lista) => lista?.map((x) => (x.id === d.id ? d : x)) ?? null);
  };
  const reclasificar = (d: Deteccion, tipo: TipoProblema) =>
    actualizar({
      ...d,
      tipo,
      tipoOriginal: d.tipoOriginal ?? (tipo === d.tipo ? null : d.tipo),
      estado: 'confirmada',
    });

  const borrarSesion = async () => {
    if (!confirm('¿Borrar la sesión con todas sus detecciones y fotos?')) return;
    await repositorio.borrarSesion(sesionId);
    alVolver();
  };

  if (!detecciones) return <main class="pantalla">Cargando…</main>;
  const cuenta = (e: EstadoDeteccion) => detecciones.filter((d) => d.estado === e).length;
  const visibles = soloPendientes ? detecciones.filter((d) => d.estado === 'pendiente') : detecciones;

  return (
    <main class="pantalla revision">
      <h1>Revisión</h1>
      {sesion && (
        <p class="subtitulo">
          {PERFILES[sesion.perfil].nombre} · {fechaHora(sesion.inicioFechaHoraMs)} ·{' '}
          {distancia(sesion.distanciaM)}
          {sesion.origen !== 'real' && ` · ${sesion.origen === 'simulacion' ? 'simulación' : 'reproducción'}`}
        </p>
      )}
      <p data-prueba="resumen-revision">
        {detecciones.length} detecciones · {cuenta('pendiente')} pendientes · {cuenta('confirmada')}{' '}
        confirmadas · {cuenta('descartada')} descartadas
      </p>
      <label class="campo-check">
        <input type="checkbox" checked={soloPendientes} onChange={() => setSoloPendientes(!soloPendientes)} />{' '}
        Solo pendientes
      </label>

      <ul class="lista-detecciones" data-prueba="detecciones">
        {visibles.map((d) => (
          <li
            key={d.id}
            class={`deteccion ${d.estado}`}
            data-prueba="deteccion"
            data-tipo={d.tipo}
            data-fuentes={[...new Set(d.candidatos.map((c) => c.fuente))].join('+')}
            data-estado={d.estado}
            data-odometro={d.odometroM.toFixed(3)}
          >
            <Foto
              repositorio={repositorio}
              fotoId={d.fotoId}
              alt={`Foto de ${DESCRIPCION_TIPOS[d.tipo].etiqueta}`}
            />
            <div class="detalle">
              <strong>{DESCRIPCION_TIPOS[d.tipo].etiqueta}</strong>
              {d.tipoOriginal && (
                <span class="ayuda"> (era {DESCRIPCION_TIPOS[d.tipoOriginal].etiqueta})</span>
              )}
              <div class="ayuda">
                {hora(d.fechaHoraMs)} ·{' '}
                {[...new Set(d.candidatos.map((c) => ETIQUETA_FUENTE[c.fuente]))].join(' + ')}
                {d.severidad !== null && ` · severidad ${d.severidad.toFixed(1).replace('.', ',')}`}
                {' · '}
                {d.ubicacion ? `±${Math.round(d.ubicacion.precisionM)} m` : 'sin ubicación'}
              </div>
              <div class="ayuda">{ETIQUETA_ESTADO_DETECCION[d.estado]}</div>
              <div class="acciones-deteccion">
                <button
                  type="button"
                  disabled={d.estado === 'confirmada'}
                  onClick={() => void actualizar({ ...d, estado: 'confirmada' })}
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  disabled={d.estado === 'descartada'}
                  onClick={() => void actualizar({ ...d, estado: 'descartada' })}
                >
                  Descartar
                </button>
                <select
                  aria-label="Reclasificar"
                  value={d.tipo}
                  onChange={(e) =>
                    void reclasificar(d, (e.currentTarget as HTMLSelectElement).value as TipoProblema)
                  }
                >
                  {TIPOS_PROBLEMA.map((t) => (
                    <option key={t} value={t}>
                      {DESCRIPCION_TIPOS[t].etiqueta}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {visibles.length === 0 && (
        <p>{soloPendientes ? 'No quedan pendientes.' : 'Esta sesión no tiene detecciones.'}</p>
      )}

      <nav class="navegacion">
        <button type="button" onClick={alVolver}>
          Volver al inicio
        </button>
        <button type="button" class="peligro" onClick={() => void borrarSesion()}>
          Borrar sesión
        </button>
      </nav>
    </main>
  );
}
