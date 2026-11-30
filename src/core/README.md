# src/core — lógica pura

Tipos de dominio, puertos (interfaces) y algoritmos. **Sin APIs del navegador** (ni `window`, `navigator`, `document`, `fetch`, `performance`, `Date.now()`…): todo lo externo entra por un puerto. ESLint lo hace cumplir.

| Carpeta       | Contenido                                                                             |
| ------------- | ------------------------------------------------------------------------------------- |
| `puertos/`    | Interfaces de todo lo externo (reloj, sensores, teclas, cámara, fotos, repositorio…). |
| `dominio/`    | Detección, candidato y sesión.                                                        |
| `perfiles/`   | Bici, Caminando y Auto con todos sus umbrales.                                        |
| `sesion/`     | Arranque/pausa, `MotorSesion` (función pura de los eventos) y `ServicioRelevamiento`. |
| `movimiento/` | Gravedad, impactos y esquive.                                                         |
| `control/`    | Máquina de estados de los botones, asignación de teclas y «Detectar tecla».           |
| `geo/`        | Proyección local, estimación de posición, odómetro y agrupamiento.                    |
| `fotos/`      | Búfer de cuadros para la foto de evidencia.                                           |
| `grabacion/`  | Formato de grabación, grabador, reproductor y conductor.                              |
| `sonido/`     | Catálogo de tonos.                                                                    |
| `vision/`     | Preprocesamiento para el modelo de profundidad (Fase 2).                              |

Los tests de esta carpeta pueden usar los dobles de `src/simulacion/` (reloj manual, recorridos sintéticos).
