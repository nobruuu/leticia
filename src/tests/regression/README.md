# Pruebas de regresión

Ejecutar desde `src/` con Node 24.24.0, las dependencias instaladas mediante
`npm ci` y un entorno de prueba ya disponible. Los scripts no levantan MongoDB ni Solr,
no construyen artefactos y no ejecutan loaders. `npm test` requiere la
aplicación y el corpus de regresión. La prueba de inicialización de Mongoose
monta únicamente dos rutas en un puerto local efímero. Las pruebas de navegador requieren una
instalación externa de Chromium y Playwright.

## Identificación del navegador

Desde `src/`, ejecutar `node --test tests/regression/user-agent.mjs`.
Prueba Firefox en Linux, Chrome en Windows, Safari móvil en iPhone y una cadena
desconocida. Comprueba que se conserve la cadena original y que las etiquetas de
navegador, sistema y dispositivo usen solo los datos disponibles. Si falta toda
la información de una etiqueta, se guarda una cadena vacía.

## Descarga de documentos

Desde `src/`, ejecutar
`node --experimental-test-module-mocks --test tests/regression/document-download.mjs`.
La prueba usa un servidor local en un puerto efímero y una carpeta temporal.
Prueba la previsualización y la indexación de la misma página con acentos,
un enlace, un formulario y una hoja de estilo que se descarga tras una
redirección local. Compara el texto extraído, el HTML limpio y la referencia
al CSS local. Simula las escrituras de MongoDB y Solr para comprobar qué
datos recibe cada uno y que la previsualización no los modifique.

## Cliente de Solr

Desde `src/`, ejecutar `node --test tests/regression/solr-index.mjs`. La prueba
monta la ruta real de Express y un índice HTTP simulado en puertos locales
efímeros. Comprueba que la misma web responde después de un 503, JSON inválido
y una desconexión. También comprueba el límite de espera, la consulta con
caracteres reservados, la posición en la segunda página y el formato de las
actualizaciones. No necesita MongoDB ni escribe en un índice real.

Para comparar motores, restaurar el índice de referencia en un entorno aislado.
Preparar el destino vacío con el mismo idioma y cargar el mismo texto, metadatos
e identificadores en el orden del índice de referencia. Comparar en
`GET /v1/search?q=...&p=1` el total, el orden, la ruta y el extracto completo para
`javascript`, `event`, `mouseenter`, `keydown` y `leticianomatchesx`. Comprobar los
empates tras la carga. El orden interno de Lucene puede cambiar al reindexar.
Probar la segunda página con más de diez documentos en un core desechable.
No ejecutar `extras/reindex.sh` contra el entorno habitual para esta prueba.

## Apagado del servidor

Desde `src/`, `python3 tests/regression/runtime-container.py` simula Docker para
verificar el cambio de comando, la comprobación de la clave y la restauración
del nombre anterior si falla la creación de la web.

Desde `src/`, ejecutar `node --test tests/regression/shutdown.mjs`. Con servidores
y conexiones simuladas se comprueban el orden de cierre, señales repetidas y
fallos de desconexión. Para verificar el proceso real en aislamiento, enviar
parte del cuerpo de un POST a `/v1/actions`, detener la web con SIGTERM y
completar el cuerpo dentro del plazo. Comprobar HTTP 200, salida 0 y una sola
acción en MongoDB tras el apagado. Repetir sin OpenAPI con SIGINT.

## Cuerpos HTTP en entorno aislado

Con el servidor y una base desechable activos, ejecutar desde `src/`.
Se usa el mismo `REGRESSION_BASE_URL` que en el smoke.

```bash
REGRESSION_ALLOW_WRITES=1 node tests/regression/http-body.mjs --write
```

Se guardan dos acciones ficticias de tipo `RegressionBody` con un identificador
aleatorio por ejecución. No hay limpieza automática. La prueba compara el JSON
y el formulario anidado que devuelve la API. En una ruta inexistente verifica
que los cuerpos vacíos y los de 10 MiB pasen al 404, que un byte adicional
produzca 413 y que el JSON inválido produzca 400. Los rechazos pueden aparecer
en el log de Express. Esta prueba no consulta MongoDB directamente.

## Confirmación de lotes de teclado, mouse y eventos del navegador

Desde `src/`, ejecutar `node --experimental-vm-modules tests/regression/event-buffers.mjs`.
La prueba retiene una escritura simulada y deja terminar otra. Las rutas
`POST /v1/keystrokes`, `POST /v1/mouseactions/buffer` y `POST /v1/events/buffer`
deben esperar ambas antes de responder 200. En los eventos del navegador se
verifica además la hora del servidor. Un rechazo debe producir 500 sin exponer el error
interno. Cada evento se escribe por separado. Si uno falla, otros eventos
del lote pueden quedar guardados.

## Borrado de tareas, alta manual y roles

Desde `src/`, estas pruebas ejecutan los manejadores con modelos simulados.
No abren conexiones, crean cuentas reales ni borran tareas del servidor.

```bash
node --experimental-vm-modules tests/regression/task-delete.mjs
node --experimental-vm-modules tests/regression/signup-email.mjs
```

La primera comprueba que borrar B conserva A y que un ID inexistente no
elimina nada. La segunda cubre el alta manual, un correo repetido con la
misma clave y con otra, una credencial exclusiva de proveedor y un fallo
de consulta. También verifica que el registro espere a cargar los roles y
que el middleware de administración solo continúe con un administrador.
Verifica el JWT emitido en el alta con una clave efímera, la identidad en `data.id`
y el rechazo de tokens ausentes, vencidos, con otra firma o identidad inválida.
En una base aislada, contrastar también los recuentos de
`users`, `credentials` y `userdata` antes y después de cada rechazo.

## Respuestas de cuestionarios

`npm run test:flow` comprueba que cada envío de los siete componentes
probados sale una sola vez y que la consola permanece en silencio tanto
al resolver como al rechazar la petición simulada. El recorrido de Chromium
prueba además el paso desde una región de texto libre a Chile, el cambio
de región dentro de Chile y los valores del único envío demográfico.

## Smoke de sólo lectura

```bash
npm test
# Equivalente:
npm run test:smoke
```

Sólo GET: `/`, scripts/estilos referidos en el index, `/search?task=task01`,
`/v1/flows/flow1`, `/v1/tasks/task01`, `/v1/tasks/task02`,
`/v1/forms/fetch/pretask`, `/v1/search?q=javascript&p=1` y el HTML local de `doc01`.
Comprueba tipos de respuesta, definición de flow1, preguntas resueltas, ranking,
path `/assets/documents/doc01/…` y que el documento no sea el fallback de la SPA.
No ejecuta JavaScript del navegador ni genera Actions/PageEnter.

Opciones por entorno:

| Variable | Default / uso |
|---|---|
| `REGRESSION_BASE_URL` | `http://localhost:3000` (origen sin ruta) |
| `REGRESSION_TIMEOUT_MS` | `5000`, máximo `60000` |
| `REGRESSION_FLOW` | `flow1` |
| `REGRESSION_QUERY` | `javascript`, keyword del corpus versionado |
| `REGRESSION_DOCUMENT` | `doc01`, debe aparecer en la primera página |
| `REGRESSION_DOCUMENT_PATH` | Opcional: exigir también un path exacto |
| `REGRESSION_CHECK_DOC01` | `0` por defecto. Con `1` comprueba además el contenido de keydown del corpus de ejemplo corregido. |

La query/path se basan en `extras/load-example-content.sh`; no certifican que ese
contenido esté cargado en una instancia concreta. El test conserva los contratos
del baseline; cambiar sus expectativas requiere una decisión explícita.

### Verificar el contenido de doc01

Desde `src/`, con el [corpus de ejemplo](../../../extras/load-example-content.sh)
ya cargado en la instancia de prueba, ejecutar

```bash
REGRESSION_CHECK_DOC01=1 npm test
```

Este control adicional hace dos GET. Busca `keydown` en la primera página,
comprueba que haya un único resultado `doc01` con el título, la URL de MDN y el
extracto esperados, y abre la ruta local de ese resultado para revisar el
encabezado y el párrafo que explica el evento. No exige una posición fija.
Se ejecuta además de la consulta habitual, incluso si se personaliza con
`REGRESSION_QUERY` o `REGRESSION_DOCUMENT`.

Las cargas anteriores pueden seguir mostrando `mousemove`. Construir o activar
la aplicación conserva los documentos. Reindexar desde MongoDB vuelve a usar
el texto anterior. Para ensayar el reemplazo, usar una copia aislada y
recuperable de los archivos, MongoDB y Solr. Registrar los resultados previos,
retirar solo `doc01` con `DELETE /v1/documents/one/doc01` y enviar a
`POST /v1/documents/index` solo el JSON de `doc01` del cargador corregido.
El reemplazo requiere acceso al artículo o a una copia de la fuente y no es
atómico. Si falla, descartar la copia de ensayo y partir del respaldo.
Comprobar el smoke ampliado, los cinco documentos en MongoDB y Solr y la
apertura desde la interfaz antes de usar el corpus. El smoke no realiza
ninguno de estos cambios.

## Inicialización de Mongoose y escrituras en bases desechables

Desde `src/`, con un MongoDB desechable accesible en `127.0.0.1` desde
el proceso de prueba. En Docker se puede compartir el espacio de red de un
contenedor MongoDB aislado mediante `--network container:ID`. No publicar puertos.
Usar solo el puerto del motor de prueba.

```bash
REGRESSION_ALLOW_WRITES=1 REGRESSION_MONGO_TEST_PORT=27017 \
  node tests/regression/mongoose-init.mjs --write
```

El script genera dos nombres de base aleatorios y fija ambas URL antes de
importar los modelos. Comprueba las credenciales separadas de los usuarios,
los índices únicos, la carga de roles y que reinicializar conserve el contador.
Monta únicamente las rutas de tareas y progreso en la interfaz local. Solicita
una asignación y verifica en MongoDB el incremento y el orden registrado.
Guarda las etapas 0 y 1 en el mismo registro de progreso. Los datos quedan en
el motor desechable hasta retirar ese entorno.

## Identidad y persistencia (separadas del smoke)

Usa Mongoose ya declarado en el proyecto, directamente con colecciones, sin importar
modelos/conexiones del servidor ni crear índices. Las conexiones Mongo deben apuntar
a las mismas dos bases que la API. El script `persistence.mjs` no carga automáticamente `.env`.

Configurar en la shell (no guardar secretos en Git):

```bash
export REGRESSION_MONGO_DATA_URL='mongodb://localhost:3010/leticia-data'
export REGRESSION_MONGO_USER_URL='mongodb://localhost:3010/leticia-user'
export REGRESSION_EMAIL='regression-baseline@leticia.invalid'
# Ajustar host/puerto según el lugar desde donde se ejecuta el script.
npm run test:persistence
```

Sin flags es sólo lectura: verifica una cuenta reservada existente, User,
Credential, UserData y correspondencia del snapshot API/Mongo. Falla si no existe.

Para la primera creación, **sólo en el entorno de regresión**:

```bash
read -rs -p 'Password de prueba (mínimo 12 caracteres): ' REGRESSION_PASSWORD
export REGRESSION_PASSWORD
export REGRESSION_ALLOW_WRITES=1
npm run test:persistence -- --write --create-account
```

Para repetir las escrituras con la misma cuenta:

```bash
npm run test:persistence -- --write
```

`--create-account` sólo registra si la cuenta no existe. Sin ese flag nunca registra.
No se generan emails aleatorios: se reutiliza una cuenta. LETICIA genera su username
pseudónimo; el test no cambia esa función para imponer un prefijo. Se reconoce la
identidad por el email reservado `regression-…@leticia.invalid` y los marcadores.
No usar esta cuenta para el E2E manual ni con participantes. No ejecutar dos
instancias del script simultáneamente ni utilizar la cuenta desde otro navegador.

El modo escritura rechaza cuentas con estado/actividad experimental ajenos al test.
Verifica el vínculo API/Mongo antes de reemplazar el snapshot. No hay reintentos de
POST ni borrados automáticos: una ejecución fallida puede dejar escrituras parciales.

### Qué queda persistido

| Operación | Registros |
|---|---|
| Primera creación explícita | 1 `users`, 1 `credentials`, 1 `userdata` |
| Cada `--write` completo | Reemplaza snapshot de esa cuenta; añade 1 `answers` y 1 `actions` |
| Login de API | Cookies sólo en memoria del script; no emite UserLog del navegador |

Snapshot: `state.regression = {kind, email, runId}`. Answer: `formId=regression-form`,
`taskId=regression-task`, `questionId=regression-question`. Action:
`type=RegressionSmoke`, `source=Regression`, URL `/regression?run=…`.
Ambos incluyen `regression.kind=leticia-baseline-regression` y un `runId` UUID
impreso al comenzar. Answers/Actions se verifican por lectura directa en Mongo,
incluidos username, payload y serverTimestamp; no basta el ACK HTTP.
No se modifican TaskRequestCount, TaskRequest, corpus, schemas o cuentas reales.
No se implementa limpieza. Excluir estos marcadores/email de cualquier análisis.

## Comprobación futura de secretos en el frontend

```bash
REGRESSION_SECRET_SENTINEL='regression-only-not-a-real-key-2026' npm run test:secrets
```

Escanea un build **ya existente**, por defecto `build/frontend` (opcional:
`REGRESSION_FRONTEND_DIR`). No construye nada. Incluye binarios/sourcemaps y busca
el literal, su codificación URL y escape JSON. Falla si falta el directorio, está
vacío, tiene symlinks o contiene el sentinel. Para una futura prueba de exposición,
inyectar previamente ese mismo valor ficticio como secreto backend durante el build
autorizado. Nunca usar un secreto real ni una variable `VITE_*` para credenciales.
Pasar sin haber inyectado el sentinel sólo demuestra ausencia, no aislamiento de
configuración. No detecta todas las transformaciones posibles ni recursos remotos.

## Endpoints con efectos secundarios: excluidos del smoke

- GET `/v1/tasks/shuffle`: incrementa TaskRequestCount y crea TaskRequest.
- GET OAuth y callbacks: interacción externa y posibles escrituras de identidad.
- POST auth/register: User/Credential/UserData. Login entrega cookies.
- POST userdata/answers/actions/consent/demographic/userlog/bookmarks y buffers:
  guardan o reemplazan datos experimentales.
- POST documents/preview: escribe filesystem aunque no indexe.
- POST documents/index o reindex; POST/DELETE search y POST search/locale:
  alteran filesystem/Mongo/Solr o schema del índice.
- POST/DELETE de configuración (flows/tasks/forms/questions) y DELETE documents:
  modifican o eliminan contenido. Tampoco ejecutar scripts de limpieza/loaders.

## E2E manual de una revisión

Usar otro email reconocible, por ejemplo `regression-e2e@leticia.invalid`,
identificar su username y anotar fecha, revisión, URL, navegador y resultado.
El E2E **sí** deja actividad experimental y solicita shuffle una vez al asignar;
no mezclarlo con el smoke ni tratar de reiniciar el contador global.

1. Register/Login → Home → UserHub. Password incorrecta rechazada. Registrar username.
2. Consent → Demographic → Instructions. Verificar datos requeridos y avance único.
3. Challenge: anotar el orden asignado de task01/task02 (puede ser inverso).
   Son dos tareas; no exigir siempre task01 primero ni una tercera tarea.
4. Por cada tarea: Ready → Description → Pretask → Search. Verificar pregunta/tarea
   correcta y una respuesta persistida con username/taskId/formId.
5. Query conocida → resultados → documento → volver a Search. Repetir con otro
   documento; comprobar iframe, id, URL y ausencia de fallback/otro documento.
6. Bookmark/unbookmark y mínimo actual de tres bookmarks distintos para terminar
   Search. Verificar estado del botón, FinishSearchStage y avance único a NASA-TLX.
7. NASA-TLX → Posttask. Verificar respuestas/score recibido. `completed=true`
   corresponde al Posttask guardado; Search no completa por sí mismo la tarea.
8. La siguiente tarea conserva su contexto; al terminar ambas, `/end`.
   Comprobar los dos Posttask y tareas completadas: llegar a End solo no basta.
9. Logout/Login: cuenta y UserData siguen existiendo. Anotar restauración observada;
   no asumir que logout borra todo el estado Vuex o crea una sesión nueva.
10. Comprobar en Mongo: Consent, Demographic, Answers, UserData, TaskRequest,
    Actions (PageEnter/PageExit, SearchQuery, SearchResultClick con ranking,
    FinishSearchStage), Bookmarks, UserLog y muestras de teclado/mouse/scroll.
    Esperar el intervalo del buffer o generar el siguiente envío antes de consultar;
    no exigir conteos exactos de eventos throttled ni afirmar captura sin pérdidas.

Pruebas dirigidas con otra cuenta E2E si corresponde:

- Interrupción/reanudación al comenzar challenge (`stageIndex=0`) y dentro de una
  tarea: comparar tasks, orden, índices y último snapshot antes/después.
- Search ↔ documento varias veces: timer, tarea actual, botones y trackers sin
  nuevos duplicados; recarga del documento muestra el id correcto o falla visible.
- Timer: inicio, decremento, pausa en UserHub y reanudación. Anotar tiempo esperado
  frente a observado; no cambiar límites reales para acelerar la prueba.
- Timeout **separado** del recorrido normal: registrar TimeoutTriggered y destino.
  No interpretar End por timeout como finalización normal del estudio.

## Limitaciones conocidas del baseline (no corregidas aquí)

- Instrucciones de flow1 hablan de tres tareas; el loader define dos.
- El corpus original mezclaba el título de keydown con el contenido de mousemove.
  El [control adicional de doc01](#verificar-el-contenido-de-doc01) distingue ambas cargas.
- El botón usa tres bookmarks; no prueba que SessionFlow.minDocs controle el umbral.
- La restauración del índice 0 y la conservación de la asignación están cubiertas
  por las pruebas de flujo; un snapshot válido no debe provocar otro shuffle.
- No hay sessionId global ni flag explícito de estudio completado; UserData es el
  último snapshot. La guía manual no promete reconstrucción completa de telemetría.

## Verificación inicial (2026-11-16)

- Sintaxis de los cuatro `.mjs`: comprobada con Node 16.20.2 del baseline, sin instalar
  dependencias ni cambiar el runtime del proyecto.
- Fixtures HTTP temporales: smoke positivo; rechazo de ranking/path incorrectos,
  documento que devuelve la SPA y stylesheet con Content-Type HTML. Sólo GET.
- Helper de secretos: ausencia y detección literal/URL/JSON comprobadas en archivos
  ficticios. Guardas de persistencia rechazan escritura no autorizada/cuenta ajena.
- LETICIA, Mongo y Solr estaban detenidos. El smoke real terminó con ECONNREFUSED;
  queda pendiente ejecutar smoke contra el corpus, auth/persistencia reales,
  helper contra un build real con sentinel inyectado y E2E manual. No se arrancó
  infraestructura ni se escribieron registros de la aplicación.

## EventBus, determinismo de flujo y navegación (Vue 3)

`npm run test:flow` usa Node y los scripts reales de componentes Options API con I/O
controlada y el renderer de Vue 3, sin Jest/Vitest ni escrituras API/Mongo. Comprueba sincronía/payload/orden
y `$off` del adaptador mitt, reemplazo del coordinador al reentrar, supervivencia
tras destruir Challenge, índice 0, asignación persistida antes de navegar, tasks y
flow conservados, rechazo de snapshots incompatibles, guardados lentos antes del
avance global, error de persistencia sin navegación, selección documental y timer.
Los errores de snapshot provocados por el test son intencionales.

En Login y Register se simulan un envío aceptado y otro rechazado con el cuerpo
de la petición en el error de Axios. Se comprueban la acción de Vuex, el mensaje
y la navegación. Los manejadores deben dejar la consola en silencio en ambos casos.
La persistencia y los registros del servidor se comprueban por separado.

El coordinador permanece activo al navegar desde `/challenge` a sus vistas hermanas.
Al reentrar, se reemplaza únicamente el coordinador anterior; el avance global,
UserHub y logout lo retiran y esperan cualquier transición interna pendiente.
El desmontaje de Challenge no lo elimina. La inicialización también cuenta como transición
pendiente. Los eventos del bus siguen siendo síncronos; los avances esperan su
snapshot antes de navegar y descartan dobles emisiones mientras están pendientes.

Al recargar una etapa del desafío genérico, Vuex restaura los datos. En la primera
navegación confirmada, `challengeProgress.js` comprueba la asignación y la ruta
antes de volver a conectar el avance y el temporizador. Esta restauración local
no solicita tareas ni guarda progreso. La cuenta sigue desde los segundos
guardados en el navegador, sin descontar el tiempo que estuvo cerrada la página.
El panel pausa el reloj. Un nuevo inicio de sesión usa el último estado del
servidor, que puede tener más tiempo porque no se guarda cada segundo en MongoDB.

Autenticación conserva el flow persistido válido. Una asignación sin flow válido
se rechaza durante login; un snapshot genérico cuyas etapas/índices no coinciden
con el flow se detiene con el aviso de carga existente. No se transforma ni
reasigna automáticamente. La configuración frontend sólo sirve de fallback cuando
no existe flow válido ni asignación. Las pruebas verifican la restauración del
índice 0 sin reasignar tareas.

`flow-browser.mjs` ejecuta Chromium con Playwright externo al proyecto sobre el build
publicado. Conserva los GET reales de flow/tasks/search/documentos y bloquea el
shuffle y todos los POST mediante fixtures. No escribe datos experimentales.
`browser-runtime.mjs` obtiene app/router/store mediante `__vue_app__` y las
propiedades globales de Vue 3. La búsqueda privada de VNodes queda limitada al
helper de test: sólo permite inspeccionar el timer y montar las dos vistas
Search reales; no agrega instrumentación al código productivo.

Comprueba snapshot inicial antes de navegar, recarga/reentrada con índice 0 y orden
estable, rollback por persistencia fallida, escritura pendiente sin doble avance,
tres ciclos Search/documento/back, alto útil del iframe, id/query sin transporte por params, URL y eventos
PageEnter/PageExit únicos. CDP inspecciona los listeners del contexto real del iframe:
mousemove/click/scroll = 1/1/1, con un control positivo que detecta un segundo click
listener y verificación de destrucción de cada contexto anterior. También conserva
los cinco tipos de click en ambos Search frente al contrato de Router 3, búsqueda
real y paginación (total ampliado sólo en el fixture, sin alterar el corpus de cinco
documentos). El documento inconsistente se rechaza también después de recargar.

`user-flow-browser.mjs` agrega un usuario nuevo en un contexto aislado y recorre
flow1 mediante controles reales: guard/login, consentimiento, demographic,
instrucciones y las dos tareas completas (ready/description/pretask/search,
modal, documentos, bookmark/unbookmark, NASA-TLX/posttask), hasta End. La identidad
de login y cookies es ficticia; no certifica autenticación remota ni escribe en Mongo.
Con un identificador de Chrome en Windows verifica que la interfaz consuma y
borre las tres cookies de sesión y envíe una sola entrada de login a `/v1/userlog`
con el navegador, el sistema y la cadena original.
En el panel alterna inglés, español e inglés y comprueba el texto del botón y el
porcentaje traducido. En el formulario demográfico cambia de región, verifica que
se borre la ciudad anterior y selecciona la nueva con las flechas y Enter sin
enviar el formulario antes de pulsar el botón.
Comprueba las seis respuestas y score interceptados, estructura/URLs de Actions,
bookmarks, snapshots finales y un máximo de un timer/buffer activo, con cleanup al
terminar. Recarga Ready, búsqueda y visor, y comprueba que los segundos bajen
antes de volver al panel. Compara los segundos descontados con el tiempo real
desde el inicio del reloj en cada recarga, incluida la espera del documento
en el visor. Verifica la pausa en el panel, el avance directo desde
Ready y el cierre de búsqueda al recargar con tres favoritos. Una copia local
del estado con dos segundos restantes comprueba un único vencimiento y guardado
final sin modificar el límite del estudio.

La prueba verifica la validación HTML de los campos reales de Login. Un correo
inválido debe bloquear el envío. Con datos válidos comprueba una única solicitud
interceptada, su URL y su payload en el endpoint de autenticación.
Las excepciones de JavaScript y errores de consola inesperados hacen fallar la
prueba. El fallo HTTP de snapshot provocado se verifica por separado. Los warnings
y errores de recursos se informan sin silenciarlos. Cualquier 404, incluidos
los de fuentes MDN, hace fallar la prueba. Un control adicional de
TypingTest verifica la interpolación del progreso con entrada real y avance Next.

**Visor del corpus de ejemplo.** Con la caché deshabilitada, la prueba abre
los cinco resultados de `javascript` en el visor. Comprueba que Chromium carga
Inter y JetBrains Mono y que las peticiones de fuentes devuelven HTTP 200
desde la carpeta local de cada documento. La prueba no modifica el corpus.

En cada artículo se comprueba que el iframe conserva `sandbox="allow-same-origin"`.
El descargador conserva el texto de los enlaces y retira sus destinos. La prueba
pulsa el texto enlazado con el ratón desde la página principal y verifica que se
mantienen el artículo y la ruta, sin errores por ejecución de scripts. Los
ejemplos de código que muestran `onclick` como texto deben seguir siendo legibles.

Con los POST interceptados se comprueba que un desplazamiento vertical a 300 px
produce `x_scr=0` e `y_scr=300` y que al regresar a la búsqueda llega un solo
clic del artículo correcto. `test:flow` cubre el envío de eventos de ratón
pendientes al cambiar o desmontar el documento, incluso después de un envío
periódico. Esto no garantiza la entrega si se cierra el navegador o falla la red.
Al comparar datos históricos, identificar la versión del cliente. En las
versiones anteriores el visor (`source=Page`) invertía los ejes y podía perder
los últimos eventos de ratón de cada visita.

Las copias antiguas pueden conservar precargas hacia `/static/client/`.
El [descargador](../../server/components/documentDownloader.js) retira las
precargas de fuentes relativas a la raíz al preparar la vista previa y al
indexar. El CSS sigue resolviendo los archivos locales. Activar un nuevo
build conserva el HTML existente. Para actualizar esas copias, respaldar
el corpus y ensayar `cleanDocument(path, url)` sobre los HTML principales
en un entorno aislado. En las cinco copias originales se espera eliminar
las dos precargas de fuentes y los atributos `href="javascript:void(0)"`.
Comprobar las diferencias antes de reemplazar los archivos. Este ajuste de
HTML por sí solo no requiere volver a descargar ni reindexar los documentos.

Ejemplo con una imagen local que ya contenga Playwright/Chromium y la webapp activa:

```bash
docker run --rm --pull=never --network container:leticia-webapp \
  --mount "type=bind,source=$PWD/src/tests/regression,target=/tmp/regression,readonly" \
  --entrypoint node IMAGEN_LOCAL_CON_PLAYWRIGHT /tmp/regression/flow-browser.mjs
```

Opcionales: `FLOW_TEST_PLAYWRIGHT_MODULE` (ruta absoluta al módulo externo) y
`FLOW_TEST_BASE_URL` (default `http://localhost:3000`). No instala herramientas ni cambia
las dependencias del runtime LETICIA. Estas pruebas controladas complementan el
smoke y `test:persistence` read-only; no sustituyen un estudio E2E con escrituras.
`FLOW_TEST_ARTIFACT_DIR`, opcional, guarda capturas del recorrido en un directorio
ya existente fuera del repositorio (montarlo en el contenedor si corresponde).


## Montaje del frontend con Vue 3 nativo

El frontend usa Vue 3.5.45, Bootstrap 5.3.9 y BootstrapVueNext 1.2.2. El
bootstrap usa `createApp` para registrar Router, Vuex, i18n, cookies y los
componentes globales de iconos y selectores. Los formularios conservan la
validación HTML, los servicios importan Axios directamente e i18n conserva
`legacy: true` para `$t` y `$i18n`.

`test:flow` monta los scripts reales con un renderer sin DOM. Invoca sus hooks
`mounted` de forma explícita para controlar promesas y utiliza `app.unmount()`
para comprobar el lifecycle; conserva todos los escenarios y assertions de flujo.
`frontend-bootstrap.mjs` comprueba el build real en Chromium: root, navbar,
plugins, rutas iniciales/login/catch-all, traducciones y restore/escritura/recarga
de Vuex en localStorage. Parte de un JSON parcial con el formato de vuex-persist 2.x
y verifica el índice cero, el orden de tareas, los favoritos, el reloj pausado y
los valores iniciales que faltaban, antes y después de cambiar el consentimiento
y recargar. Bloquea POST experimentales y exige cero escrituras.
Usa Playwright externo con las mismas variables `FLOW_TEST_*` del browser test.

Ejemplo con una imagen local que ya contenga Chromium/Playwright:

```bash
docker run --rm --pull=never --network container:leticia-webapp \
  --mount "type=bind,source=$PWD/src/tests/regression/frontend-bootstrap.mjs,target=/tmp/frontend-bootstrap.mjs,readonly" \
  --entrypoint node IMAGEN_LOCAL_CON_PLAYWRIGHT /tmp/frontend-bootstrap.mjs
```

La altura de `#app` sigue propagándose al visor de documentos y la prueba
de navegador comprueba tanto su geometría como la limpieza del iframe.
La suite dirigida comprueba que la paginación restaure la página confirmada
cuando el router cancela o reemplaza una navegación. El test de navegador
comprueba un GET y una acción Pagination por selección explícita en ambas
variantes de Search.

### Consultas, historial y acciones del participante

Las dos vistas de búsqueda usan [un observador de término y página](../../client/modules/searchResults.js).
El envío genera una acción `SearchQuery`. El cambio de término o página en la
ruta confirmada genera un GET de resultados. Reenviar el mismo término en la
primera página conserva la acción sin repetir la petición. Al paginar se usa
el término confirmado aunque el usuario haya escrito un borrador.

`npm run test:flow` simula respuestas fuera de orden, errores tardíos y
cancelación al salir. `flow-browser.mjs` cuenta por separado los GET y las
acciones interceptadas al enviar, reenviar, cambiar de término desde la
segunda página y recorrer el historial. Con cinco documentos, la página 2
real está vacía. En otra prueba se amplía el total para probar los controles
de ambas vistas. La consulta `C++ & C#` usa una respuesta simulada para
verificar el texto transmitido al backend sin depender de la sintaxis de Solr.
Para comprobar la cancelación con Axios, Chromium retiene la petición de
`event` y envía `keydown` antes de recibir respuesta. La primera debe quedar
cancelada y los resultados reales de la segunda deben seguir visibles.

El renderer controlado usa módulos experimentales de `node:vm` y la
interacción completa con controles se comprueba en Chromium. En producción
se sirve una [única salida de módulos JavaScript](../../scripts/README.md#frontend-con-vue-3-nativo).
El HTML generado debe cargar la entrada con `type="module"` y carecer de
scripts `nomodule`. Comprueba también que el build limpio en
`build/frontend/assets` no incluya archivos `*-legacy-*.js`.
