import { useEffect, useState } from 'preact/hooks';
import type { EstadoRelevamiento } from '../core/sesion/servicioRelevamiento';
import type { SesionEnCurso } from './servicios';

/** Estado de la sesión en curso, actualizado con cada cambio (y al menos 2 veces por segundo). */
export function usarSesion(sesion: SesionEnCurso): EstadoRelevamiento {
  const [estado, setEstado] = useState(sesion.estado());
  const [, setTic] = useState(0);
  useEffect(() => {
    const cancelar = sesion.suscribir(setEstado);
    const id = setInterval(() => setTic((n) => n + 1), 500);
    return () => {
      cancelar();
      clearInterval(id);
    };
  }, [sesion]);
  return estado;
}

/** Quita el foco de cualquier botón: un control que manda Enter no debe «apretarlo». */
export function soltarFoco(): void {
  const activo = document.activeElement;
  if (activo instanceof HTMLElement) activo.blur();
}
