# Grabaciones reales (cierre de la Fase 1)

Las grabaciones son tramos crudos de hasta 2 minutos: GPS, sensores, teclas y video en 480p. Sirven para reproducir en la PC exactamente lo que pasó en la calle y ajustar los umbrales sin salir de nuevo. Formato: [decisión 0007](decisiones/0007-formato-grabacion.md).

> **Privacidad:** el video muestra personas y patentes. Las grabaciones quedan en el teléfono hasta que las compartís, y **nunca se suben al repositorio** (`*.bacheta.zip` y `grabaciones/` están en `.gitignore`).

## Las 4 grabaciones previstas

| N.º | Tramo                        | Perfil    | Qué hacer                                                                                        |
| --- | ---------------------------- | --------- | ------------------------------------------------------------------------------------------------ |
| 1   | Asfalto con baches conocidos | Bici      | Pasá por encima de 2 o 3 baches a 10–20 km/h y marcá cada uno con el botón **Bache** al pisarlo. |
| 2   | Adoquín o granito sin baches | Bici      | Andá parejo a 10–15 km/h sin marcar nada (sirve para medir falsos positivos).                    |
| 3   | Un charco                    | Bici      | Pasá por el charco o esquivalo, y marcá **Agua** al pasar.                                       |
| 4   | Caminando, teléfono en mano  | Caminando | Caminá a ritmo normal apuntando la cámara a la vereda; marcá con los botones lo que veas.        |

## Cómo grabar desde el teléfono

1. Abrí https://rauldiazsolis.github.io/bacheta-pwa/ en Chrome (o la app instalada) con batería cargada y GPS activado.
2. Elegí el **perfil** y tocá **Grabar tramo (2 min)**. Aceptá los permisos de ubicación y cámara.
3. Quedate quieto unos 10 segundos hasta que diga «Esperando» con el GPS listo (3/3) y suene el doble pitido.
4. Hacé el recorrido. Marcá con los 2 botones grandes (o con el control, si manda `Enter`, flechas o `PageUp`/`PageDown`). Mantener apretado un botón deshace la última marca.
5. A los 2:00 suena un tono y la grabación se guarda sola (la sesión sigue relevando). Tocá **Detener** cuando termines.
6. Revisá las detecciones en la pantalla de **Revisión** (confirmar, descartar, reclasificar).

## Cómo sacarla del teléfono

1. Inicio → **Grabaciones**.
2. Tocá **Compartir** y elegí Drive, Gmail o WhatsApp (cada grabación ocupa unos 15 MB). Si el navegador no puede compartir, el archivo queda en «Descargas»; también podés tocar **Descargar**.
3. Anotá aparte qué tramo es cada archivo (`bacheta-AAAA-MM-DD-HHMMSS-perfil.bacheta.zip`) y dónde estaban los baches: sirve para etiquetar en la Fase 2.

## Cómo reproducirla en la PC

1. Abrí https://rauldiazsolis.github.io/bacheta-pwa/ (o `?modo=simulacion`, que usa otra base de datos y no mezcla las sesiones).
2. En **Reproducir una grabación**, elegí la velocidad (**Instantánea** da el resultado al momento; **Tiempo real** o **× 4** permite verla avanzar) y tocá **Abrir grabación…**.
3. Al terminar se abre la revisión, con las fotos tomadas del video. La misma grabación da siempre las mismas detecciones.
