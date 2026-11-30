# Diseño de algoritmos

Todos los valores numéricos son **iniciales**: se ajustan con los resultados de la Fase 0.5 y con las grabaciones reales de la Fase 1. Cada uno será un parámetro del perfil, no una constante enterrada en el código.

## 0. Ajustes tras la Fase 0.5

Medidos en el Moto Edge 40 y el Redmi Note 12 Pro 4G ([`factibilidad.md`](factibilidad.md)):

- **Gravedad de referencia:** se calibra en reposo al iniciar la sesión (se midió 9,61–9,70 m/s², no 9,81).
- **GPS al arrancar:** se esperan 3 lecturas seguidas con precisión ≤ 15 m antes de habilitar el arranque automático (en frío la precisión llegó a 150 m).
- **Deriva del GPS quieto:** hasta 2,0 km/h. Los umbrales de la tabla de arranque se mantienen; en Caminando son indispensables los 8 m recorridos y la precisión ≤ 15 m.
- **Visión:** WebGPU fp16 a 252 px, ritmo de diseño 1,2 fps sostenidos y detección con un solo cuadro (ver la sección 7 y la decisión 0006).
- **Control:** las teclas de volumen (del teléfono o de un disparador Bluetooth) no llegan a la página: Android las consume antes que Chrome. Se usa un control que mande `Enter` o teclas de página, o los botones en pantalla.

## 0.1. Ajustes al implementar la Fase 1

Decisiones del [plan de la Fase 1](plan-fase-1.md); los parámetros están en `src/core/perfiles/perfiles.ts`.

- **Aceleración vertical:** `a_v = aceleración_sin_gravedad · ĝ`; solo si el teléfono no la entrega, `a_total · ĝ − |g|` con `|g|` calibrada en reposo (desvío de |a| ≤ 0,1 m/s² durante 1 s). ĝ no se usa durante la primera constante de tiempo del filtro.
- **Línea base:** la ventana RMS de 2 s termina 0,25 s antes del instante evaluado y exige 1 s de datos. Un golpe se cierra a los 0,15 s o cuando deja de superar el umbral, y se informa con el instante y el valor de su pico.
- **Arranque y pausa:** «durante 3 s» significa que todas las lecturas aceptadas en esos 3 s superan el umbral (a 1 Hz, la cuarta lectura). En Caminando arranca con desplazamiento neto ≥ max(8 m, precisión actual) desde la primera lectura por encima de 2,5 km/h, y también pausa si el desplazamiento neto en 8 s es < 3 m. Si el GPS no informa velocidad, se calcula con la lectura anterior.
- **Esquive:** además de volver a ± 20° del rumbo inicial, la maniobra tiene que alejarse al menos 25° y desandar al menos la mitad. Con el soporte en el manillar mide el giro del manubrio: se valida con grabaciones.
- **Odómetro:** integra v · dt (trapecios) solo mientras se releva; la distancia de una pasada cuenta desde el arranque.
- **Agrupamiento:** dos marcas manuales no se agrupan entre sí (el usuario marcó dos veces a propósito); una manual sí confirma una automática. Deshacer quita la última marca manual: si confirmaba un impacto, el impacto vuelve a quedar pendiente.
- **Control:** el clic sale al soltar (sin espera con 2 botones); mantener se dispara a los 800 ms con el botón apretado; si llega un «pulsar» sin «soltar», la pulsación anterior cuenta como clic; un control que no manda «soltar» marca en cada pulsación. Los botones marcan también en `esperando` y `pausada`; el IMU solo detecta en `relevando`.
- **Foto de evidencia:** búfer de cuadros a 2 fps con 4 s de pasado. Para un impacto se usa el cuadro de `t − 2,5 m / max(v, v_min)`; para una marca manual, el de `t − 0,5 s`.

## 1. Arranque y pausa automáticos

Máquina de estados `detenida → esperando → relevando ⇄ pausada → detenida`, con histéresis para que la deriva del GPS con el teléfono quieto no la active sola.

| Perfil    | Arranca si…                                                | Pausa si…              |
| --------- | ---------------------------------------------------------- | ---------------------- |
| Bici      | v > 6 km/h durante 3 s                                     | v < 3 km/h durante 5 s |
| Caminando | v > 2,5 km/h **y** ≥ 8 m recorridos **y** precisión ≤ 15 m | v < 1 km/h durante 8 s |
| Auto      | v > 10 km/h durante 3 s                                    | v < 5 km/h durante 5 s |

Se descartan lecturas GPS con precisión peor que 25 m (15 m en Caminando).

## 2. Impactos verticales (Bici y Auto)

1. **Gravedad:** filtro paso bajo sobre `accelerationIncludingGravity` (constante de tiempo ≈ 0,5 s) → vector unitario ĝ.
2. **Aceleración vertical:** `a_v = (a_total − g) · ĝ`. No se usa el eje Z del teléfono porque su orientación en el soporte es arbitraria.
3. **Línea base adaptativa:** RMS móvil de `a_v` en 2 s. Indispensable en adoquín y granito, donde la vibración es constante.
4. **Pico:** `p = |a_v| − k · RMS` con k ≈ 3; candidato si `p > p_min`.
5. **Severidad:** `severidad = p / max(v, v_min)` con `v_min = 2 m/s`. El piso evita que la división explote a baja velocidad.
6. **Ubicación:** el impacto ocurre bajo la rueda: posición actual (sin proyección).
7. Ventana refractaria de 0,5 s para no contar el rebote como otro bache.

Desactivado en el perfil Caminando (los pasos generarían falsos positivos).

## 3. Esquive (Bici y Auto)

Candidato si la tasa de giro (yaw) supera ω_umbral (≈ 60 °/s) y el rumbo vuelve a su valor previo (± 20°) en menos de 2 s, sin cambio neto del rumbo GPS. La ubicación se proyecta ~2 m hacia adelante desde el inicio de la maniobra. Desactivado en Caminando.

## 4. Control (botones)

Máquina de estados por botón, alimentada por eventos `pulsar`/`soltar` con marca de tiempo del `Reloj`:

- **1 clic:** pulsar + soltar y ningún otro pulsar en 400 ms → marca el tipo asignado al botón para ese perfil.
- **2 clics:** segundo pulsar dentro de los 400 ms → tipo alternativo (solo si el control tiene un único botón).
- **Mantener:** pulsado ≥ 800 ms → deshacer la última marca.
- Se ignoran los `keydown` con `repeat = true`.
- "Detectar tecla" guarda `key` y `code` del evento en la configuración.

Con un control de 2 botones, cada botón tiene su tipo y el doble clic no hace falta (no hay espera de 400 ms).

**Foco:** un control Bluetooth que manda `Enter` "aprieta" el botón de la interfaz que tenga el foco. Durante el relevamiento ningún control debe quedar enfocado (detectado en la Fase 0.5 por el test de punta a punta).

## 5. Georreferencia

- **Coordenadas locales:** proyección equirectangular alrededor del primer punto de la sesión (error despreciable en pocos km).
- **Estimación entre lecturas GPS:** `p(t) = p_k + v_k · (t − t_k) · (sin θ_k, cos θ_k)` hasta la próxima lectura.
- **Rumbo:** el del GPS si v > 2 m/s; por debajo, se mantiene el último confiable. La brújula del teléfono no se usa por la interferencia del soporte.
- **Proyección hacia adelante:** una detección visual a distancia d se ubica en `p(t) + d · (sin θ, cos θ)`.

## 6. Agrupamiento

- **Dentro de una pasada:** misma detección si es del mismo tipo y la distancia **medida sobre el recorrido** (integrando v · dt, más precisa que el GPS) es < 1,5 m.
- **Entre pasadas o sesiones:** mismo tipo y distancia GPS < 6 m. El punto resultante guarda cuántas veces fue visto y por qué fuentes; eso alimenta la confianza.

## 7. Visión: 3 líneas láser

### Geometría de cámara (modelo estenopeico)

- Altura de la cámara `h` (configurada una vez), inclinación hacia abajo del eje óptico `β` y rolado `ρ` calculados en cada cuadro a partir de ĝ.
- Distancia focal en píxeles: `f = (H / 2) / tan(FOV_v / 2)` (FOV vertical con valor por defecto ajustable).
- Un punto del suelo a distancia d está a un ángulo de depresión `φ = atan(h / d)`; su fila en la imagen es `y = c_y + f · tan(φ − β)`. La línea se rota `ρ` alrededor del centro.
- Lado de entrada del modelo: múltiplo de 14 px. Tras la Fase 0.5: **252 px**, o una entrada no cuadrada recortada a la calzada con costo similar.
- Distancias por defecto: **1,5 / 2,5 / 3,5 m**. Cada franja abarca d ± 0,25 m y un ancho de calzada configurable (trapecio por perspectiva).
- Si β cae fuera de 10°–50° o |ρ| > 15°, la visión se suspende con un tono.

### Anomalías de profundidad

El modelo devuelve **disparidad relativa** (inversa de la profundidad, a menos de escala y desplazamiento). Para un suelo plano, la disparidad es **lineal en la fila de la imagen**, así que:

1. Se ajusta `disp(y) ≈ a · y + b` con un método robusto sobre la región de calzada (las tres franjas y su entorno). La escala y el desplazamiento desconocidos quedan absorbidos por a y b.
2. En cada franja se calcula el residuo `r = disp − (a · y + b)`, normalizado por la disparidad esperada.
3. **Bache:** tramo contiguo con `r < −r_min` (más lejos que el suelo) y ancho ≥ 15 cm a esa distancia. **Saliente u obstáculo:** `r > r_min`.
4. **Confirmación entre cuadros** (solo a baja velocidad): la anomalía proyectada al suelo reaparece en una franja más cercana en el cuadro siguiente, consistente con la velocidad. Sube la confianza, pero **no es requisito**: a 1,2 fps sostenidos, por encima de ~9 km/h un bache puede verse en un solo cuadro. En ese caso el golpe del IMU al pasar por encima actúa como confirmación.

### Cuadros por segundo

La cobertura sin huecos exige `fps ≥ v / tramo cubierto`. A 20 km/h (5,6 m/s) y un tramo de 1,5 a 3,5 m hace falta ≈ 3 fps. **Medido en la Fase 0.5: 1,2 fps sostenidos** en el Edge 40, así que la cobertura es parcial por encima de ~9 km/h; la fracción cubierta se registra en cada sesión. En la Fase 2 se evalúa extender las franjas hasta ~5 m. Si el tiempo por cuadro sube (calor), se baja la resolución o los fps y suena un tono de aviso.

### Nitidez

Se descartan los cuadros con varianza del Laplaciano baja (cuadros movidos, frecuentes con el teléfono en la mano).

## 8. Agua y reflejos

Puntaje por región dentro de las franjas, combinando:

- **Textura baja:** energía del gradiente local por debajo de un umbral.
- **Brillo alto y saturación baja:** reflejo del cielo.
- **Profundidad anómala "hacia abajo":** el reflejo hace que la región parezca mucho más lejana que el suelo (`r` fuertemente negativo y extenso).

Interruptor "calle mojada por lluvia" que desactiva el detector. Visualmente un derrame cloacal no se distingue de agua de lluvia: el tipo cloacal se asigna con el botón o en la revisión.

## 9. Fusión

Cada fuente genera candidatos independientes (fusión `OR`) con una confianza `c_i ∈ [0, 1]`. El agrupamiento combina candidatos cercanos del mismo tipo; la confianza combinada es `1 − Π(1 − c_i)`. Las marcas manuales tienen confianza 1. Todas las detecciones automáticas quedan en estado **pendiente** hasta la revisión.
