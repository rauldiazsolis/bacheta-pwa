import type { TeclaDetectada } from './analizadorTeclas';
import { TECLAS_NO_SOPORTADAS, type TeclaAsignada } from './asignacion';

export interface ResultadoDeteccion {
  readonly tecla: TeclaAsignada;
  /** Motivo por el que la tecla no va a funcionar, si se sabe. */
  readonly aviso: string | null;
}

/**
 * Convierte lo que mandó un botón durante «Detectar tecla» en una tecla
 * asignable. Si el control nunca mandó «soltar», cada pulsación se toma como
 * un clic (sin «mantener» ni doble clic).
 */
export function teclaDeDeteccion(detectada: TeclaDetectada): ResultadoDeteccion {
  const emiteSoltar = !(detectada.sinSoltar > 0 && detectada.duracionMedianaMs === null);
  const aviso = TECLAS_NO_SOPORTADAS.includes(detectada.key)
    ? 'Android consume las teclas de volumen antes que Chrome: esta tecla no va a llegar durante el relevamiento.'
    : emiteSoltar
      ? null
      : 'El control no avisa cuando se suelta el botón: «mantener para deshacer» no va a funcionar.';
  return { tecla: { key: detectada.key, code: detectada.code, emiteSoltar }, aviso };
}

/** La tecla con más pulsaciones reales (la que el usuario apretó a propósito). */
export function teclaPrincipal(detectadas: readonly TeclaDetectada[]): TeclaDetectada | null {
  let mejor: TeclaDetectada | null = null;
  for (const d of detectadas)
    if (d.pulsaciones > 0 && (!mejor || d.pulsaciones > mejor.pulsaciones)) mejor = d;
  return mejor;
}
