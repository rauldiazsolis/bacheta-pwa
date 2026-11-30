# Arquitectura

Bacheta es 100 % client-side: no hay servidor propio. Todo el procesamiento (incluida la IA) y el almacenamiento ocurren en el navegador del teléfono.

## Capas

```
          ┌──────────────────── src/app/composicion.ts ────────────────────┐
          │  arma la app en modo:  real | reproduccion | simulacion         │
          └───────┬───────────────────────┬────────────────────────┬───────┘
                  │                       │                        │
   src/hardware/ (APIs reales)   src/simulacion/ (sintético   src/ui/ (Preact)
   GPS, sensores, cámara,         + reproducción de            pantallas, sin
   teclado, sonido, pantalla      grabaciones)                 lógica de negocio
   encendida, IndexedDB,                 │                        ▲
   grabadora                             │                        │ estado
                  └──────────┬───────────┘                        │
                             ▼  (implementan los puertos)         │
                  src/core/  ← lógica pura, sin APIs del navegador
                  sesión → [movimiento | visión | botones] → fusión
                         → georreferencia → agrupamiento → repositorio
                             ▲
                  src/workers/vision.worker.ts (modelo + líneas + agua)
```

| Carpeta           | Responsabilidad                                                                    | Puede importar de                            |
| ----------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `src/core/`       | Lógica pura de dominio: tipos, puertos (interfaces), algoritmos.                   | Solo `src/core/`                             |
| `src/hardware/`   | Adaptadores que implementan los puertos con APIs del navegador.                    | `src/core/`                                  |
| `src/simulacion/` | Implementaciones sintéticas y reproducción de grabaciones.                         | `src/core/`                                  |
| `src/workers/`    | Código que corre en Web Workers (visión).                                          | `src/core/`, `src/hardware/`                 |
| `src/ui/`         | Componentes Preact. Reciben estado y acciones (`ServiciosApp`); no tocan hardware. | `src/core/`, `src/simulacion/` solo en tests |
| `src/app/`        | Raíz de composición y punto de entrada.                                            | Todo                                         |

Las reglas se verifican automáticamente: ESLint (`eslint.config.js`) prohíbe en `src/core/` los globales del navegador (`window`, `navigator`, `document`, `fetch`, `indexedDB`, `localStorage`, `performance`), leer el reloj con `Date.now()` o `new Date()` y las importaciones de otras capas; prohíbe en `src/ui/` importar de `src/hardware/`. `tests/arquitectura/capas.test.ts` comprueba que esas reglas sigan activas.

## Puertos

Cada dependencia externa se modela como una interfaz en `src/core/puertos/`:

| Puerto                  | Real (`src/hardware/`)                                    | Simulado / reproducción (`src/simulacion/`)             |
| ----------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `Reloj`, `Temporizador` | `performance.now()` + `Date.now()`, `setTimeout`          | `RelojManual` (avanza con el test o con la grabación)   |
| `FuenteGPS`             | `navigator.geolocation.watchPosition`                     | `CanalesReproduccion` (grabación o recorrido sintético) |
| `FuenteMovimiento`      | `DeviceMotionEvent`                                       | `CanalesReproduccion`                                   |
| `FuenteTeclas`          | `keydown` / `keyup`; botones en pantalla (`core/control`) | `CanalesReproduccion` + teclas en vivo                  |
| `FuenteCamara`          | `getUserMedia` (720p; 480p al grabar)                     | imagen de calle sintética                               |
| `CapturadorFotos`       | búfer de JPEG de la cámara; cuadro del video grabado      | búfer de BMP sintéticos                                 |
| `GrabadoraVideo`        | `MediaRecorder`                                           | —                                                       |
| `EstimadorProfundidad`  | Transformers.js en Web Worker                             | mapas de profundidad sintéticos                         |
| `DetectorVisual`        | Fase 2: 3 líneas + agua sobre el estimador                | —                                                       |
| `Repositorio`           | IndexedDB (`idb`)                                         | en memoria (mismo contrato de tests que IndexedDB)      |
| `Sonido`                | Web Audio API                                             | registro de tonos                                       |
| `PantallaEncendida`     | Screen Wake Lock API                                      | ninguna                                                 |
| `Exportador`            | Web Share API con archivos / descarga                     | —                                                       |

## Flujo de una sesión

`ServicioRelevamiento` (`src/core/sesion/`) recibe las entradas (GPS, movimiento, teclas) y las pasa a `MotorSesion`, que es una función pura de la secuencia de eventos: arranque/pausa → gravedad, impactos y esquive → control → posición y odómetro → agrupamiento. El motor emite estados, detecciones, tonos y pedidos de foto; el servicio guarda en el `Repositorio`, pide las fotos al `CapturadorFotos`, suena por `Sonido` y, si se graba, entrega cada evento al `Grabador`. La misma clase corre en la calle, en una reproducción y en los tests.

Una reproducción (`src/simulacion/reproduccion.ts`) arma un `ServicioRelevamiento` con `RelojManual` y `CanalesReproduccion`, y un `Reproductor` le entrega los eventos grabados en orden, avanzando el reloj (y el temporizador de los botones) hasta cada uno. Por eso la misma grabación produce siempre las mismas detecciones. El simulador genera grabaciones sintéticas con el mismo formato ([decisión 0007](decisiones/0007-formato-grabacion.md)).

## Modos de ejecución

- **`real`:** hardware del teléfono.
- **`reproduccion`:** una grabación cruda (video 480p + sensores con marcas de tiempo) alimenta todos los puertos de entrada, con el reloj sincronizado a la grabación. El resultado es determinista: la misma grabación produce siempre las mismas detecciones.
- **`simulacion`** (`?modo=simulacion`): escenarios sintéticos (asfalto con baches, adoquín, charco, caminando) reproducidos al instante o al ritmo real, con el teclado y los botones en pantalla activos; usa una base IndexedDB aparte.

La elección ocurre solo en `src/app/composicion.ts`, sin librería de inyección de dependencias: la app es chica, no necesita ámbitos anidados y los Web Workers se arman a mano de todos modos.

## Almacenamiento

IndexedDB local con `navigator.storage.persist()`. El modelo de IA se guarda en Cache Storage tras la primera descarga. Nada sale del teléfono salvo las exportaciones que el usuario descarga explícitamente.
