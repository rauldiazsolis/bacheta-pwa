# Factibilidad en teléfonos reales (Fase 0.5)

> **Estado:** medido el 30/11/2026 en el Moto Edge 40 y el Redmi Note 12 Pro 4G. Página: https://rauldiazsolis.github.io/bacheta-pwa/spike/

## Qué se quiere saber

| Pregunta                                                                                               | Para decidir                                                                                |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| ¿Cuánto tarda el modelo por cuadro en cada teléfono, con y sin GPU?                                    | Backend, precisión y tamaño de entrada de la Fase 2; si la visión es viable en el Redmi 4G. |
| ¿Cuánto tarda la descarga real del modelo?                                                             | Pantalla de instalación y recomendación de wifi.                                            |
| ¿A qué frecuencia llegan el sensor de movimiento y el GPS, y con qué precisión?                        | Umbrales de impactos, arranque automático y agrupamiento.                                   |
| ¿Qué teclas llegan desde los botones de volumen o un control? ¿Se puede evitar que cambien el volumen? | Control manual y "Detectar tecla".                                                          |
| ¿Cuánto consume y cuánto se frena el teléfono en 20 minutos?                                           | Cuadros por segundo sostenibles y reducción automática por calor.                           |

## Teléfonos

| Teléfono             | SoC / GPU                     | Android               | Chrome        | WebGPU           |
| -------------------- | ----------------------------- | --------------------- | ------------- | ---------------- |
| Moto Edge 40         | Dimensity 8020 / Mali-G77 MC9 | 15                    | 158.0.8127.42 | sí, con fp16     |
| Redmi Note 12 Pro 4G | Snapdragon 732G / Adreno 618  | 13 (HyperOS 1.0.34.0) | 158.0.8127.42 | sí, **sin** fp16 |
| Moto G100 (opcional) | Snapdragon 870 / Adreno 650   | —                     | —             | no medido        |

## Protocolo (unos 40 minutos por teléfono)

Antes de empezar: batería por encima del 80 %, **sin cargador**, wifi activo, GPS activado, cerrá las otras apps. Abrí https://rauldiazsolis.github.io/bacheta-pwa/spike/ en Chrome.

1. **Dispositivo.** Revisá que aparezca el modelo del teléfono y si hay WebGPU. Tocá «Iniciar cámara» y aceptá el permiso (apuntá a la calle o a cualquier escena con textura).
2. **Modelo.** Tocá «Borrar modelo descargado» y después «Medir modelo», con todas las configuraciones marcadas. Mide descarga, carga y 20 cuadros a 252 y 392 px por configuración. Puede tardar varios minutos en WASM; no bloquees la pantalla. Si una configuración falla, queda anotado el error y sigue.
3. **Sensores.**
   - «Medir: quieto»: dejá el teléfono apoyado en una mesa 30 s. Aceptá el permiso de ubicación.
   - «Medir: caminando»: salí y caminá 1 minuto con el teléfono en la mano, a cielo abierto.
4. **Teclas.** Tocá «Empezar a detectar» y apretá 2 o 3 veces cada botón: subir volumen, bajar volumen y, si tenés, cada botón del control Bluetooth. Anotá si **cambió el volumen**. Tocá «Terminar». Repetí con «Bloquear acción por defecto» marcado.
5. **Resistencia.** Hacé **una sola prueba por teléfono** (el informe guarda solo la última): la configuración con menor mediana a 252 px en la tabla del paso 2, y lado 252 px. En el Redmi 4G probablemente solo aparezca WASM q8. Tocá «Empezar prueba de resistencia» y dejá el teléfono **20 minutos** al aire libre (a la sombra si hace mucho calor), sin tocarlo. Si la pantalla se apaga o la página se interrumpe, anotalo.
6. **Exportar.** Tocá «Descargar informe JSON» (queda en «Descargas») y adjuntalo al PR de la Fase 0.5, junto con lo que anotaste del volumen. El informe **no contiene fotos ni ubicaciones**.

> Desde la PC se puede recorrer todo con `?modo=simulacion` (modelo simulado y pruebas acortadas): https://rauldiazsolis.github.io/bacheta-pwa/spike/?modo=simulacion

## Resultados (30/11/2026)

Informes: Moto Edge 40 (`motorola edge 40`) y Redmi Note 12 Pro 4G (`2209116AG`), versión 0.1.0 de la página, por wifi. Los JSON no se versionan; los valores relevantes están abajo.

### Dispositivo

| Teléfono             | WebGPU           | `shader-f16` | Núcleos / memoria | Cámara en uso / máx.          | WASM multihilo |
| -------------------- | ---------------- | ------------ | ----------------- | ----------------------------- | -------------- |
| Moto Edge 40         | sí (ARM Valhall) | **sí**       | 8 / 8 GB          | 720×1280 / 4096×3072 a 60 fps | no             |
| Redmi Note 12 Pro 4G | sí (Adreno 6xx)  | **no**       | 8 / 8 GB          | 720×1280 / 4000×3000 a 30 fps | no             |

### Modelo (ms por cuadro, mediana / p95)

| Teléfono | Config.         | Descarga          | Carga  | 1.er cuadro | 252 px                                             | 392 px                |
| -------- | --------------- | ----------------- | ------ | ----------- | -------------------------------------------------- | --------------------- |
| Edge 40  | **WebGPU fp16** | 49,6 MB · 22 Mbps | 17,9 s | 2,5 s       | **450 / 460** (2,2 fps)                            | 1676 / 1843 (0,6 fps) |
| Edge 40  | WebGPU q8       | 27,3 MB · 10 Mbps | 21,9 s | 4,6 s       | 3463 / 3775                                        | 9274 / 23307          |
| Edge 40  | WASM q8         | (caché)           | 1,4 s  | 3,7 s       | 3572 / 3580 ¹                                      | — ¹                   |
| Redmi 4G | WebGPU fp16     | —                 | —      | —           | falla: «The device (webgpu) does not support fp16» | —                     |
| Redmi 4G | WebGPU q8       | 27,3 MB · 20 Mbps | 10,9 s | 10,4 s      | 4167 / 4455                                        | 12478 / 14044         |
| Redmi 4G | WASM q8         | (caché)           | 1,4 s  | 4,3 s       | 3579 / 3932 ¹                                      | — ¹                   |

¹ La medición WASM se cortó («El modelo no está cargado») porque la prueba de resistencia se inició antes de que terminara y ambas compartían el modelo. Corregido en la versión 0.1.1 (bloqueo entre secciones). No hace falta repetirla: con los datos obtenidos, WASM ya resulta inviable.

### Sensores

| Teléfono | Movimiento | Giroscopio | Gravedad en reposo | Ruido en reposo | GPS quieto / caminando | Precisión mediana quieto / caminando | p95 quieto | Vel. máx. quieto (deriva) | Vel. máx. caminando |
| -------- | ---------- | ---------- | ------------------ | --------------- | ---------------------- | ------------------------------------ | ---------- | ------------------------- | ------------------- |
| Edge 40  | 60 Hz      | sí         | 9,70 m/s²          | 0,21 m/s² ²     | 1,0 / 1,9 Hz           | 6,0 / 3,3 m                          | 115 m      | 0 km/h                    | 3,4 km/h            |
| Redmi 4G | 60 Hz      | sí         | 9,61 m/s²          | 0,02 m/s²       | 1,0 / 1,9 Hz           | 8,6 / 4,8 m                          | 41 m       | 2,0 km/h                  | 4,4 km/h            |

² Con picos de 2,7 a 12 m/s²: probablemente se tocó el teléfono durante la medición.

Caminando con el teléfono en la mano, el módulo de la aceleración tiene un desvío de 1,35–1,42 m/s² y un p95 de 12,2–12,5 m/s² (picos de ~2,5 m/s² por paso).

### Teclas

En los dos teléfonos, los botones de volumen del teléfono y el de un disparador de selfie Bluetooth de un solo botón (que manda subir volumen) **cambiaron el volumen en todos los casos, con y sin «Bloquear acción por defecto»**. La página quedó en «Esperando un botón…»: **Android consume la tecla de volumen antes que Chrome** y la página nunca recibe el evento. Por eso los informes no tienen teclas registradas.

### Resistencia (20 min, 252 px, pantalla siempre encendida)

| Teléfono | Config.     | Batería                      | Ritmo inicio → final               | Caída | Pérdidas de pantalla encendida |
| -------- | ----------- | ---------------------------- | ---------------------------------- | ----- | ------------------------------ |
| Edge 40  | WebGPU fp16 | 95 → 85 % (10 %, **30 %/h**) | 570 → 788 ms (**1,75 → 1,27 fps**) | 28 %  | 0                              |
| Redmi 4G | WebGPU q8   | 90 → 84 % (6 %, 18 %/h)      | 4783 → 6719 ms (0,21 → 0,15 fps)   | 29 %  | 0                              |

En el Edge 40 el ritmo baja en dos escalones (a ~1 y ~3 minutos) y después queda **estable** en ~785 ms durante los 17 minutos restantes: es limitación térmica, no una degradación continua.

## Conclusiones

1. **La visión es viable solo en el Moto Edge 40, con WebGPU fp16 a 252 px**: ~1,3 fps sostenidos después de calentarse. 392 px queda descartado (0,6 fps antes de calentarse).
2. **El Redmi Note 12 Pro 4G no puede correr la visión**: su GPU no soporta fp16, y con q8 o WASM queda entre 0,15 y 0,28 fps. En ese teléfono la app relevará con sensores, botón y foto de evidencia. Lo mismo aplicará a cualquier teléfono sin `shader-f16`.
3. **q8 no sirve en ningún backend**: en WebGPU es 7,7× más lento que fp16 en el Edge y no supera a WASM. WASM tarda ~3,6 s por cuadro en ambos teléfonos.
4. **No vale la pena el multihilo de WASM (COOP/COEP)**: aun con 3–4× de mejora seguiría por encima de 1 s por cuadro.
5. **La cobertura de las 3 líneas no es continua a velocidad de bici.** A 1,2 fps sostenidos, entre dos cuadros se recorren 2,3 m a 10 km/h, 3,5 m a 15 km/h y 4,6 m a 20 km/h. Con franjas de 1,5 a 3,5 m (2 m de tramo), la cobertura es continua solo hasta ~9 km/h. La visión tiene que detectar con **un solo cuadro**; la confirmación entre cuadros queda como refuerzo a baja velocidad, y el golpe del IMU como confirmación al pasar por encima.
6. **Calor:** las dos pruebas pierden ~28 % de rendimiento en los primeros 3 minutos y después se estabilizan. Hay que diseñar con el valor sostenido, no con el inicial.
7. **Batería:** 30 %/h en el Edge con visión continua y pantalla encendida (~3 h desde carga completa); 18 %/h en el Redmi. Suficiente para los recorridos de la PoC.
8. **Descarga:** 49,6 MB en 18 s por wifi en el Edge, en línea con lo estimado. El primer cuadro tarda 2,5 s (compilación de shaders): conviene precalentar el modelo al iniciar la sesión.
9. **Sensores:** 60 Hz con giroscopio y aceleración sin gravedad en ambos. La gravedad medida en reposo es 9,61–9,70 m/s², no 9,81: hay que calibrarla en reposo al iniciar.
10. **Caminando**, los pasos producen picos de ~2,5 m/s²: se confirma desactivar el detector de impactos en ese perfil.
11. **GPS:** 1 Hz quieto y ~1,9 Hz en movimiento. Al arrancar en frío la precisión llega a 150 m (p95 de 41–115 m quieto); caminando a cielo abierto mejora a 3–5 m. Con el teléfono quieto, la deriva llega a 2,0 km/h, apenas debajo del umbral de 2,5 km/h del perfil Caminando: hay que mantener los requisitos de 8 m recorridos y precisión ≤ 15 m.
12. **Ninguna tecla de volumen sirve como control**, ni la del teléfono ni la de un disparador Bluetooth: Android la consume antes que Chrome, la página no recibe nada y además cambia el volumen de los tonos. Hace falta un control que mande `Enter` o teclas de página (ver `compra-control.md`). Hasta conseguirlo, se usan los botones en pantalla.

## Parámetros para la Fase 2 (y ajustes para la Fase 1)

| Parámetro                        | Valor                                                                                                               | Origen             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Backend y precisión de visión    | WebGPU fp16 únicamente                                                                                              | Conclusiones 1–4   |
| Requisito para activar la visión | WebGPU con `shader-f16` y mediana sostenida ≤ 1000 ms tras el precalentamiento; si no, visión desactivada con aviso | Conclusiones 1–2   |
| Lado de entrada                  | 252 px; evaluar en la Fase 2 una entrada no cuadrada que recorte solo la calzada (p. ej. 364×182, costo similar)    | Conclusiones 1 y 5 |
| Ritmo de diseño                  | 1,2 fps sostenidos (Edge 40)                                                                                        | Conclusión 6       |
| Detección visual                 | Con un solo cuadro; confirmación entre cuadros solo a < 10 km/h; evaluar franjas hasta ~5 m                         | Conclusión 5       |
| Precalentamiento                 | 1 inferencia al iniciar la sesión, antes del arranque automático                                                    | Conclusión 8       |
| Gravedad de referencia (Fase 1)  | Calibrada en reposo al iniciar (no 9,81)                                                                            | Conclusión 9       |
| GPS al arrancar (Fase 1)         | Esperar 3 lecturas seguidas con precisión ≤ 15 m antes de habilitar el arranque automático                          | Conclusión 11      |
| Control manual (Fase 1)          | Control Bluetooth que mande `Enter` o teclas de página; teclas de volumen no soportadas                             | Conclusión 12      |

## Limitaciones conocidas de la medición

- En GitHub Pages WASM corre en **un solo hilo** (no hay aislamiento de origen cruzado): el tiempo WASM medido es el peor caso.
- La primera inferencia incluye la compilación de shaders: se informa aparte («1.er cuadro») y no entra en la mediana.
- La imagen se toma de la cámara y se escala a un cuadrado; si la cámara no abre, se usa una imagen sintética (los tiempos no dependen del contenido).
