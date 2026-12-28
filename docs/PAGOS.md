# Cobrar y conciliar en pruebas

La tienda distingue entre una demo sin servicios externos y una instalación de pruebas con cuentas, inventario compartido y Stripe Checkout alojado. Esta rama rechaza las claves de cobro real. El flujo cubre tarjetas en EUR y requiere cuenta para comprar. Envío y recogida se pagan en línea.

**Estado de verificación.** Las pruebas automatizadas locales usan firmas del SDK de Stripe y un servidor HTTP que simula Supabase. Las de concurrencia ejecutan PostgreSQL por separado. Queda por hacer la prueba de extremo a extremo con un proyecto Supabase, una cuenta de Stripe en pruebas y el dominio definitivo del entorno de pruebas.

## Instalación para el entorno de pruebas

1. Crea un proyecto Supabase aislado. Aplica las migraciones, el inventario de ejemplo y el alta de un administrador según [TRANSACCIONES.md](TRANSACCIONES.md). Configura la URL de Auth de tu entorno y verifica el correo de los compradores de prueba.
2. Usa la versión de Node del proyecto e instala con `npm ci`. Copia `.env.example` a `.env` para desarrollo. En el servidor configura secretos del entorno en tiempo de ejecución. No uses el mismo proyecto, credenciales ni datos de una futura tienda real.
3. En Stripe, habilita tarjetas en el entorno de pruebas y crea un destino de **eventos completos** en `https://<dominio-de-pruebas>/api/stripe/webhook`. Selecciona `checkout.session.completed`, `checkout.session.expired` y `checkout.session.async_payment_succeeded`. El SDK se instala desde el archivo de bloqueo. Comprueba que el destino emite el esquema de esa versión. No se admiten cuentas conectadas de Connect ni dominios Checkout personalizados.
4. Si trabajas en local, puedes reenviar eventos de pruebas con Stripe CLI tras autenticarte en tu cuenta de pruebas. Utiliza el secreto que imprime ese proceso para tu servidor local. En el despliegue usa el secreto del destino de eventos.
5. Arranca `npm run dev` con las variables correspondientes. Programa también la conciliación privada antes de crear pedidos. El despliegue necesita Nitro en Node y recepción de peticiones POST. Un alojamiento que solo sirva archivos estáticos no ejecuta la API.

```bash
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded --forward-to http://localhost:3000/api/stripe/webhook
```

| Variable | Ámbito y función |
| --- | --- |
| `NUXT_PUBLIC_MODE` | `demo` por defecto. `test` utiliza la API. Cambiar a demo no anula los pagos ya iniciados. |
| `NUXT_PUBLIC_SUPABASE_URL`, `NUXT_PUBLIC_SUPABASE_KEY` | URL y clave publicable del proyecto para el navegador. |
| `SUPABASE_URL` | Misma URL en el servidor. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secreto de Supabase que invoca funciones de servicio. Nunca va en variables públicas. |
| `SITE_URL` | Origen de la web sin ruta, consultas ni credenciales. HTTPS excepto en localhost o loopback. Mantener estable mientras haya reservas. |
| `STRIPE_SECRET_KEY` | Clave secreta de pruebas del servidor con prefijo `sk_test_`. |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma que corresponde al destino de pruebas. |
| `RECONCILE_SECRET` | Secreto independiente para el programador. Genera 32 bytes aleatorios, codificados en hexadecimal o base64url. |

No incluyas secretos en commits, parámetros de búsqueda, código del navegador ni mensajes de error. Renueva las credenciales ante cualquier exposición. Configura límites de solicitudes en el proxy por IP y por cuenta y restringe el programador a una red de confianza cuando sea posible.

## Contrato de la API

Los importes son enteros en céntimos. Envía `Content-Type: application/json` y `Authorization: Bearer <access_token>` en las solicitudes privadas. El navegador genera Content-Length automáticamente. Configura el proxy para conservarlo o calcularlo al finalizar la recepción. Los POST JSON de comercio aceptan hasta 32 KiB. El webhook admite 512 KiB, sin reescritura, compresión ni análisis del cuerpo previo a la firma. Los endpoints de contenido tienen su propio límite. Desactiva caché y registro de cabeceras, cuerpos, firmas, direcciones y URLs de pago.

| Ruta | Uso |
| --- | --- |
| GET `/api/catalog` | Público. Solo productos visibles y disponibles para el catálogo. |
| POST `/api/quote` | Envía líneas, modo de entrega y cupón opcional. Devuelve desglose sin reservar. |
| POST `/api/checkout` | Añade `expectedTotal`, dirección si hay envío y cabecera `Idempotency-Key` con UUID aleatorio. Devuelve `orderId`, `status` y `url` de Checkout o null. |
| POST `/api/resume` | Envía solo `orderId`. Recupera la misma sesión o el estado actual. No crea otro pedido. Una referencia ajena o inexistente devuelve 404. |
| GET `/api/orders` | Solo pedidos de la cuenta autenticada con sus paquetes. |
| GET `/api/admin` | Inventario, cupones, configuración, pedidos y paquetes para administradores. |
| POST `/api/admin` | Acciones `product`, `coupon`, `settings` y `package` con objeto `data` de campos editables. `version` vale cero al crear y la versión leída al editar. Ver los campos en `server/lib/contracts.ts`. |
| POST `/api/stripe/webhook` | Verificación de Stripe-Signature sobre bytes originales, sin sesión de usuario. Sigue disponible en mantenimiento. |
| POST `/api/internal/reconcile` | Usar `Authorization: Bearer <RECONCILE_SECRET>` desde un programador privado, sin cuerpo. |

Ejemplo de cotización con envío.

```json
{
  "items": [{ "sku": "SKU-DE-PRUEBA", "qty": 2 }],
  "delivery": "ship",
  "coupon": "GUARIDA10"
}
```

Sustituye el SKU por uno del catálogo. Para el checkout añade el valor de `total` de la cotización como `expectedTotal` y un objeto `address` con `name`, `line1`, `line2` opcional, `city`, `province`, `postalCode`, `country` igual a `ES` y `phone`. Para recogida usa `delivery` igual a `pickup` y omite la dirección. La validación de formato no verifica la cobertura de un operador.

## Qué hacer si falla el pago

- Guarda una sola clave por intención de compra. Ante una respuesta incierta, vuelve a enviar los mismos datos con la misma clave o recupera el pedido mediante el historial. Con otra clave se trataría como una compra nueva. No guardes direcciones ni el enlace de Stripe en registros.
- La reserva dura 45 minutos. El ID del pedido fija la clave de Stripe, el precio y la expiración. Si la respuesta se pierde, la conciliación intenta enlazar la misma sesión. Una reserva que no llegó a crear sesión podría necesitar intervención cuando queden menos de 30 minutos, que es el mínimo de Stripe al crearla. Por prudencia la reconciliación deja de emitir altas sin sesión pasadas 23 horas.
- El retorno de éxito conduce a `/#pedidos`. El de cancelación vuelve a `/#pago`. Ninguno confirma un cobro ni libera existencias. Comprueba la respuesta autenticada de Stripe y el estado de PostgreSQL. Un webhook repetido no debe descontar dos veces. Una discrepancia de importe o moneda queda en revisión.
- Programa una llamada privada cada minuto. Cada ejecución comprueba hasta doce reservas y emite solo contadores agregados. Si devuelve 503, hay fallos o incidencias. Revisa la cola, los eventos de Stripe y la consulta de diagnóstico de [TRANSACCIONES.md](TRANSACCIONES.md). También hay que alertar por pedidos en revisión, errores del webhook y reservas atascadas al margen del resultado del programador. Nunca liberes unidades solo porque ha pasado tiempo.

## Prueba de aceptación antes de abrir

1. Ejecuta `node --import tsx --test tests/pagos.test.ts` y las pruebas concurrentes SQL en una base desechable.
2. En un dominio de pruebas, compra con recogida y con envío, con y sin cupón, usando los [métodos de prueba de Stripe](https://docs.stripe.com/testing). Contrasta importe, moneda, pedido, inventario y usos de cupón.
3. Cancela, reanuda el mismo pedido y completa la sesión. Prueba otra con tarjeta rechazada, autenticación adicional, otra caducada y un fallo de red tras reservar. Verifica que la segunda cuenta no ve ni reanuda pedidos ajenos.
4. Reenvía eventos desde Stripe y ejecuta el programador en paralelo. Comprueba que el estado converge sin dobles descuentos. Activa mantenimiento tras iniciar un pago y verifica que se procesa el webhook y se bloquean nuevas reservas.
5. Prueba permisos de personal, ediciones obsoletas, varios bultos y recogida. Revisa copias y restauración, retención de datos, límites de carga, telemetría y alertas. Antes de plantear cobros reales faltan conciliación operativa, resolución de incidencias, reembolsos, disputas, revisión de seguridad y validaciones fiscales y comerciales de la tienda.

## Documentación de referencia

- [Stripe Checkout y caducidad](https://docs.stripe.com/api/checkout/sessions/create)
- [Idempotencia de la API de Stripe](https://docs.stripe.com/api/idempotent_requests)
- [Webhooks, firma y reintentos](https://docs.stripe.com/events/manage-webhook-endpoints)
- [Validación de usuarios mediante Supabase Auth](https://supabase.com/docs/reference/javascript/auth-getuser)
