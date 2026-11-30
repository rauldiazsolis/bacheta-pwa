import type { Candidato, Deteccion, Fuente } from '../dominio/deteccion';
import type { TipoProblema } from '../tipos/tipoProblema';
import { distanciaM, type PuntoGeografico } from './proyeccionLocal';

/** Confianza de varias fuentes independientes: 1 − Π(1 − cᵢ). */
export function confianzaCombinada(confianzas: readonly number[]): number {
  return 1 - confianzas.reduce((p, c) => p * (1 - Math.min(1, Math.max(0, c))), 1);
}

const esBoton = (c: Pick<Candidato, 'fuente'>) => c.fuente === 'boton';

/**
 * Busca la detección de la misma pasada con la que se agrupa un candidato:
 * mismo tipo y distancia sobre el recorrido < `distanciaM`, la más cercana.
 * Dos marcas manuales no se agrupan entre sí (el usuario marcó dos veces a
 * propósito), pero una manual sí confirma una automática y viceversa.
 */
export function buscarGrupoEnPasada(
  detecciones: readonly Deteccion[],
  candidato: { readonly tipo: TipoProblema; readonly fuente: Fuente; readonly odometroM: number },
  distanciaMaximaM: number,
): Deteccion | null {
  let mejor: Deteccion | null = null;
  let mejorDistancia = Infinity;
  for (const d of detecciones) {
    if (d.tipo !== candidato.tipo || d.estado === 'descartada') continue;
    if (esBoton(candidato) && d.candidatos.some(esBoton)) continue;
    const dist = Math.abs(d.odometroM - candidato.odometroM);
    if (dist < distanciaMaximaM && dist < mejorDistancia) {
      mejor = d;
      mejorDistancia = dist;
    }
  }
  return mejor;
}

/** Recalcula los campos derivados de los candidatos. */
function derivar(d: Deteccion, candidatos: readonly Candidato[]): Deteccion {
  const severidades = candidatos.map((c) => c.severidad).filter((s): s is number => s !== null);
  const manual = candidatos.some(esBoton);
  return {
    ...d,
    candidatos,
    confianza: confianzaCombinada(candidatos.map((c) => c.confianza)),
    severidad: severidades.length ? Math.max(...severidades) : null,
    // Una marca manual confirma; si se deshace, la detección vuelve a quedar pendiente.
    estado: d.estado === 'descartada' ? d.estado : manual ? 'confirmada' : 'pendiente',
  };
}

export function agregarCandidato(d: Deteccion, c: Candidato): Deteccion {
  return derivar(d, [...d.candidatos, c]);
}

/** Quita el último candidato manual; devuelve null si la detección queda vacía. */
export function quitarUltimaMarca(d: Deteccion): Deteccion | null {
  const i = d.candidatos.map(esBoton).lastIndexOf(true);
  if (i < 0) return d;
  const restantes = d.candidatos.filter((_, j) => j !== i);
  return restantes.length ? derivar(d, restantes) : null;
}

export function nuevaDeteccion(
  base: Omit<Deteccion, 'candidatos' | 'confianza' | 'severidad' | 'estado' | 'tipoOriginal' | 'fotoId'>,
  c: Candidato,
): Deteccion {
  return derivar(
    {
      ...base,
      candidatos: [],
      confianza: 0,
      severidad: null,
      estado: 'pendiente',
      tipoOriginal: null,
      fotoId: null,
    },
    [c],
  );
}

export interface PuntoAgrupado {
  readonly tipo: TipoProblema;
  readonly latitud: number;
  readonly longitud: number;
  readonly deteccionIds: readonly string[];
  /** Sesiones distintas en que se vio. */
  readonly sesiones: number;
  readonly vecesVisto: number;
  readonly fuentes: readonly Fuente[];
  readonly confianza: number;
}

/**
 * Agrupa detecciones de distintas pasadas o sesiones: mismo tipo y
 * distancia GPS al centro del grupo < `distanciaMaximaM`. Las descartadas y
 * las que no tienen ubicación quedan afuera.
 */
export function agruparEntrePasadas(
  detecciones: readonly Deteccion[],
  distanciaMaximaM: number,
): PuntoAgrupado[] {
  interface Grupo {
    tipo: TipoProblema;
    centro: PuntoGeografico;
    miembros: Deteccion[];
  }
  const grupos: Grupo[] = [];
  const ordenadas = [...detecciones].sort(
    (a, b) => a.fechaHoraMs - b.fechaHoraMs || a.id.localeCompare(b.id),
  );
  for (const d of ordenadas) {
    if (d.estado === 'descartada' || !d.ubicacion) continue;
    let mejor: Grupo | null = null;
    let mejorDistancia = Infinity;
    for (const g of grupos) {
      if (g.tipo !== d.tipo) continue;
      const dist = distanciaM(g.centro, d.ubicacion);
      if (dist < distanciaMaximaM && dist < mejorDistancia) {
        mejor = g;
        mejorDistancia = dist;
      }
    }
    if (!mejor) {
      grupos.push({ tipo: d.tipo, centro: d.ubicacion, miembros: [d] });
      continue;
    }
    mejor.miembros.push(d);
    const n = mejor.miembros.length;
    mejor.centro = {
      latitud: mejor.miembros.reduce((s, m) => s + (m.ubicacion?.latitud ?? 0), 0) / n,
      longitud: mejor.miembros.reduce((s, m) => s + (m.ubicacion?.longitud ?? 0), 0) / n,
    };
  }
  return grupos.map((g) => ({
    tipo: g.tipo,
    latitud: g.centro.latitud,
    longitud: g.centro.longitud,
    deteccionIds: g.miembros.map((m) => m.id),
    sesiones: new Set(g.miembros.map((m) => m.sesionId)).size,
    vecesVisto: g.miembros.length,
    fuentes: [...new Set(g.miembros.flatMap((m) => m.candidatos.map((c) => c.fuente)))],
    confianza: confianzaCombinada(g.miembros.map((m) => m.confianza)),
  }));
}
