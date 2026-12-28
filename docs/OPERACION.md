# Operación y alcance

## Qué hace la base

| Área | Funciona en esta entrega | Siguiente comprobación |
| --- | --- | --- |
| Tienda y cartas | Búsqueda, filtros, cesta, enlace a la ficha de Cardmarket, alta y edición por SKU, categoría, descripción, arte de galería, precio, tarifa, inventario y visibilidad | Las fichas de muestra no están sincronizadas. Reservar un cupo propio para esta web evita ofrecer a la vez la misma copia en dos mercados. Validar SKU por edición, idioma, estado y acabado. |
| Cobro | Cuenta de cliente, recogida o dirección española, total validado en PostgreSQL, tarjeta en Checkout de prueba, recuperación del intento y revisión de discrepancias | Validar con credenciales de pruebas. Pendientes compra de invitado, cancelaciones, devoluciones, reembolsos, disputas y facturación. |
| Envío | Portes por SKU, certificado configurable, varios paquetes, reparto por unidades, hitos por paquete, albarán e identificador de seguimiento manual | Confirmar contrato y servicio apto con el operador, imprimir franqueo real y recibir eventos del transportista. |
| Club | Cuenta por correo, carné por alias, puntos con control de versión, aforo, código de Companion introducido por el organizador, inscripción y sorteos | El cambio entre Aventurero y Guardián se simula sin cobros ni privilegios. Quedan suscripción de pago, libro de puntos con motivos y comprobantes del sorteo. No se crean partidas en los servidores de Wizards. |
| Contenido | Activación de secciones, páginas de texto, galería de fotos, buzón privado, mantenimiento, carteles exportables para Instagram | No hay publicación automática en redes. Migrar fotos a almacenamiento de objetos con validación en servidor, permisos y borrado. |
| Control de acceso | Cuenta verificada en Nitro por petición, tablas privadas, RLS, RPC de servicio y administradores por UUID | Antes de operar, configurar MFA para el personal, mínimo privilegio, límites de petición, rotación y revocación, protección de sesiones y restauración probada. |

## Preparación de paquetes

1. En Pedidos busca la referencia, verifica el estado pagado y el método de entrega. Un pago en revisión no autoriza el envío.
2. Asigna las unidades correspondientes a cada paquete. En preparación es posible rectificar cantidades sin superar las del pedido. Si hay pedidos divididos, verifica el embalaje y la cobertura del certificado en todos los bultos.
3. Imprime el albarán de preparación. Para envíos, usa [Mi Oficina](https://mioficina.correos.es/) para tramitar la expedición y obtener el franqueo válido. Introduce el servicio y el localizador reales en el panel. Nunca reutilices la misma etiqueta para dos bultos.
4. Marca la salida cuando el operador haya admitido el envío. Para recogida, marca Listo en tienda y confirma la entrega en mano una vez verificada la persona. Las fases cerradas no son editables en el panel.
5. Con transportista Correos y un identificador compatible, el comprador puede abrir el localizador oficial. La animación indica preparación, tránsito y entrega. La tienda actualiza los hitos manualmente. No representa GPS ni calcula kilómetros o plazos.

## Integración futura de Correos

La [integración por API](https://www.correos.es/es/es/empresas/ecommerce/refuerza-la-logistica-de-tu-ecommerce/integracion-api) indica que se necesita contrato de transporte. Confirmar producto contratado, origen, zonas, límites de peso, dimensiones y cobertura de mercancía coleccionable. La [ficha de Carta Certificada](https://www.correos.es/es/es/particulares/enviar/envios-nacionales/burofax-cartas/carta/carta-certificada) distingue envíos nacionales e internacionales. No activar internacional sobre la regla nacional. Los 5,95 € y las dos cartas son parámetros de ejemplo. Acordar también umbral por valor, seguro, pedidos mixtos, islas y territorios de tratamiento especial.

- Capturar remitente, peso y medidas por paquete. Separar cotización del franqueo y precio mostrado al cliente. Reservar una operación de emisión con clave única por transportista, paquete y revisión del bulto. Registrar en la misma transacción un trabajo pendiente.
- Procesar los trabajos fuera de la transacción, con arrendamiento temporal, número máximo de intentos y reconciliación por referencia. Ante una respuesta perdida, consultar primero al operador. No comprar un segundo franqueo para resolver una duda.
- Guardar etiqueta PDF o ZPL y eventos fuera de la parte pública. Acceso temporal solo al personal, con auditoría y caducidad. Reimprimir recupera el documento existente. Registrar anulación o reexpedición como operación distinta.
- Validar notificaciones según las capacidades contratadas o consultar el seguimiento con límites. Deduplicar por envío y evento, conservar fechas originales, rechazar retrocesos no justificados y dirigir incidencias, extravíos y devoluciones a revisión. Añadir seguimiento de cada paquete en pedidos mixtos y no cerrar el pedido hasta completar todas las unidades.

## Antes de vender

- Probar una compra pagada, otra cancelada, un pago tardío y un fallo de red en el entorno de pruebas completo. Verificar devoluciones parciales, contabilidad de céntimos, impuestos y factura con los responsables del negocio. Tratar pagos sin sesión confirmada como incidencias y avisar al personal.
- Mantener la semilla de ejemplo fuera de la base de producción. Confirmar catálogo, dominio, horario, portes, texto legal, condiciones de devolución, privacidad, derechos de fotos y términos de los sorteos. La galería actual acepta hasta 12 fotos por página y el guardado completo del contenido admite menos de 2 MB. Solo subir imágenes autorizadas.
- Proteger el origen y desactivar el registro de tokens, direcciones y cuerpos. No aceptar HTML de usuarios, mantener una política CSP validada en staging y límites de carga. El panel actual carga todos los pedidos y socios con una sola consulta. Paginar, medir y revisar la retención antes de aumentar el volumen.
- Validar inventario externo y ventas de mostrador, un procedimiento de devolución de existencias y restauración desde copia en una base aislada. Revisar alertas, copias, carga, límites por cuenta e IP, errores y datos de prueba antes del lanzamiento. Requiere revisión de cambios y decisión expresa del responsable para habilitar dinero real.

## Alta con correo y Google en pruebas

La demo local mantiene su carné ficticio. Para ver el formulario real usa el modo test y un proyecto Supabase de pruebas aislado. Nada de lo siguiente requiere guardar una contraseña de Google en Nuxt.

1. Configura las URL de Supabase y los valores de prueba de .env.example. En Auth activa [Confirm Email](https://supabase.com/docs/guides/auth/general-configuration) en el proveedor de email. Desactiva usuarios anónimos. Define Site URL y permite la URL exacta de retorno de la tienda con barra final, por ejemplo http://localhost:3000/ en desarrollo. Configura el correo transaccional y revisa destinatarios permitidos, caducidad y límites de reenvío. Con PKCE, prueba el enlace en el navegador de origen. Si se abre en otro equipo, vuelve al navegador original e inicia sesión tras verificar el correo.
2. Crea el cliente web de Google del entorno de pruebas. Sigue la [configuración de Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). Registra el origen y la URL de callback exacta que proporciona el panel de Supabase para el proveedor. En Supabase activa Google e introduce allí su identificador y secreto. No aceptes direcciones sin verificar. No publiques estos valores ni uses comodines en URLs de retorno de producción.
3. En /#cuenta, el SDK inicia [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow). Tras volver, la tienda intercambia el código y limpia la dirección. El único destino de retorno de la app es su propia raíz. La cesta temporal guarda solo referencias y cantidades durante 15 minutos. El servidor recalcula precios e inventario.
4. En cada solicitud privada, Nitro consulta al servicio de identidad. Debe existir un UUID de usuario no anónimo y correo confirmado. Se requiere evidencia de envío de confirmación previa o una identidad Google del titular con el mismo correo y email_verified booleano verdadero. No se confía en datos editables del perfil. Valida en staging que el proveedor devuelve estos campos. Las altas antiguas, importadas o administrativas sin esa evidencia quedarán bloqueadas. Define su reverificación antes de importar clientes. El rol de administrador sigue requiriendo alta independiente.
5. Prueba una alta pendiente de correo sin acceso a pedidos, un reenvío, confirmación, acceso Google, cancelación, autenticación de la misma dirección mediante los dos métodos, denegación de acceso a otra cuenta y cierre de sesión. Los tests del repositorio usan dobles locales con datos sintéticos. Falta demostrar el flujo con SMTP y credenciales reales de prueba. Configura recuperación de contraseña, MFA del personal y políticas de sesión antes de abrir la tienda.
