# Plan de la Fase 1

Aprobado por el dueño del proyecto el 30/11/2026. Complementa la sección «Fase 1» de [`plan.md`](plan.md).

## Criterios

- **El motor de sesión es una función pura de la secuencia de eventos** (GPS, movimiento y teclas con su marca de tiempo). Las fotos y el video no influyen en las detecciones: reproducir una grabación da exactamente las mismas detecciones.
- **El simulador genera grabaciones sintéticas con el mismo formato que las reales**: hay un único camino de reproducción.
- Se reutilizan los puertos y adaptadores de la Fase 0.5. Puertos nuevos: `Temporizador`, `Sonido`, `Repositorio`, `CapturadorFotos`, `GrabadoraVideo`, `Exportador`.
- Dependencias nuevas: `idb`, `fflate` y, para tests, `fake-indexeddb`.

## Bloques

| Bloque | Contenido                                                                                       |
| ------ | ----------------------------------------------------------------------------------------------- |
| B1     | Dominio, perfiles, reloj manual y temporizador, arranque/pausa con histéresis.                  |
| B2     | IMU: gravedad, impactos (línea base, severidad, ventana refractaria) y esquive.                 |
| B3     | Control (1 clic, 2 clics, mantener, asignación por perfil, detectar tecla, pantalla) y sonidos. |
| B4     | Georreferencia (coordenadas locales, estimación entre lecturas, odómetro) y agrupamiento.       |
| B5     | Motor de sesión que integra B1–B4.                                                              |
| B6     | Persistencia (IndexedDB) y foto de evidencia con búfer de cuadros.                              |
| B7     | Formato de grabación, grabador, reproductor y escenarios del simulador.                         |
| B8     | Interfaz, composición, pantalla encendida y negra, pruebas de punta a punta y documentación.    |

## Decisiones tomadas al aprobar

1. **Foto de un impacto:** el golpe se siente cuando la rueda ya pasó; se usa el cuadro del búfer de `t − 2,5 m / v`. Para los botones, el de `t − 0,5 s`.
2. **Aceleración vertical:** `a_v = aceleración_sin_gravedad · ĝ` (ĝ por paso bajo de la aceleración con gravedad). Si el teléfono no entrega la aceleración sin gravedad, se usa `a_total · ĝ − |g|` con `|g|` calibrada en reposo.
3. **Línea base:** la ventana RMS de 2 s termina 0,25 s antes del instante evaluado, para que el propio golpe no suba el umbral.
4. **Caminando:** arranca con desplazamiento neto ≥ max(8 m, precisión actual); pausa también si en 8 s el desplazamiento neto es < 3 m (la deriva del GPS quieto llega a 2 km/h).
5. **Esquive:** se implementa, pero con el soporte en el manillar el giroscopio mide el giro del manubrio; se valida con las grabaciones reales.
6. **Mantener = deshacer:** se dispara a los 800 ms con el botón apretado (tono propio); el «soltar» posterior se ignora.
7. **Marcas en pausa:** los botones marcan también en `pausada` y en `esperando`; el IMU detecta solo en `relevando`.
8. **Botones por defecto:** Bici y Auto: bache / agua. Caminando: vereda rota / agua. Modo «control de 1 botón» opcional (1 clic = botón 1, 2 clics = tipo del botón 2); por defecto, 2 botones sin la espera de 400 ms.
9. **Teclas por defecto:** botón 1 = `Enter`, `PageDown`, `ArrowRight`, `ArrowDown`; botón 2 = `PageUp`, `ArrowLeft`, `ArrowUp`.
10. **Agrupamiento de marcas manuales:** dos marcas manuales no se agrupan entre sí; se agrupan con las automáticas (las confirman).
11. **Grabar tramo:** corre una sesión normal en paralelo; corta sola a los 2:00. La cámara abre en 854×480 mientras se graba.
12. **Pantalla negra:** las mitades izquierda y derecha son los botones 1 y 2; se sale manteniendo apretada la franja superior.
13. **Exportar:** «Compartir» (Web Share API con archivos) como acción principal y «Descargar» como alternativa.
14. **`spike/`** queda publicado tal cual.
