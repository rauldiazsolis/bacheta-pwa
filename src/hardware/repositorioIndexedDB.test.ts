import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openDB } from 'idb';
import { probarContratoRepositorio } from '../../tests/contratos/repositorio';
import {
  RepositorioIndexedDB,
  VERSION_ESQUEMA,
  pedirAlmacenamientoPersistente,
} from './repositorioIndexedDB';

let n = 0;
const nombreNuevo = () => `bacheta-test-${++n}`;

probarContratoRepositorio('IndexedDB', () => RepositorioIndexedDB.abrir(nombreNuevo()));

describe('RepositorioIndexedDB', () => {
  it('crea todos los almacenes desde una base vacía', async () => {
    const nombre = nombreNuevo();
    (await RepositorioIndexedDB.abrir(nombre)).cerrar();
    const db = await openDB(nombre);
    expect(db.version).toBe(VERSION_ESQUEMA);
    expect([...db.objectStoreNames].sort()).toEqual([
      'ajustes',
      'detecciones',
      'fotos',
      'grabaciones',
      'partesGrabacion',
      'sesiones',
    ]);
    db.close();
  });

  it('conserva los datos al cerrar y volver a abrir (los datos persisten entre usos)', async () => {
    const nombre = nombreNuevo();
    const repo = await RepositorioIndexedDB.abrir(nombre);
    await repo.guardarAjuste('perfil', 'auto');
    repo.cerrar();
    const otra = await RepositorioIndexedDB.abrir(nombre);
    expect(await otra.leerAjuste('perfil')).toBe('auto');
    otra.cerrar();
  });

  it('pide almacenamiento persistente solo si no lo tiene', async () => {
    let pedidos = 0;
    const persist = async () => {
      pedidos++;
      return true;
    };
    expect(await pedirAlmacenamientoPersistente({ persisted: async () => true, persist })).toBe(true);
    expect(pedidos).toBe(0);
    expect(await pedirAlmacenamientoPersistente({ persisted: async () => false, persist })).toBe(true);
    expect(pedidos).toBe(1);
    expect(await pedirAlmacenamientoPersistente(undefined)).toBe(false);
  });
});
