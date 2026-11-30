import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { IdBoton } from '../core/control/asignacion';
import { DESCRIPCION_TIPOS } from '../core/tipos/tipoProblema';
import type { SesionEnCurso } from './servicios';
import { ETIQUETA_ESTADO, describirDeteccion, distancia, duracion, kmh } from './formato';
import { soltarFoco, usarSesion } from './usarSesion';

/** Tiempo que hay que mantener la franja superior para salir de la pantalla negra (ms). */
const MANTENER_SALIDA_MS = 1000;

interface PropsBoton {
  readonly boton: IdBoton;
  readonly etiqueta: string;
  readonly sesion: SesionEnCurso;
  readonly clase: string;
  readonly children?: JSX.Element | string;
}

/**
 * Botón grande que manda pulsar/soltar (no «click»): así mantener = deshacer
 * funciona igual que en el control Bluetooth. No toma el foco: un Enter del
 * control no debe «apretarlo».
 */
function BotonMarca({ boton, etiqueta, sesion, clase, children }: PropsBoton) {
  const apretado = useRef(false);
  const soltar = () => {
    if (!apretado.current) return;
    apretado.current = false;
    sesion.soltar(boton);
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      class={clase}
      aria-label={etiqueta}
      data-prueba={`boton-${boton}`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        apretado.current = true;
        sesion.pulsar(boton);
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children ?? etiqueta}
    </button>
  );
}

function PantallaNegra({ sesion, alSalir }: { sesion: SesionEnCurso; alSalir: () => void }) {
  const tipos = sesion.control.tipos[sesion.perfil];
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelar = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  useEffect(() => cancelar, []);
  return (
    <div class="pantalla-negra" data-prueba="pantalla-negra">
      <div
        class="franja-salir"
        onPointerDown={(e) => {
          e.preventDefault();
          temporizador.current = setTimeout(alSalir, MANTENER_SALIDA_MS);
        }}
        onPointerUp={cancelar}
        onPointerCancel={cancelar}
        onPointerLeave={cancelar}
      >
        Mantené apretado acá para salir
      </div>
      <div class="mitades">
        <BotonMarca boton={1} etiqueta={DESCRIPCION_TIPOS[tipos[1]].etiqueta} sesion={sesion} clase="mitad">
          {''}
        </BotonMarca>
        <BotonMarca boton={2} etiqueta={DESCRIPCION_TIPOS[tipos[2]].etiqueta} sesion={sesion} clase="mitad">
          {''}
        </BotonMarca>
      </div>
    </div>
  );
}

export function PantallaRelevamiento({ sesion }: { sesion: SesionEnCurso }) {
  const estado = usarSesion(sesion);
  const [negra, setNegra] = useState(false);
  const [deteniendo, setDeteniendo] = useState(false);
  const r = estado.resumen;
  const tipos = sesion.control.tipos[sesion.perfil];
  const ultima = estado.detecciones[estado.detecciones.length - 1];
  const g = estado.grabacion;

  useEffect(() => soltarFoco(), [negra]);

  if (negra) return <PantallaNegra sesion={sesion} alSalir={() => setNegra(false)} />;

  let titulo = r ? ETIQUETA_ESTADO[r.estado] : 'Iniciando…';
  if (r?.estado === 'esperando' && !r.gpsListo)
    titulo = `Esperando GPS ${r.lecturasPrecisas}/${r.lecturasNecesarias}`;

  return (
    <main class="pantalla relevamiento">
      {sesion.tipo === 'reproduccion' && (
        <p class="banda-reproduccion">
          Reproduciendo {sesion.nombre ?? 'grabación'} · {duracion(sesion.reloj.ahoraMs())} /{' '}
          {duracion(sesion.duracionMs ?? 0)}
        </p>
      )}
      <h1 class={`estado estado-${r?.estado ?? 'detenida'}`} data-prueba="estado">
        {titulo}
      </h1>
      <dl class="datos">
        <div>
          <dt>Velocidad</dt>
          <dd>{kmh(r?.velocidadMs ?? null)}</dd>
        </div>
        <div>
          <dt>Recorrido</dt>
          <dd>{distancia(r?.distanciaM ?? 0)}</dd>
        </div>
        <div>
          <dt>Detecciones</dt>
          <dd data-prueba="contador">{estado.detecciones.length}</dd>
        </div>
        <div>
          <dt>Precisión GPS</dt>
          <dd>
            {r?.precisionM === null || r?.precisionM === undefined ? '—' : `${Math.round(r.precisionM)} m`}
          </dd>
        </div>
      </dl>
      {g && (
        <p class={g.grabando ? 'grabando' : 'grabacion-lista'} data-prueba="grabacion">
          {g.grabando
            ? `● Grabando ${duracion(g.transcurridoMs)} / ${duracion(g.maximoMs)}${g.conVideo ? '' : ' (sin video)'}`
            : `Grabación guardada (${duracion(g.transcurridoMs)})`}
        </p>
      )}
      <p class="ultima" data-prueba="ultima">
        {ultima ? `Última: ${describirDeteccion(ultima)}` : 'Sin detecciones todavía'}
      </p>
      {estado.avisos.map((a) => (
        <p key={a} class="aviso" role="status">
          {a}
        </p>
      ))}

      <div class="botones-marca">
        <BotonMarca
          boton={1}
          etiqueta={DESCRIPCION_TIPOS[tipos[1]].etiqueta}
          sesion={sesion}
          clase="boton-marca uno"
        />
        <BotonMarca
          boton={2}
          etiqueta={DESCRIPCION_TIPOS[tipos[2]].etiqueta}
          sesion={sesion}
          clase="boton-marca dos"
        />
      </div>
      <p class="ayuda">Tocá para marcar · mantené apretado para deshacer la última marca.</p>

      <div class="acciones">
        <button
          type="button"
          tabIndex={-1}
          class="boton-secundario"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setNegra(true)}
        >
          Pantalla negra
        </button>
        <button
          type="button"
          tabIndex={-1}
          class="boton-detener"
          disabled={deteniendo}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            soltarFoco();
            setDeteniendo(true);
            void sesion.detener();
          }}
        >
          {deteniendo ? 'Guardando…' : 'Detener'}
        </button>
      </div>
    </main>
  );
}
