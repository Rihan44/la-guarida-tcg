# Inventario, cobros y preparación

Esta es una base para pruebas en PostgreSQL con Supabase y Stripe en modo de prueba. Los precios, los portes y el cupón del fichero de ejemplo no constituyen una oferta de la tienda.

## Instalación en un proyecto de pruebas vacío

1. Ejecuta las migraciones de `supabase/migrations` en orden por nombre con el rol de migración del proyecto. La segunda crea el CMS y completa los controles de apertura de la tienda. Mantén `shop` fuera de los esquemas expuestos por la Data API.
2. Carga `supabase/seed.sql` únicamente en desarrollo o staging. El cupón de ejemplo es `GUARIDA10`. En producción el inventario se cargará desde el panel, después de contarlo y confirmar los precios.
3. Crea y verifica la cuenta responsable en Supabase Auth. Comprueba su UUID directamente en el proyecto. Ejecuta el alta siguiente en la consola privada, reemplazando el marcador. Para retirar permisos, elimina esa fila de `shop.admins`. El cliente nunca decide su propio rol.

```sql
insert into shop.admins(user_id) values ('<UUID verificado>'::uuid);
```

Las funciones públicas usan `SECURITY DEFINER`, un `search_path` fijo y nombres de tabla cualificados. La API solo concede su ejecución a `service_role`. Las tablas privadas tienen RLS activa y carecen de políticas para clientes. Las funciones confían en que Nitro verifique el token y pase la identidad correcta. Concederlas a `authenticated` permitiría suplantar otro UUID. No registres credenciales ni cuerpos de pedidos. El acceso a los pedidos de terceros y a las direcciones requiere rol de tienda.

### Actualizar las actividades de ejemplo

El final de `supabase/seed.sql` se genera a partir de `app/lib/seed.ts`. Incluye los cinco eventos de la demo y un sorteo de prueba con 100 plazas para participantes. La carga inicial exige un CMS sin actividades y con versión 1. Ejecutarla otra vez conserva las ediciones y el stock de los productos existentes. Las fechas son de muestra y pueden quedar en el pasado.

```bash
node --import tsx scripts/seed-activities.ts --check
node --import tsx scripts/seed-activities.ts
```

La primera orden comprueba sincronía. La segunda regenera solo el bloque de actividades, sin conectarse a ninguna base. Revisa el cambio antes de aplicar el fichero en una base vacía.

## Precio que se acepta

Todas las cantidades monetarias se almacenan en céntimos de euro. `quote_order` devuelve una estimación. Al reservar se vuelven a consultar precios y existencias, se agregan SKU, se valida el cupón y se comprueba que el cliente aceptó el total calculado. Si cambió el total se revierte la operación. El usuario debe revisar la oferta nueva antes de volver a intentarlo.

- Al recoger, los portes son cero.
- Al enviar se aplica una sola tarifa, la más alta entre los productos de la cesta. El número de **unidades** de carta determina el certificado. El umbral inicial es dos cartas y el mínimo de envío certificado son 5,95 €. Si la cesta incluye un producto con portes de 6,95 €, se cobran 6,95 € en total. El administrador puede cambiar ambos parámetros. Una etiqueta adicional no vuelve a cobrar al cliente.
- El descuento porcentual se aplica al subtotal de los artículos. La fracción de céntimo descontada se redondea hacia abajo. El límite global del cupón incluye temporalmente las reservas en curso. Los pedidos por debajo de 50 céntimos finales, incluidos los gratuitos, quedan fuera de este circuito de pago. Una carta barata puede comprarse junto con otros artículos.
- Los costes son reglas de ejemplo, no tarifas cotizadas por un operador. Antes de abrir hay que acordar zonas, peso, volumen, compensación por pérdida, destinos admitidos y si los envíos mixtos necesitan una tarifa diferente. El valor `certified` indica el servicio requerido para el pedido. La tienda aún debe verificar que el servicio contratado cubre los bultos correspondientes.

## Qué impide vender dos veces

| Operación | Protección |
| --- | --- |
| Reintento de checkout | Una clave UUID por intento, reutilizada cuando se desconoce el resultado. Se bloquea el usuario durante la transacción y se aplica unicidad por usuario y clave. Misma clave con otra cesta, dirección, modalidad, cupón o importe devuelve conflicto. |
| Última unidad | Las filas de producto se bloquean por SKU creciente, después el cupón. La reserva se computa dentro de la misma transacción del pedido. `stock` incluye lo reservado. Disponible = `stock - reserved`. |
| Dos administradores | Cada modificación incluye la versión leída. Una escritura obsoleta devuelve conflicto. También una reserva o un pago aumenta la versión de su producto y cupón. Refresca antes de reintentar. |
| Red o pestaña cerrada | Ningún acceso de red se hace dentro de la transacción. Tras reservar se obtiene la sesión Stripe con la misma clave derivada del pedido. El reloj por sí solo no libera inventario. |
| Dos notificaciones | Se bloquea el pedido, se registra el identificador de evento y se valida la sesión. Las restricciones únicas de sesión y pago y el estado del pedido impiden descontar dos veces aunque cambie el identificador de evento. |
| Transporte | Se bloquea el pedido pagado y se valida que la suma de cantidades de todos sus paquetes no exceda ninguna línea. Al salir, el contenido queda fijado. |

Hay un límite de tres reservas que retienen existencias por cuenta. Aun así se necesitan límites adicionales por IP y cuenta para frenar el acaparamiento y el abuso de solicitudes. Las transacciones se han probado con el aislamiento predeterminado de PostgreSQL. Reintenta fallos transitorios de base de datos solo con la misma clave y operaciones idempotentes. Si un alta de paquete no devuelve respuesta, vuelve a leer los paquetes y conserva el mismo UUID de bulto en cualquier reintento. Un UUID ya registrado genera conflicto. Si un cliente externo omite ese UUID, el servidor genera uno nuevo en cada solicitud.

## Incidencias y conciliación

1. El pedido nace como `reserved` y la sesión tiene una ventana de 45 minutos. La sesión puede haberse creado incluso si el visitante recibió un error. No devuelvas existencias por una visita a la URL de cancelación.
2. El webhook de Stripe se verifica en Nitro. Un pago confirmado debe coincidir con la sesión, la moneda EUR, el importe y el pedido. `paid` descuenta existencias y consume el cupón. `expired` libera la reserva solo tras la confirmación del proveedor. El mantenimiento permite recibir estas notificaciones.
3. Programa la ruta privada de conciliación periódica. Recupera reservas sin sesión registrada de más de un minuto y sesiones vencidas. Una sesión huérfana debe investigarse pronto, antes de que Stripe rechace su creación por cercanía a la hora de cierre. Vigila los errores del proceso. Un pedido dudoso puede permanecer retenido y requiere atención.
4. Si el proveedor confirma un importe inesperado o llega un cobro después de una liberación, el estado será `review`. No prepares el pedido. Comprueba los eventos y el pago en Stripe. Una incidencia ya liberada no vuelve a bloquear unidades. Una reserva aún retenida continúa bloqueada. Los conflictos de sesión se rechazan y deben generar alertas en el servidor.
5. Contrasta los datos del proveedor con esta consulta de diagnóstico de solo lectura, restringida a personal autorizado. La primera columna identifica el pedido. Investiga el resultado antes de cualquier intervención.

```sql
select o.id, o.status, o.holding, o.created_at, o.expires_at,
       o.session_id, o.payment_intent, o.total, count(e.event_id) as recibos
from shop.orders o left join shop.payment_events e on e.order_id=o.id
where o.status='review' or (o.status='reserved' and
   (o.expires_at<=now() or (o.session_id is null and o.created_at<=now()-interval '2 minutes')))
group by o.id order by o.created_at;
```

Los reembolsos, las disputas, la resolución de incidencias, los cierres sin sesión confirmada y las devoluciones físicas necesitan procedimientos adicionales y permisos auditados antes de operar con dinero real. No cambies manualmente solo el estado de un pedido, porque podría dejar el inventario o el cupón descompensados.

## Paquetes y estados

Un pedido pagado admite varios paquetes con líneas y cantidades parciales. El panel crea cada uno en `preparing`. En un envío recoge el transportista y el número de seguimiento y avanza a `sent` y después a `delivered`. En tienda avanza a `ready` y después a `collected`. Los sellos de tiempo proceden del servidor. Son actualizaciones manuales. Un resguardo interno no sustituye una etiqueta franqueada.

Para automatizar etiquetas, el siguiente paso es contratar el servicio elegido y ensayar en su entorno de pruebas. Requiere una clave de idempotencia por expedición y bulto, una cola transaccional, reintentos controlados, consulta al operador tras respuestas inciertas y conciliación de eventos de seguimiento. Los PDF con direcciones deben almacenarse en un contenedor privado y entregarse solo al personal autorizado mediante enlaces con caducidad breve. Falta implementar rectificación, anulación y consolidación de bultos.

## Comprobar la base

Las pruebas requieren una **base PostgreSQL local nueva y desechable** llamada `la_guarida_test` o con un sufijo alfanumérico o de guion bajo. Usan un rol de pruebas que puede crear roles. No apuntes a ningún proyecto ya existente. Los tests crean los tres roles de Supabase que faltan y una tabla mínima de usuarios. No crean usuarios de Supabase Auth reales.

```bash
createdb la_guarida_test
export SQL_TEST_DATABASE_URL='postgresql://localhost/la_guarida_test'
node --import tsx --test tests/sql-commerce.test.ts
```

La cadena de conexión debe incluir las credenciales locales si el servidor las exige. La prueba rechaza bases remotas y se omite si falta la variable. Para repetirla utiliza una base nueva. La suite prueba PostgreSQL con conexiones simultáneas, pero no sustituye ejecutar el flujo completo en Supabase de pruebas, validar PostgREST y la autenticación real, ni hacer un cobro de prueba y recibir su webhook firmado.

Antes de abrir también habrá que paginar las lecturas masivas de administración e historial, definir retención y anonimización de direcciones, activar monitorización y revisar restauración de copias de seguridad. La referencia al usuario de un pedido impide borrarlo sin una política explícita para su historial.

## Referencias

- [PostgreSQL, bloqueos explícitos](https://www.postgresql.org/docs/current/explicit-locking.html)
- [Supabase, funciones y permisos](https://supabase.com/docs/guides/database/functions)
- [Stripe, recepción de eventos](https://docs.stripe.com/webhooks)
