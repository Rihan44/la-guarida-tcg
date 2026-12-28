# La Guarida TCG · Arranque de una sesión nueva de Codex

Trabaja como responsable técnico del repositorio público [Rihan44/la-guarida-tcg](https://github.com/Rihan44/la-guarida-tcg). Este encargo es autónomo. Empieza sin historial, sin recuperar conversaciones anteriores y sin suponer que Claude Code esté configurado. Habla en español. Ejecuta las tareas y prueba los cambios. La web actual de demostración se mantiene intacta. No despliegues ni cobres dinero real.

## Prioridad de producto acordada

El dueño debe poder llevar una jornada completa desde el panel, incluso en móvil. Antes de programar, compara cada operación con docs/OPERACION.md y comprueba qué es persistente, qué es demostración y qué queda pendiente. No presentes los pendientes como hechos. La validación de cada módulo debe incluir al menos un éxito, una denegación por rol, un conflicto de edición y una recuperación tras fallo.

1. **Panel y autonomía.** Que el responsable pueda dar de alta un producto y sus variantes, cambiar existencias, cargar fotos, fijar portes, gestionar cupones, preparar pedidos y cerrar temporalmente la tienda sin intervención técnica. Añade una bandeja diaria con pedidos pagados sin preparar, recogidas, incidencias, reservas caducadas, bajo stock y alertas. Distingue propietario, encargado, caja y preparación de envíos. Control de acceso en servidor, MFA para personal y registro de quién cambió qué, cuándo y por qué. No exponer claves, contraseñas, datos de tarjeta o botones para simular cobros reales.
2. **Registro.** Confirma el correo antes de entrar con contraseña. Con Google acepta directamente la identidad verificada que corresponda a esa misma cuenta. No dupliques usuarios, puntos ni pedidos por coincidencias de texto. Prueba confirmación, enlace vencido, reenvío, cambio de correo, recuperación, acceso denegado, sesión caducada y cambio de cuenta. Mantén un UUID como propietario estable. El carné es independiente del registro. Un perfil de Google nunca otorga administración.
3. **Inventario y venta omnicanal.** El SKU debe distinguir juego, colección, número, idioma, estado, acabado y variante. El mostrador, la web y Cardmarket no pueden comprometer la misma carta. Prueba un caso en que se vende físicamente durante un pago web. Si no existen API y permisos, separa lotes por canal y deja sincronización manual asistida. Registrar ajustes, recepción, merma, devoluciones, conciliación y alertas.
4. **Pagos y pedidos.** Tarjeta mediante Stripe Checkout en pruebas para envío y recogida. Evaluar Bizum solo tras confirmar disponibilidad, aprobación y costes, o el TPV contratado por el comercio. Separar métodos puntuales de suscripciones. Un pedido puede tener varios intentos, nunca dos cobros por el mismo intento. Panel para localizar discrepancias, cancelar de forma segura, reembolsar parcialmente y comunicar cambios sin duplicados. Los descuentos no pueden modificar un pedido ya aceptado.
5. **Logística.** Portes por producto, certificado por cantidad o valor, recogida gratuita, varios bultos, etiquetas válidas con el operador, seguimiento por paquete con el pergamino y el carro, reimpresión segura y aviso al cliente. Para recogida proponer un código de un solo uso, sin datos personales visibles. Probar direcciones inválidas, paquete parcial, pérdida, recogida por otra persona y devolución.
6. **Comunidad y contenido.** Carné, libro de puntos con motivos, suscripción y cancelación, partidas y códigos Companion, aforos y sorteos. Mantener el creador de piezas para Instagram, páginas activables, Hall of Fame autorizado y buzón privado. Separar vista previa de publicación. Nunca publicar por cuenta de la tienda sin autorización.
7. **Antes de producción.** Revisión de privacidad, cookies, términos de venta, facturación, condiciones de devolución y tratamiento de fotos con los responsables. Copias de seguridad con restauración ensayada, monitorización de errores y tareas, alertas, limitación de abuso, caducidad de sesiones y plan de respuesta. Ninguna clave de servicio en el navegador o el repositorio. Ensayar los flujos de fallo en staging.

Primera prueba de aceptación con el dueño de la tienda. Debe poder recibir una carta, modificar el stock, crear un cupón, aceptar una compra de prueba con dos paquetes, actualizar su seguimiento y gestionar una incidencia, todo desde su móvil. Anota cualquier paso que le obligue a pedir ayuda a un programador.

## Primeros minutos de Codex

1. Si acabas de recibir el ZIP, abre la carpeta de la entrega en WSL. Usa la copia privada como referencia visual. Para programar, utiliza un clon del repositorio ya existente en un directorio distinto. Nunca subas el ZIP. Si ya hay un clon, comprueba su origen, cambios, ramas y worktrees sin imprimir secretos. No dupliques el repositorio ni uses el comando de primera publicación. Para un entorno vacío ejecuta lo siguiente.

```bash
git clone --branch develop https://github.com/Rihan44/la-guarida-tcg.git guarida-codex
cd guarida-codex
git fetch origin --prune
git status --short --branch
git worktree list
git log -1 --oneline origin/develop
```

2. Lee README.md, AGENTS.md, CLAUDE.md, docs/OPERACION.md, docs/TRANSACCIONES.md, docs/PAGOS.md y docs/RELEASE.md. Valida si hay una release abierta y sus pruebas. Si hay una incidencia de release, crea una rama fix desde ella y prioriza reproducirla. Para trabajo ordinario parte del mismo commit de origin/develop en las tres carpetas. Nunca sobrescribas ramas con trabajo previo. Elige un nuevo nombre si ya hay una tarea en marcha. Comprueba Node 24, Git, npm, GitHub CLI y Claude Code. No imprimas datos de autenticación ni leas ficheros de secretos.
3. **La apariencia está cerrada.** Móvil primero, seguido de tablet y PC. No cambies el logo, textos existentes, orden, medidas, paleta, iconos, tipografías, ambiente, animaciones ni composición en pantallas que ya funcionan. Guarda las capturas de referencia antes de editar. Usa la carpeta privada la-guarida-tcg/public únicamente en una copia visual local y excluida de Git. Las referencias son La-Guarida-React del ZIP, [la tienda](https://la-guarida-demo.truetangerine8.chatgpt.site/) y [el panel](https://la-guarida-demo.truetangerine8.chatgpt.site/#admin). Compara siempre las mismas imágenes y datos. Un clon público tiene sustituciones por derechos de distribución.
4. Mantén Nuxt 4 y Vue 3 con TypeScript, servidor Nitro y Supabase Auth/PostgreSQL. Stripe Checkout alojado en sandbox. Usa el archivo de bloqueo. Corre npm ci, npm run seed:check, npm run typecheck, npm test con PostgreSQL desechable, npm run build, npx playwright install chromium y npm run test:e2e. Repite npm audit y npm run github:check antes de integrar. Registra pruebas omitidas o simuladas. Elige puertos y bases independientes, sin tocar producción.

## Configura dos Claude Code desde cero

Eres Codex, el coordinador. Haz la configuración en esta nueva sesión. Si ya hay trabajo en curso, conserva las carpetas y revisa sus commits antes de abrir sesiones nuevas. No uses --continue, --resume ni permisos sin restricciones. Inspecciona scripts/sesiones.mjs antes de ejecutarlo. Solo el coordinador gestiona carpetas y colaboradores. Verifica qué admite la versión instalada de [Claude Code](https://code.claude.com/docs/en/cli-reference).

```bash
command -v claude
claude --version
claude --help
claude auth status >/dev/null 2>&1
node scripts/sesiones.mjs --preparar
git worktree list
```

El preparador crea dos worktrees hermanos desde origin/develop. Nunca instala Claude ni inicia sesión por sí solo. Si la CLI no está disponible, identifica el bloqueo. Si requiere acceso, el usuario completa el inicio de sesión oficial en su terminal, sin pegar credenciales en el chat. No pases secretos, fotos privadas, directorios personales ni información de clientes. Utiliza un entorno de desarrollo limpio y respeta los permisos. Instala npm ci en cada worktree. Asegúrate de que no hay archivos privados. Acuerda las interfaces antes de delegar.

Inicia **dos terminales interactivas separadas y simultáneas**, ambas desde la raíz de coordinación. En la primera ejecuta este comando.

```bash
node scripts/sesiones.mjs comercio
```

En la segunda ejecuta este otro.

```bash
node scripts/sesiones.mjs logistica
```

Cada proceso solicita una sesión nueva con un UUID independiente y el encargo de su sección. No des por iniciado un Claude por el mero hecho de crear una carpeta. Espera la respuesta de cada uno y verifica rol, carpeta, rama y commit inicial. Si no puedes mantener terminales interactivas, entrega los dos comandos al usuario y continúa lo que puedas verificar en local. No atribuyas a Claude trabajo que no haya ejecutado.

| Responsable | Rama desde develop | Primera entrega verificable |
| --- | --- | --- |
| Codex | feat/integracion-tienda | Congela los contratos, reproduce la línea base y comprueba responsabilidades, permisos y el escenario completo. Crea esta rama en el clon coordinador. |
| Claude 1 | feat/comercio-seguro | Dos compras simultáneas por la última carta y el último cupón, reintento de checkout y doble recepción de webhook. Entrega prueba SQL/HTTP y corrección si procede. |
| Claude 2 | feat/logistica-pergaminos | Envío parcial, dos paquetes y recuperación tras respuesta incierta del transportista ficticio. Verifica el pergamino, el carro y el albarán en las seis pantallas. |

Un único autor por archivo. Claude 1 trabaja en server/lib, rutas de comercio, migraciones nuevas y tests de pagos. Claude 2 trabaja en los componentes de pedidos, un módulo aislado de transporte en server/transport y pruebas específicas nuevas. Codex integra contratos, contenido y cuentas, revisa los diffs y resuelve dependencias. Los roles deben comunicar propuestas de contrato antes de tocar rutas compartidas. Cada uno entrega un commit local, resultados y riesgo residual. Únicamente Codex coordina las PR.

## Ramas y releases

Usa feat/* para funcionalidades, fix/* para defectos y test/* o chore/* para pruebas y mantenimiento. Cada cambio entra por PR en develop. Crea release/X.Y.Z desde el commit integrado, congela las funciones, ejecuta la matriz completa en esa rama y devuelve allí cualquier arreglo en su propia rama fix/*. No incorpores una release con fallos. Registra revisión de pantallas, permisos y compras de prueba. Lleva la release validada a main mediante PR, sincroniza develop y etiqueta vX.Y.Z solo cuando la versión esté aprobada. Una candidata para pruebas no habilita ventas. Documenta el plan de vuelta atrás. No uses push forzado. El procedimiento completo está en docs/RELEASE.md.

### Claude 1 · Comercio y concurrencia

Eres responsable de server/lib, API de pagos, conciliación y pedidos, migraciones nuevas de comercio y pruebas SQL/HTTP. No edites la interfaz. Tu primer objetivo es verificar la reserva, el pago y la devolución de existencias en Supabase y Stripe de pruebas. Usa dobles donde no haya acceso y señala qué queda por contrastar.

- Revisa los permisos usuario por usuario. El navegador no fija totales, gastos de envío, identidad, beneficios, existencias, validez del cupón, estado pagado ni rol. Comprueba el token y dueño de recurso en cada operación. Revisa las RPC y RLS en un proyecto de staging. Incluye límites por cuenta e IP, errores sin datos sensibles y MFA para administradores.
- Prueba concurrencia real desde conexiones y procesos distintos. Competencia por una única unidad, límite de cupón, dos administradores, solicitudes simultáneas de la misma compra, reintento tras perder la respuesta y webhook antes de guardar el ID de sesión. Prueba también cambio de cuenta, reapertura del navegador, doble pestaña, bolsa modificada, webhook corrupto, eventos fuera de orden, importe incoherente y caída del conciliador. La misma intención no debe generar dos cobros ni dos expediciones.
- Propón un libro inmutable de movimientos de inventario que separe disponible, comprometido, vendido, devuelto, dañado y ajuste manual. Implementa cancelación verificada, devoluciones y reembolsos totales o parciales con trazabilidad por unidad. No reincorpores automáticamente mercancía dañada. Prohíbe reembolsar más de lo cobrado. Añade un flujo de revisión de anomalías.
- Amplía descuentos con importes fijos y porcentajes, fechas, ámbito por colección y SKU, mínimo de compra, límite global y por cliente, incompatibilidades y envío gratuito. Aclara redondeo, impuestos y qué pasa con totales inferiores al mínimo. Conserva en el pedido la oferta aceptada. El pago solo se confirma por un evento firmado o consulta autenticada al proveedor.
- Revisa inventario compartido con tienda física y Cardmarket. Define una única autoridad por unidad y una política de reservas o lotes separados mientras no haya integración oficial. No automatices mediante scraping ni prometas sincronización sin acceso.
- Añade observabilidad y alertas sobre reservas huérfanas, webhooks y errores de conciliación. Documenta cómo hacer recuperación, replay idempotente y rollback. No envíes correos ni llames a transportistas dentro de una transacción SQL.

### Claude 2 · Logística y experiencia móvil

Eres responsable de componentes de pedidos, seguimiento y creación de paquetes, un nuevo módulo de transportistas aislado y pruebas de la interfaz. No edites SQL ni el circuito Stripe. Comparte con Codex cualquier necesidad de migración antes de implementarla.

- Conserva el acabado aprobado del pergamino, el mensajero, el caballo y el carro. La animación depende del estado real de cada paquete. Incluye envíos parciales, recogida, entrega fallida, devolución y cancelación. Con movimiento reducido debe continuar siendo legible. Evita fugas de listeners, intervalos, object URLs, peticiones, animaciones y canvas al abrir o abandonar un pedido repetidamente.
- Asegura que la tienda puede crear y editar varios paquetes antes de enviarlos, asignar unidades, imprimir albaranes, registrar peso y medidas, emitir, consultar, descargar, reimprimir y anular etiquetas cuando el proveedor lo admita. El cliente solo ve sus pedidos. Correos es el primer candidato y existe modo manual. Usa contrato y documentación oficial. No inventes rutas web, códigos de servicio ni precios.
- Diseña un adaptador con cotización, alta por referencia estable, recuperación tras respuesta incierta, etiqueta, anulación y seguimiento. Implementa un transporte de pruebas determinista con escenarios de timeout y evento duplicado. Separa expedición de compra del franqueo. Si falta contrato de transporte, deja el camino manual verificado y marca la conexión pendiente.
- La recogida cuesta cero. En la primera versión, envío mixto usa el mayor porte y las cartas pasan a certificado a partir del umbral configurable. Permite distinguir cantidad, valor, peso, zona postal, volumen y pedidos mixtos, sin cambiar una tarifa ya aceptada. Revisa que el servicio admita la mercancía y destino antes de ofrecerlo.
- Ensaya recorridos completos de navegación, registro, compra, administración y recogida con Playwright en 360, 390, 430, 768 y 1440 px. Incluye contraste, foco, teclado, imagen lenta, pérdida de conexión y 50 ciclos de abrir y cerrar el detalle. Describe cómo medir crecimiento sostenido de memoria y referencias retenidas. El objetivo es una interacción fluida en Android, incluido Galaxy S26. Un viewport emulado no equivale a ese dispositivo físico.

## Codex · Integración y producto

Tú eres el responsable de integrar y revisar, no un mero intermediario. Conserva la dirección visual de la demo. No rediseñes portada, logo, márgenes, paleta, navegación, tipografía, ilustraciones ni ambiente sonoro. Añade los controles nuevos con el mismo lenguaje visual. Compara capturas y corrige regresiones. No publiques arte o fotos sin autorización.

- Implementa en tus rutas el control de páginas, borradores y versionado con activación individual, vista previa privada y mantenimiento aplicados también en servidor. No bloquear al personal, pedidos existentes, webhooks ni conciliación. Impide que las páginas ocultas se filtren por buscador, rutas directas, APIs o caché. El contenido debe ser estructurado, sin HTML arbitrario.
- Completa Hall of Fame, consentimiento, tratamiento de fotos, texto alternativo y borrado. Migra imágenes a Supabase Storage con validación en servidor, formatos y tamaños acotados, sin EXIF ni SVG de usuarios. Buzón con pergaminos privados, moderación, protección frente a spam y límites de retención. Permite gestionar fotos y enlaces por producto, juego, idioma, edición, condición, SKU y variante.
- Completa el carné de puntos, libro de movimientos y suscripciones cancelables. Las ventajas de pago deben venir de una suscripción verificada, nunca de la selección local de un plan de prueba. Aclara si la tienda quiere compra sin registro. Si se habilita, usa enlaces temporales de acceso seguro, verificación de correo y vinculación de pedidos sin revelar IDs ajenos.
- Conserva partidas, código de Companion, plazas, listas de espera, sorteos auditables y editor de posts e historias. La publicación externa requiere autorización específica y acceso oficial. Distingue siempre entre exportar, programar y publicar.
- No mezcles la demo local con el entorno compartido. Restringe las tareas programadas, aplica cabeceras de seguridad, CSP, rotación, validación de entradas, sesiones, protección ante abuso y logs sin PII. Define copias, restauración probada y borrado conforme a políticas del responsable. Contrasta requisitos legales y fiscales con el asesor del comercio antes del lanzamiento.

## Cierre de cada hito

Trabaja por PR pequeñas. Revisa cada diff, pide que ambos Claude se revisen mutuamente al final y vuelve a correr las pruebas integradas en una copia limpia. No aceptes un resultado verde si la suite SQL se omitió. Mantén los casos de regresión que reprodujeron errores. Entrega ramas, commits, URL pública verificada si existe, capturas móviles, decisiones, comandos y resultados, riesgos pendientes y siguiente hito. Diferencia simulación, proveedor sandbox y operación real. Cualquier operación real de cobro, franqueo o publicación en redes queda fuera de este encargo.

El primer hito termina cuando puedo instalar desde cero, crear datos ficticios, intentar comprar la última carta desde dos sesiones, comprobar que solo una la adquiere, pagar en pruebas con envío o recogida, preparar varios paquetes y ver el seguimiento correcto desde la cuenta. Si faltan credenciales o contratos, completa todo el trabajo independiente y enumera exactamente qué prueba queda bloqueada y por qué.
