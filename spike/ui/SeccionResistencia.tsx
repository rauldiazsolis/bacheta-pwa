import { useEffect, useRef, useState } from 'preact/hooks';
import type { ConfigEstimador } from '../../src/core/puertos/profundidad';
import type { ImagenRGBA } from '../../src/core/puertos/imagen';
import {
  configuracionMasRapida,
  type ResultadoConfiguracion,
} from '../../src/core/factibilidad/benchmarkModelo';
import type { PruebaResistencia } from '../../src/core/factibilidad/informe';
import { resumirResistencia, type MuestraResistencia } from '../../src/core/factibilidad/resistencia';
import { resumir } from '../../src/core/estadisticas/resumen';
import { TAMANIOS_ENTRADA } from '../../src/core/vision/modelo';
import type { ServiciosSpike } from './servicios';
import { duracion, fps, ms, num } from './formato';

interface Props {
  readonly servicios: ServiciosSpike;
  readonly resultadosModelo: readonly ResultadoConfiguracion[];
  readonly hayWebGPU: boolean;
  readonly obtenerImagen: (lado: number) => ImagenRGBA;
  readonly prepararImagen: () => Promise<void>;
  readonly prueba: PruebaResistencia | null;
  readonly alTerminar: (prueba: PruebaResistencia) => void;
  /** El modelo es compartido: no se puede empezar mientras se mide en la sección 2. */
  readonly modeloOcupado: boolean;
  readonly alOcupar: (ocupado: boolean) => void;
}

interface Estado {
  readonly transcurridoMs: number;
  readonly ultima: MuestraResistencia | null;
}

const esperarTurno = () => new Promise<void>((r) => setTimeout(r, 0));
const clave = (c: ConfigEstimador) => `${c.backend}-${c.precision}`;

export function SeccionResistencia(props: Props) {
  const { servicios, resultadosModelo, hayWebGPU, obtenerImagen, prepararImagen, prueba, alTerminar } = props;
  const [tamanio, setTamanio] = useState<number>(TAMANIOS_ENTRADA[0]);
  // Lo que eligió el usuario a mano; si no eligió nada (o ya no es una opción), se
  // usa la configuración más rápida en el tamaño elegido según la sección 2.
  const [elegida, setElegida] = useState<string | null>(null);
  const funcionaron = resultadosModelo.filter((r) => !r.error && r.porTamanio.some((t) => !t.error));
  const respaldo: ConfigEstimador = hayWebGPU
    ? { backend: 'webgpu', precision: 'fp16' }
    : { backend: 'wasm', precision: 'q8' };
  const opciones: ConfigEstimador[] = funcionaron.length
    ? funcionaron.map(({ backend, precision }) => ({ backend, precision }))
    : [respaldo];
  const config: ConfigEstimador =
    opciones.find((o) => clave(o) === elegida) ??
    configuracionMasRapida(resultadosModelo, tamanio) ??
    (opciones[0] as ConfigEstimador);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelado = useRef(false);
  useEffect(
    () => () => {
      cancelado.current = true;
    },
    [],
  );

  const correr = async () => {
    const { reloj, estimador, bateria, pantalla, tiempos } = servicios;
    cancelado.current = false;
    props.alOcupar(true);
    setError(null);
    setEstado({ transcurridoMs: 0, ultima: null });
    await prepararImagen();
    let pantallaActiva = await pantalla.activar();
    const dejarDeOir = pantalla.alCambiar((activa) => (pantallaActiva = activa));
    try {
      await estimador.cargar(config, () => undefined);
    } catch (e) {
      dejarDeOir();
      await pantalla.desactivar();
      props.alOcupar(false);
      setEstado(null);
      setError(e instanceof Error ? e.message : String(e));
      return;
    }

    const muestras: MuestraResistencia[] = [];
    let cuadros = 0;
    let tiemposCuadro: number[] = [];
    const inicio = reloj.ahoraMs();
    const tomarMuestra = async () => {
      const b = await bateria.leer();
      const muestra: MuestraResistencia = {
        t: reloj.ahoraMs(),
        nivelBateria: b?.nivel ?? null,
        cargando: b?.cargando ?? null,
        cuadros,
        msCuadroMediana: resumir(tiemposCuadro)?.mediana ?? null,
        pantallaActiva,
      };
      muestras.push(muestra);
      cuadros = 0;
      tiemposCuadro = [];
      setEstado({ transcurridoMs: muestra.t - inicio, ultima: muestra });
    };

    await tomarMuestra();
    let proxima = inicio + tiempos.resistenciaIntervaloMs;
    try {
      while (!cancelado.current && reloj.ahoraMs() - inicio < tiempos.resistenciaMs) {
        const t0 = reloj.ahoraMs();
        await estimador.estimar(obtenerImagen(tamanio));
        tiemposCuadro.push(reloj.ahoraMs() - t0);
        cuadros++;
        if (reloj.ahoraMs() >= proxima) {
          await tomarMuestra();
          proxima += tiempos.resistenciaIntervaloMs;
        }
        await esperarTurno();
      }
      await tomarMuestra();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      dejarDeOir();
      await pantalla.desactivar();
      await estimador.liberar().catch(() => undefined);
      props.alOcupar(false);
    }
    setEstado(null);
    alTerminar({ config, tamanio, resumen: resumirResistencia(muestras), muestras });
  };

  const r = prueba?.resumen;

  return (
    <section aria-labelledby="t-resistencia">
      <h2 id="t-resistencia">5. Resistencia ({duracion(servicios.tiempos.resistenciaMs)})</h2>
      <p>
        Desconectá el cargador y dejá el teléfono al aire libre, en condiciones parecidas a las reales. La
        pantalla queda encendida y el modelo corre sin parar.
      </p>
      <p class="aviso">
        Una sola prueba por teléfono: el informe guarda la última. Viene elegida la configuración más rápida
        de la sección 2.
      </p>
      <div class="botones">
        <label>
          Configuración{' '}
          <select
            disabled={estado !== null}
            value={clave(config)}
            onChange={(e) => setElegida(e.currentTarget.value)}
          >
            {opciones.map((o) => (
              <option key={clave(o)} value={clave(o)}>
                {o.backend === 'webgpu' ? 'WebGPU' : 'WASM'} {o.precision}
              </option>
            ))}
          </select>
        </label>
        <label>
          Lado{' '}
          <select
            disabled={estado !== null}
            value={tamanio}
            onChange={(e) => setTamanio(Number(e.currentTarget.value))}
          >
            {TAMANIOS_ENTRADA.map((t) => (
              <option key={t} value={t}>
                {t} px
              </option>
            ))}
          </select>
        </label>
      </div>
      <div class="botones">
        {estado === null ? (
          <button type="button" onClick={correr} disabled={props.modeloOcupado}>
            Empezar prueba de resistencia
          </button>
        ) : (
          <button type="button" onClick={() => (cancelado.current = true)}>
            Terminar ahora
          </button>
        )}
      </div>
      {props.modeloOcupado && estado === null && (
        <p role="status">Esperá a que termine la medición del modelo.</p>
      )}
      {error && <p class="error">{error}</p>}
      {estado && (
        <p role="status">
          {duracion(estado.transcurridoMs)} de {duracion(servicios.tiempos.resistenciaMs)} · cuadro{' '}
          {ms(estado.ultima?.msCuadroMediana)} · batería{' '}
          {num(estado.ultima?.nivelBateria ? estado.ultima.nivelBateria * 100 : null, 0, '%')}
        </p>
      )}
      {r && (
        <dl class="datos" data-prueba="resultados-resistencia">
          <dt>Duración</dt>
          <dd>{num(r.duracionMin, 1, 'min')}</dd>
          <dt>Batería consumida</dt>
          <dd>
            {r.estuvoCargando
              ? 'estuvo cargando'
              : `${num(r.consumoPorcentual, 1, '%')} (${num(r.consumoPorHora, 1, '%/h')})`}
          </dd>
          <dt>Ritmo al inicio → al final</dt>
          <dd>
            {fps(r.msCuadroInicio)} → {fps(r.msCuadroFinal)} (caída {num(r.caidaRendimientoPct, 0, '%')})
          </dd>
          <dt>Pérdidas de pantalla encendida</dt>
          <dd>{r.perdidasPantalla}</dd>
        </dl>
      )}
    </section>
  );
}
