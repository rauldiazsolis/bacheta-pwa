# 0007 — Formato de las grabaciones crudas

**Contexto.** La decisión [0004](0004-grabar-reproducir.md) pide grabar tramos crudos de hasta 2 minutos y reproducirlos de forma determinista en la PC. Hace falta un formato concreto, versionado y fácil de sacar del teléfono.

**Decisión.**

- Un único archivo **`<nombre>.bacheta.zip`** (patrón ya ignorado por git) con:
  - `manifiesto.json`: `formato: "bacheta-grabacion"`, `version: 1`, versión de la app, perfil, configuración del control, duración, origen (`real` / `simulacion`), escenario y datos del video (`tipoMime`, `archivo`, `inicioMs`).
  - `eventos.jsonl`: una línea JSON compacta por evento (`g` = GPS, `m` = movimiento, `t` = tecla, incluidos los botones en pantalla), con `t` en ms desde el inicio de la grabación. JSON conserva los números exactos, así que la ida y vuelta no cambia nada.
  - `video.webm` o `video.mp4` (opcional, 480p a ~1 Mbps, ~15 MB cada 2 minutos), guardado sin volver a comprimir.
- Mientras se graba, los eventos y los trozos de video se guardan en IndexedDB cada pocos segundos: un cierre inesperado no pierde la grabación (se exporta lo que haya, con un manifiesto reconstruido).
- El **simulador** produce grabaciones con este mismo formato (sin video): hay un solo camino de reproducción.
- Se exporta con la hoja de compartir de Android (Web Share API con archivos) o, si no está, como descarga.

**Consecuencias.** Las detecciones dependen solo de los eventos (GPS, movimiento, teclas) y del reloj manual de la reproducción; el video sirve para las fotos de evidencia y para la Fase 2. Un cambio incompatible del formato sube `version` y el lector rechaza las versiones que no conoce con un mensaje claro.
