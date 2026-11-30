import { describe, expect, it } from 'vitest';
import { fuentesDe } from '../core/dominio/deteccion';
import { empaquetar, desempaquetar } from '../core/grabacion/formato';
import {
  ESCENARIOS,
  IDS_ESCENARIO,
  esIdEscenario,
  grabacionDeEscenario,
  type IdEscenario,
} from './escenarios';
import { RepositorioMemoria } from './repositorioMemoria';
import { SonidoRegistro } from './sonidoRegistro';
import { RelojManual } from './relojManual';
import { prepararReproduccion } from './reproduccion';
import { FuenteCuadrosSintetica } from './fuenteCuadrosSintetica';
import { CapturadorConBufer } from '../core/fotos/capturadorConBufer';

async function correrEscenario(id: IdEscenario, conFotos = false) {
  const repositorio = new RepositorioMemoria();
  const relojReal = new RelojManual();
  const r = await prepararReproduccion({
    grabacion: grabacionDeEscenario(id, 'test'),
    repositorio,
    sonido: new SonidoRegistro(),
    relojReal,
    temporizadorReal: relojReal,
    versionApp: 'test',
    ...(conFotos
      ? { fotos: (reloj) => new CapturadorConBufer(new FuenteCuadrosSintetica(reloj, 8, 6), reloj, reloj) }
      : {}),
  });
  const sesion = await r.correr(0);
  if (!sesion) throw new Error('No hubo sesión');
  const detecciones = await repositorio.listarDetecciones(sesion.id);
  return { sesion, detecciones, repositorio };
}

const resumen = (ds: Awaited<ReturnType<typeof correrEscenario>>['detecciones']) =>
  ds.map((d) => [d.tipo, fuentesDe(d).join('+'), d.estado]);

describe('escenarios del simulador', () => {
  it('asfalto con baches: 3 baches (uno confirmado por el botón) y un esquive', async () => {
    const { detecciones, sesion } = await correrEscenario('asfalto-baches');
    expect(resumen(detecciones)).toEqual([
      ['bache', 'impacto', 'pendiente'],
      ['bache', 'impacto+boton', 'confirmada'],
      ['esquive', 'esquive', 'pendiente'],
      ['bache', 'impacto', 'pendiente'],
    ]);
    expect(sesion.origen).toBe('simulacion');
    expect(sesion.fuenteDatos).toBe('asfalto-baches');
    expect(sesion.finFechaHoraMs).not.toBeNull();
    expect(sesion.distanciaM).toBeGreaterThan(200);
  });

  it('adoquín sin baches: ninguna detección', async () => {
    expect((await correrEscenario('adoquin')).detecciones).toEqual([]);
  });

  it('charco: esquive y marca de agua', async () => {
    expect(resumen((await correrEscenario('charco')).detecciones)).toEqual([
      ['esquive', 'esquive', 'pendiente'],
      ['agua', 'boton', 'confirmada'],
    ]);
  });

  it('caminando: solo las marcas manuales (sin impactos por los pasos)', async () => {
    expect(resumen((await correrEscenario('caminando')).detecciones)).toEqual([
      ['vereda-rota', 'boton', 'confirmada'],
      ['vereda-rota', 'boton', 'confirmada'],
      ['agua', 'boton', 'confirmada'],
    ]);
  });

  it('cada detección guarda su foto de evidencia', async () => {
    const { detecciones, repositorio } = await correrEscenario('asfalto-baches', true);
    expect(detecciones.every((d) => d.fotoId !== null)).toBe(true);
    const foto = await repositorio.obtenerFoto(detecciones[0]?.fotoId ?? '');
    expect(foto?.tipoMime).toBe('image/bmp');
    // La foto del primer impacto es de ~0,6 s antes del golpe (2,5 m a 4,17 m/s), con cuadros cada 0,5 s.
    const d = detecciones[0];
    expect((d?.t ?? 0) - (foto?.t ?? 0)).toBeGreaterThan(250);
    expect((d?.t ?? 0) - (foto?.t ?? 0)).toBeLessThan(1000);
  });

  it('los escenarios son deterministas y pasan por el formato de archivo sin cambios', () => {
    for (const id of IDS_ESCENARIO) {
      const g = grabacionDeEscenario(id, 'test');
      expect(desempaquetar(empaquetar(g))).toEqual(g);
      expect(ESCENARIOS[id].perfil).toBe(g.manifiesto.perfil);
    }
    expect(esIdEscenario('charco')).toBe(true);
    expect(esIdEscenario('otro')).toBe(false);
  });
});
