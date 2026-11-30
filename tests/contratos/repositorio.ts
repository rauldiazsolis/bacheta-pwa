import { describe, expect, it } from 'vitest';
import type { Deteccion } from '../../src/core/dominio/deteccion';
import type { Sesion } from '../../src/core/dominio/sesion';
import type { Foto, MetaGrabacion, Repositorio } from '../../src/core/puertos/repositorio';

const sesion = (id: string, inicio: number): Sesion => ({
  id,
  perfil: 'bici',
  origen: 'real',
  fuenteDatos: null,
  inicioFechaHoraMs: inicio,
  finFechaHoraMs: null,
  distanciaM: 0,
  grabacionId: null,
});

const deteccion = (id: string, sesionId: string, t: number, fotoId: string | null = null): Deteccion => ({
  id,
  sesionId,
  tipo: 'bache',
  tipoOriginal: null,
  estado: 'pendiente',
  candidatos: [{ fuente: 'impacto', t, confianza: 0.6, severidad: 2.5 }],
  confianza: 0.6,
  t,
  fechaHoraMs: 1_700_000_000_000 + t,
  ubicacion: { latitud: -26.83, longitud: -65.2, precisionM: 4 },
  odometroM: t / 100,
  severidad: 2.5,
  fotoId,
});

const foto = (id: string, sesionId: string, deteccionId: string): Foto => ({
  id,
  sesionId,
  deteccionId,
  t: 0,
  tipoMime: 'image/jpeg',
  datos: new Uint8Array([0xff, 0xd8, 1, 2, 3]),
  ancho: 2,
  alto: 2,
});

const grabacion = (id: string, creada: number): MetaGrabacion => ({
  id,
  nombre: `bacheta-${id}`,
  creadaFechaHoraMs: creada,
  perfil: 'bici',
  sesionId: null,
  duracionMs: 120_000,
  eventos: 7000,
  bytesVideo: 3,
  tipoMimeVideo: 'video/webm',
  completa: true,
});

/**
 * Contrato que cumple cualquier implementación de Repositorio: se corre
 * igual contra IndexedDB (con fake-indexeddb) y contra la memoria.
 */
export function probarContratoRepositorio(nombre: string, crear: () => Promise<Repositorio>): void {
  describe(`contrato de Repositorio: ${nombre}`, () => {
    it('guarda, lee y lista sesiones (más recientes primero)', async () => {
      const repo = await crear();
      await repo.guardarSesion(sesion('a', 1));
      await repo.guardarSesion(sesion('b', 2));
      await repo.guardarSesion({ ...sesion('a', 1), distanciaM: 42 });
      expect((await repo.obtenerSesion('a'))?.distanciaM).toBe(42);
      expect(await repo.obtenerSesion('x')).toBeNull();
      expect((await repo.listarSesiones()).map((s) => s.id)).toEqual(['b', 'a']);
    });

    it('lista detecciones por sesión en orden y devuelve copias', async () => {
      const repo = await crear();
      await repo.guardarDeteccion(deteccion('s1-2', 's1', 500));
      await repo.guardarDeteccion(deteccion('s1-1', 's1', 100));
      await repo.guardarDeteccion(deteccion('s2-1', 's2', 50));
      const lista = await repo.listarDetecciones('s1');
      expect(lista.map((d) => d.id)).toEqual(['s1-1', 's1-2']);
      expect(lista[0]).toEqual(deteccion('s1-1', 's1', 100));
      await repo.guardarDeteccion({ ...deteccion('s1-1', 's1', 100), estado: 'confirmada' });
      expect((await repo.obtenerDeteccion('s1-1'))?.estado).toBe('confirmada');
    });

    it('guarda fotos binarias y borrar una detección borra su foto', async () => {
      const repo = await crear();
      await repo.guardarFoto(foto('f1', 's1', 's1-1'));
      await repo.guardarDeteccion(deteccion('s1-1', 's1', 0, 'f1'));
      const leida = await repo.obtenerFoto('f1');
      expect(leida?.datos).toEqual(new Uint8Array([0xff, 0xd8, 1, 2, 3]));
      await repo.borrarDeteccion('s1-1');
      expect(await repo.obtenerDeteccion('s1-1')).toBeNull();
      expect(await repo.obtenerFoto('f1')).toBeNull();
    });

    it('borrar una sesión borra sus detecciones y fotos, y no las de otras', async () => {
      const repo = await crear();
      await repo.guardarSesion(sesion('s1', 1));
      await repo.guardarSesion(sesion('s2', 2));
      await repo.guardarDeteccion(deteccion('s1-1', 's1', 0, 'f1'));
      await repo.guardarFoto(foto('f1', 's1', 's1-1'));
      await repo.guardarFoto(foto('f2', 's1', 's1-9'));
      await repo.guardarDeteccion(deteccion('s2-1', 's2', 0, 'f3'));
      await repo.guardarFoto(foto('f3', 's2', 's2-1'));
      await repo.borrarSesion('s1');
      expect(await repo.obtenerSesion('s1')).toBeNull();
      expect(await repo.listarDetecciones('s1')).toEqual([]);
      expect(await repo.obtenerFoto('f1')).toBeNull();
      expect(await repo.obtenerFoto('f2')).toBeNull();
      expect(await repo.obtenerFoto('f3')).not.toBeNull();
      expect(await repo.listarDetecciones('s2')).toHaveLength(1);
    });

    it('guarda grabaciones por partes, en orden, y las borra con sus partes', async () => {
      const repo = await crear();
      await repo.guardarGrabacion(grabacion('g1', 10));
      await repo.guardarGrabacion(grabacion('g2', 20));
      await repo.agregarParteGrabacion({
        grabacionId: 'g1',
        indice: 2,
        tipo: 'video',
        datos: new Uint8Array([3]),
      });
      await repo.agregarParteGrabacion({
        grabacionId: 'g1',
        indice: 1,
        tipo: 'eventos',
        datos: new Uint8Array([1, 2]),
      });
      await repo.agregarParteGrabacion({
        grabacionId: 'g2',
        indice: 1,
        tipo: 'video',
        datos: new Uint8Array([9]),
      });
      expect((await repo.listarGrabaciones()).map((g) => g.id)).toEqual(['g2', 'g1']);
      const partes = await repo.leerPartesGrabacion('g1');
      expect(partes.map((p) => [p.indice, p.tipo, [...p.datos]])).toEqual([
        [1, 'eventos', [1, 2]],
        [2, 'video', [3]],
      ]);
      await repo.borrarGrabacion('g1');
      expect(await repo.obtenerGrabacion('g1')).toBeNull();
      expect(await repo.leerPartesGrabacion('g1')).toEqual([]);
      expect(await repo.leerPartesGrabacion('g2')).toHaveLength(1);
    });

    it('guarda ajustes', async () => {
      const repo = await crear();
      expect(await repo.leerAjuste('perfil')).toBeNull();
      await repo.guardarAjuste('perfil', 'caminando');
      await repo.guardarAjuste('control', { modoUnBoton: true });
      expect(await repo.leerAjuste('perfil')).toBe('caminando');
      expect(await repo.leerAjuste('control')).toEqual({ modoUnBoton: true });
    });
  });
}
