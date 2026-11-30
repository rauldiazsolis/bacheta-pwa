import { useEffect, useState } from 'preact/hooks';
import type { MetaGrabacion } from '../core/puertos/repositorio';
import { PERFILES } from '../core/perfiles/perfiles';
import { EXTENSION, empaquetar, type Grabacion } from '../core/grabacion/formato';
import { leerGrabacion } from '../core/grabacion/grabador';
import type { VelocidadReproduccion } from '../core/grabacion/conductor';
import type { ServiciosApp } from './servicios';
import { duracion, fechaHora, tamanio } from './formato';
import { VELOCIDADES } from './PantallaInicio';

const TIPO_ZIP = 'application/zip';

export interface PropsGrabaciones {
  readonly servicios: ServiciosApp;
  readonly alReproducir: (g: Grabacion, velocidad: VelocidadReproduccion) => void;
  readonly alVolver: () => void;
}

/** Grabaciones guardadas en el teléfono: compartir, descargar, reproducir y borrar. */
export function PantallaGrabaciones({ servicios, alReproducir, alVolver }: PropsGrabaciones) {
  const repo = servicios.repositorio;
  const [lista, setLista] = useState<MetaGrabacion[] | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [velocidad, setVelocidad] = useState<VelocidadReproduccion>(0);
  const recargar = () => void repo.listarGrabaciones().then(setLista);
  useEffect(recargar, [repo]);

  const armar = async (g: MetaGrabacion) => {
    const grabacion = await leerGrabacion(repo, g.id, servicios.version);
    return { grabacion, datos: empaquetar(grabacion), nombre: `${g.nombre}${EXTENSION}` };
  };

  const compartir = async (g: MetaGrabacion) => {
    setMensaje('Preparando el archivo…');
    const { datos, nombre } = await armar(g);
    const r = await servicios.exportador.compartir(nombre, datos, TIPO_ZIP);
    if (r === 'no-soportado') {
      servicios.exportador.descargar(nombre, datos, TIPO_ZIP);
      setMensaje(`Este navegador no puede compartir archivos: ${nombre} quedó en «Descargas».`);
    } else {
      setMensaje(r === 'compartido' ? `Compartido: ${nombre}` : null);
    }
  };

  const descargar = async (g: MetaGrabacion) => {
    const { datos, nombre } = await armar(g);
    servicios.exportador.descargar(nombre, datos, TIPO_ZIP);
    setMensaje(`Descargado: ${nombre} (queda en «Descargas»).`);
  };

  const borrar = async (g: MetaGrabacion) => {
    if (!confirm(`¿Borrar ${g.nombre}? Si no la exportaste, se pierde.`)) return;
    await repo.borrarGrabacion(g.id);
    recargar();
  };

  return (
    <main class="pantalla">
      <h1>Grabaciones</h1>
      <p class="ayuda">
        Las grabaciones quedan solo en este teléfono. Compartilas (por ejemplo, a tu Drive) para reproducirlas
        en la PC. Muestran la calle: no las subas al repositorio público.
      </p>
      <label class="campo">
        Velocidad al reproducir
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
      {mensaje && (
        <p class="aviso" role="status">
          {mensaje}
        </p>
      )}
      {!lista && <p>Cargando…</p>}
      {lista?.length === 0 && <p>Todavía no hay grabaciones. Usá «Grabar tramo» en el inicio.</p>}
      <ul class="lista" data-prueba="grabaciones">
        {lista?.map((g) => (
          <li key={g.id} class="grabacion" data-prueba="grabacion-item">
            <strong>{g.nombre}</strong>
            <div class="ayuda">
              {fechaHora(g.creadaFechaHoraMs)} · {PERFILES[g.perfil].nombre} · {duracion(g.duracionMs)} ·{' '}
              {g.bytesVideo ? `video ${tamanio(g.bytesVideo)}` : 'sin video'}
              {!g.completa && ' · incompleta'}
            </div>
            <div class="acciones-deteccion">
              <button type="button" class="boton-principal chico" onClick={() => void compartir(g)}>
                Compartir
              </button>
              <button type="button" onClick={() => void descargar(g)}>
                Descargar
              </button>
              <button
                type="button"
                onClick={() => void armar(g).then(({ grabacion }) => alReproducir(grabacion, velocidad))}
              >
                Reproducir
              </button>
              <button type="button" class="peligro" onClick={() => void borrar(g)}>
                Borrar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <nav class="navegacion">
        <button type="button" onClick={alVolver}>
          Volver
        </button>
      </nav>
    </main>
  );
}
