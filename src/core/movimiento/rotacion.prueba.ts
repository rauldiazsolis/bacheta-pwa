import type { Vector3 } from '../puertos/comunes';

type Matriz = readonly [Vector3, Vector3, Vector3];

const filaPor = (m: Matriz, v: Vector3): Vector3 => ({
  x: m[0].x * v.x + m[0].y * v.y + m[0].z * v.z,
  y: m[1].x * v.x + m[1].y * v.y + m[1].z * v.z,
  z: m[2].x * v.x + m[2].y * v.y + m[2].z * v.z,
});

/** Traspuesta de una rotación (su inversa). */
const traspuesta = (m: Matriz): Matriz => [
  { x: m[0].x, y: m[1].x, z: m[2].x },
  { x: m[0].y, y: m[1].y, z: m[2].y },
  { x: m[0].z, y: m[1].z, z: m[2].z },
];

/**
 * Ayuda de tests: devuelve una función que expresa un vector del mundo en
 * los ejes de un teléfono girado (guiñada, cabeceo y rolido en grados).
 */
export function rotador(guinada: number, cabeceo: number, rolido: number): (v: Vector3) => Vector3 {
  const r = Math.PI / 180;
  const [ca, sa, cb, sb, cc, sc] = [
    Math.cos(guinada * r),
    Math.sin(guinada * r),
    Math.cos(cabeceo * r),
    Math.sin(cabeceo * r),
    Math.cos(rolido * r),
    Math.sin(rolido * r),
  ];
  const rz: Matriz = [
    { x: ca, y: -sa, z: 0 },
    { x: sa, y: ca, z: 0 },
    { x: 0, y: 0, z: 1 },
  ];
  const rx: Matriz = [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: cb, z: -sb },
    { x: 0, y: sb, z: cb },
  ];
  const ry: Matriz = [
    { x: cc, y: 0, z: sc },
    { x: 0, y: 1, z: 0 },
    { x: -sc, y: 0, z: cc },
  ];
  // Mundo → teléfono: (Rz·Rx·Ry)ᵀ v = Ryᵀ (Rxᵀ (Rzᵀ v)).
  return (v) => filaPor(traspuesta(ry), filaPor(traspuesta(rx), filaPor(traspuesta(rz), v)));
}
