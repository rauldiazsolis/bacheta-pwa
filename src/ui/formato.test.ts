import { describe, expect, it } from 'vitest';
import { distancia, duracion, fechaHora, kmh, tamanio } from './formato';

describe('formato para la interfaz', () => {
  it('formatea duraciones, distancias, velocidades y tamaños en español', () => {
    expect(duracion(0)).toBe('0:00');
    expect(duracion(125_400)).toBe('2:05');
    expect(distancia(42.4)).toBe('42 m');
    expect(distancia(1534)).toBe('1,53 km');
    expect(kmh(null)).toBe('—');
    expect(kmh(4.1667)).toBe('15,0 km/h');
    expect(tamanio(512)).toBe('512 B');
    expect(tamanio(2048)).toBe('2 KB');
    expect(tamanio(15.5 * 1024 * 1024)).toBe('15,5 MB');
  });

  it('muestra la fecha en hora de Argentina', () => {
    expect(fechaHora(Date.UTC(2026, 10, 30, 18, 5))).toBe('30/11/2026 15:05');
  });
});
