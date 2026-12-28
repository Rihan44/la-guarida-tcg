# Encargo para Codex y dos sesiones de Claude Code

Actúa como responsable técnico de La Guarida TCG, una tienda física de Guadalajara, España. Ya existe una tienda funcional de demostración. Tu trabajo es llevar la base Nuxt entregada a una versión contrastada en un entorno de pruebas compartido, preparar el paso a producción y dejar un repositorio público verificable. Ejecuta tareas, modifica archivos y demuestra resultados. No te quedes en la planificación. Trabaja en español, con entregas pequeñas y revisables. No actives pagos reales, no generes gastos y no sustituyas la web publicada mientras desarrollas.

## Punto de partida obligatorio

1. Abre la carpeta la-guarida-tcg del ZIP y lee README.md, AGENTS.md, CLAUDE.md y docs. Inspecciona Git, remotos y cambios sin exponer credenciales. Conserva el trabajo existente. No arranques un proyecto nuevo. El diseño ya está aprobado.
2. Usa Node 24, Nuxt 4 y Vue 3 con TypeScript, servidor Nitro y Supabase Auth/PostgreSQL. Mantén Stripe Checkout alojado en sandbox. Usa el archivo de bloqueo. Los servicios externos se configuran localmente o en el gestor de secretos, nunca dentro de prompts o commits.
3. Ejecuta npm ci, npm run seed:check, npm run typecheck, npm test con PostgreSQL local desechable y npm run build. Instala el navegador de Playwright si falta y ejecuta npm run test:e2e. Instala cero credenciales reales en CI. Anota cualquier test omitido, advertencia o divergencia. Repite npm audit y revisa overrides con cada actualización.
4. Captura vistas de referencia antes de cambiar nada. La versión aprobada está en la carpeta hermana La-Guarida-React y en [la tienda](https://la-guarida-demo.truetangerine8.chatgpt.site/) y [el panel](https://la-guarida-demo.truetangerine8.chatgpt.site/#admin). Conserva estas referencias. El ZIP privado contiene arte que se omite deliberadamente del clon público.
5. Prepara GitHub en la cuenta personal autenticada de Ángel. Si ya hay un repositorio de este proyecto, verifica su origen, visibilidad, rama y último commit sin duplicarlo. Si no existe, revisa npm run github:check, las exclusiones y la configuración de gh. El usuario ha solicitado expresamente crear la-guarida-tcg público. Cuando tengas sesión autorizada, usa npm run github:publish, revisa el resultado en GitHub y comprueba el SHA de main. Verifica que la CI arranca. Si falta sesión, continúa localmente en un repositorio nuevo con git init -b main y un commit de los archivos permitidos. No digas que la publicación se completó sin URL y commit verificados. Si se publicó una instantánea aislada, continúa desde un clon nuevo para respetar su historial.

## Organiza dos Claude en paralelo

Comprueba si hay agentes Claude disponibles en el entorno o si existe Claude Code mediante command -v claude y claude --version. Lee claude --help para comprobar las opciones instaladas. Si existen dos sesiones ya abiertas, entrega a cada una su encargo y worktree. Si hay CLI autenticada, lanza dos procesos independientes y mantenlos supervisados desde Codex. No asumas que los subagentes nativos son Claude. No uses permisos irrestrictos, no instales dependencias en la máquina del usuario sin necesidad y no atribuyas a Claude trabajo que no haya ejecutado.

Con el commit base verificado, crea, si aún no existen, dos ramas de trabajo y dos carpetas hermanas separadas. Asegúrate de que cada carpeta tiene el paquete npm y los archivos permitidos, sin .env ni copias de información de clientes.

```bash
git worktree add ../guarida-comercio -b feat/comercio-seguro
git worktree add ../guarida-logistica -b feat/logistica-pergaminos
```

Antes de delegar congela el contrato de API, enumera rutas de propiedad exclusiva y comparte solo datos sintéticos. Pide a cada Claude que lea CLAUDE.md y el encargo de su sección, que implemente y pruebe sus cambios, y que entregue un commit local. Si un agente necesita una interfaz nueva, define tú primero el contrato. Si Claude no está instalado o no hay dos sesiones utilizables, indícalo expresamente y sigue avanzando con los recursos disponibles. No uses la ausencia de otro modelo como razón para abandonar las pruebas.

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
