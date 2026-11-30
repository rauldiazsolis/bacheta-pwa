import type { Deteccion } from '../core/dominio/deteccion';
import type { Sesion } from '../core/dominio/sesion';
import type { Foto, MetaGrabacion, ParteGrabacion, Repositorio } from '../core/puertos/repositorio';

/** Repositorio en memoria (tests y simulación instantánea). Guarda copias, como IndexedDB. */
export class RepositorioMemoria implements Repositorio {
  private readonly sesiones = new Map<string, Sesion>();
  private readonly detecciones = new Map<string, Deteccion>();
  private readonly fotos = new Map<string, Foto>();
  private readonly grabaciones = new Map<string, MetaGrabacion>();
  private readonly partes = new Map<string, ParteGrabacion>();
  private readonly ajustes = new Map<string, unknown>();

  async guardarSesion(s: Sesion) {
    this.sesiones.set(s.id, structuredClone(s));
  }
  async obtenerSesion(id: string) {
    return copia(this.sesiones.get(id));
  }
  async listarSesiones() {
    return [...this.sesiones.values()]
      .map((s) => structuredClone(s))
      .sort((a, b) => b.inicioFechaHoraMs - a.inicioFechaHoraMs);
  }
  async borrarSesion(id: string) {
    for (const d of await this.listarDetecciones(id)) await this.borrarDeteccion(d.id);
    for (const f of [...this.fotos.values()]) if (f.sesionId === id) this.fotos.delete(f.id);
    this.sesiones.delete(id);
  }

  async guardarDeteccion(d: Deteccion) {
    this.detecciones.set(d.id, structuredClone(d));
  }
  async obtenerDeteccion(id: string) {
    return copia(this.detecciones.get(id));
  }
  async listarDetecciones(sesionId: string) {
    return [...this.detecciones.values()]
      .filter((d) => d.sesionId === sesionId)
      .map((d) => structuredClone(d))
      .sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  }
  async borrarDeteccion(id: string) {
    const d = this.detecciones.get(id);
    if (d?.fotoId) this.fotos.delete(d.fotoId);
    this.detecciones.delete(id);
  }

  async guardarFoto(f: Foto) {
    this.fotos.set(f.id, structuredClone(f));
  }
  async obtenerFoto(id: string) {
    return copia(this.fotos.get(id));
  }
  async borrarFoto(id: string) {
    this.fotos.delete(id);
  }

  async guardarGrabacion(g: MetaGrabacion) {
    this.grabaciones.set(g.id, structuredClone(g));
  }
  async obtenerGrabacion(id: string) {
    return copia(this.grabaciones.get(id));
  }
  async listarGrabaciones() {
    return [...this.grabaciones.values()]
      .map((g) => structuredClone(g))
      .sort((a, b) => b.creadaFechaHoraMs - a.creadaFechaHoraMs);
  }
  async borrarGrabacion(id: string) {
    for (const [clave, p] of this.partes) if (p.grabacionId === id) this.partes.delete(clave);
    this.grabaciones.delete(id);
  }
  async agregarParteGrabacion(p: ParteGrabacion) {
    this.partes.set(`${p.grabacionId}\u0000${p.indice}`, structuredClone(p));
  }
  async leerPartesGrabacion(grabacionId: string) {
    return [...this.partes.values()]
      .filter((p) => p.grabacionId === grabacionId)
      .map((p) => structuredClone(p))
      .sort((a, b) => a.indice - b.indice);
  }

  async leerAjuste(clave: string) {
    return copia(this.ajustes.get(clave));
  }
  async guardarAjuste(clave: string, valor: unknown) {
    this.ajustes.set(clave, structuredClone(valor));
  }
}

function copia<T>(v: T | undefined): T | null {
  return v === undefined ? null : structuredClone(v);
}
