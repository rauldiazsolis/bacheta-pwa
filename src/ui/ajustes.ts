import type { Repositorio } from '../core/puertos/repositorio';
import { esIdPerfil, type IdPerfil } from '../core/perfiles/perfiles';
import { leerConfigControl, type ConfigControl } from '../core/control/asignacion';

export interface Ajustes {
  readonly perfil: IdPerfil;
  readonly control: ConfigControl;
}

export async function cargarAjustes(repo: Repositorio): Promise<Ajustes> {
  const [perfil, control] = await Promise.all([repo.leerAjuste('perfil'), repo.leerAjuste('control')]);
  return { perfil: esIdPerfil(perfil) ? perfil : 'bici', control: leerConfigControl(control) };
}

export async function guardarAjustes(repo: Repositorio, a: Ajustes): Promise<void> {
  await Promise.all([repo.guardarAjuste('perfil', a.perfil), repo.guardarAjuste('control', a.control)]);
}
