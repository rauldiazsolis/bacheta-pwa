# 0006 — Visión solo con WebGPU fp16

**Contexto.** La Fase 0.5 midió el modelo de profundidad en el Moto Edge 40 y en el Redmi Note 12 Pro 4G (ver [`factibilidad.md`](../factibilidad.md)). Solo WebGPU fp16 en el Edge 40 da un ritmo usable: ~1,3 fps sostenidos a 252 px. q8 (en WebGPU o WASM) y 392 px quedan entre 0,15 y 0,6 fps. El Redmi no soporta fp16 en su GPU.

**Decisión.**

- La visión usa **solo WebGPU fp16 a 252 px** (en la Fase 2 se evalúa una entrada no cuadrada recortada a la calzada, con costo similar).
- Se activa solo si el teléfono tiene `shader-f16` y, después de precalentar, la mediana sostenida es ≤ 1000 ms por cuadro. Si no, la sesión sigue con sensores, botón y foto, y se avisa con un tono y un mensaje.
- No se agregan cabeceras COOP/COEP para WASM multihilo: no cambiarían la conclusión. Esto reemplaza la evaluación prevista en [0003](0003-modelo-profundidad.md).
- El detector visual se diseña para funcionar con **un solo cuadro**: a 1,2 fps la cobertura de las 3 líneas es continua solo hasta ~9 km/h.

**Consecuencias.** El formato q8 deja de descargarse en la app (solo ~50 MB de fp16 en teléfonos compatibles). En el Redmi 4G y teléfonos parecidos, Bacheta funciona sin visión. El diseño de la Fase 2 parte de 1,2 fps sostenidos, no de los 2,2 fps del teléfono frío.
