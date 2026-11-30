import type { Vector3 } from '../puertos/comunes';

export const punto = (a: Vector3, b: Vector3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const modulo = (a: Vector3): number => Math.hypot(a.x, a.y, a.z);
export const escalar = (a: Vector3, k: number): Vector3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const sumar = (a: Vector3, b: Vector3): Vector3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const restar = (a: Vector3, b: Vector3): Vector3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

export function normalizar(a: Vector3): Vector3 | null {
  const m = modulo(a);
  return m > 1e-9 ? escalar(a, 1 / m) : null;
}
