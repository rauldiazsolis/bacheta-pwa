import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Deteccion } from '../core/dominio/deteccion';
import type { Sesion } from '../core/dominio/sesion';
import type { Foto, MetaGrabacion, ParteGrabacion, Repositorio } from '../core/puertos/repositorio';

interface EsquemaBacheta extends DBSchema {
  sesiones: { key: string; value: Sesion };
  detecciones: { key: string; value: Deteccion; indexes: { porSesion: string } };
  fotos: { key: string; value: Foto; indexes: { porSesion: string } };
  grabaciones: { key: string; value: MetaGrabacion };
  partesGrabacion: { key: [string, number]; value: ParteGrabacion; indexes: { porGrabacion: string } };
  ajustes: { key: string; value: unknown };
}

/** Versión actual del esquema. Cada cambio agrega un paso en `migrar`. */
export const VERSION_ESQUEMA = 1;

type Base = IDBPDatabase<EsquemaBacheta>;

/** Migraciones en orden: cada paso lleva la base de la versión n − 1 a la n. */
function migrar(db: Base, desde: number): void {
  if (desde < 1) {
    db.createObjectStore('sesiones', { keyPath: 'id' });
    db.createObjectStore('detecciones', { keyPath: 'id' }).createIndex('porSesion', 'sesionId');
    db.createObjectStore('fotos', { keyPath: 'id' }).createIndex('porSesion', 'sesionId');
    db.createObjectStore('grabaciones', { keyPath: 'id' });
    db.createObjectStore('partesGrabacion', { keyPath: ['grabacionId', 'indice'] }).createIndex(
      'porGrabacion',
      'grabacionId',
    );
    db.createObjectStore('ajustes');
  }
}

/** Repositorio sobre IndexedDB: todo queda en el teléfono. */
export class RepositorioIndexedDB implements Repositorio {
  private constructor(private readonly db: Base) {}

  static async abrir(nombre = 'bacheta'): Promise<RepositorioIndexedDB> {
    const db = await openDB<EsquemaBacheta>(nombre, VERSION_ESQUEMA, {
      upgrade: (base, desde) => migrar(base, desde),
    });
    return new RepositorioIndexedDB(db);
  }

  cerrar(): void {
    this.db.close();
  }

  async guardarSesion(s: Sesion) {
    await this.db.put('sesiones', s);
  }
  async obtenerSesion(id: string) {
    return (await this.db.get('sesiones', id)) ?? null;
  }
  async listarSesiones() {
    return (await this.db.getAll('sesiones')).sort((a, b) => b.inicioFechaHoraMs - a.inicioFechaHoraMs);
  }
  async borrarSesion(id: string) {
    const tx = this.db.transaction(['sesiones', 'detecciones', 'fotos'], 'readwrite');
    const borrarPorSesion = async (almacen: 'detecciones' | 'fotos') => {
      for (const clave of await tx.objectStore(almacen).index('porSesion').getAllKeys(id)) {
        await tx.objectStore(almacen).delete(clave);
      }
    };
    await Promise.all([
      borrarPorSesion('detecciones'),
      borrarPorSesion('fotos'),
      tx.objectStore('sesiones').delete(id),
    ]);
    await tx.done;
  }

  async guardarDeteccion(d: Deteccion) {
    await this.db.put('detecciones', d);
  }
  async obtenerDeteccion(id: string) {
    return (await this.db.get('detecciones', id)) ?? null;
  }
  async listarDetecciones(sesionId: string) {
    const lista = await this.db.getAllFromIndex('detecciones', 'porSesion', sesionId);
    return lista.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  }
  async borrarDeteccion(id: string) {
    const tx = this.db.transaction(['detecciones', 'fotos'], 'readwrite');
    const d = await tx.objectStore('detecciones').get(id);
    if (d?.fotoId) await tx.objectStore('fotos').delete(d.fotoId);
    await tx.objectStore('detecciones').delete(id);
    await tx.done;
  }

  async guardarFoto(f: Foto) {
    await this.db.put('fotos', f);
  }
  async obtenerFoto(id: string) {
    return (await this.db.get('fotos', id)) ?? null;
  }
  async borrarFoto(id: string) {
    await this.db.delete('fotos', id);
  }

  async guardarGrabacion(g: MetaGrabacion) {
    await this.db.put('grabaciones', g);
  }
  async obtenerGrabacion(id: string) {
    return (await this.db.get('grabaciones', id)) ?? null;
  }
  async listarGrabaciones() {
    return (await this.db.getAll('grabaciones')).sort((a, b) => b.creadaFechaHoraMs - a.creadaFechaHoraMs);
  }
  async borrarGrabacion(id: string) {
    const tx = this.db.transaction(['grabaciones', 'partesGrabacion'], 'readwrite');
    for (const clave of await tx.objectStore('partesGrabacion').index('porGrabacion').getAllKeys(id)) {
      await tx.objectStore('partesGrabacion').delete(clave);
    }
    await tx.objectStore('grabaciones').delete(id);
    await tx.done;
  }
  async agregarParteGrabacion(p: ParteGrabacion) {
    await this.db.put('partesGrabacion', p);
  }
  async leerPartesGrabacion(grabacionId: string) {
    const partes = await this.db.getAllFromIndex('partesGrabacion', 'porGrabacion', grabacionId);
    return partes.sort((a, b) => a.indice - b.indice);
  }

  async leerAjuste(clave: string) {
    return (await this.db.get('ajustes', clave)) ?? null;
  }
  async guardarAjuste(clave: string, valor: unknown) {
    await this.db.put('ajustes', valor, clave);
  }
}

/** Pide que el navegador no borre los datos si falta espacio. */
export async function pedirAlmacenamientoPersistente(
  almacenamiento: Pick<StorageManager, 'persist' | 'persisted'> | undefined = navigator.storage,
): Promise<boolean> {
  try {
    if (!almacenamiento) return false;
    return (await almacenamiento.persisted()) || (await almacenamiento.persist());
  } catch {
    return false;
  }
}
