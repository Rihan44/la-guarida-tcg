# La Guarida TCG

Tienda y club en español. Nuxt 4, Vue 3, TypeScript, Nitro en Node, Supabase Auth y PostgreSQL. Stripe Checkout alojado en modo de prueba. El prototipo React que aprobó la tienda se conserva aparte. La navegación por fragmentos mantiene las rutas de esa demo. El cliente se renderiza como SPA.

## Abrir en local

Usa Node 24, npm y Git. En Windows es preferible trabajar desde WSL en el sistema de archivos de Linux.

```bash
npm ci
npm run dev
```

- [Portada](http://localhost:3000/) y [administración](http://localhost:3000/#admin).
- [Mis pedidos](http://localhost:3000/#pedidos) incluye un envío ficticio con un carro animado. Pulsa en la cabecera para enrollar y desenrollar el pergamino.
- En la demo, prueba dos unidades de Lotus Cobra, envío y el cupón `GUARIDA10`. El resumen debe dar 14,00 € de artículos, −1,40 € de descuento y 5,95 € de portes. Total 18,55 €. Con recogida, el total es 12,60 €.
- En Administración → Pedidos abre el pedido pagado. Crea un paquete con una sola unidad, crea el segundo y modifica cada uno por separado. Asigna un transportista y una referencia ficticia y confirma el envío. El albarán sirve para preparar la caja. La etiqueta de transporte se tramita aparte. Vuelve a Mis pedidos en la misma pestaña.
- Desde Administración → Páginas activa Hall of Fame o Buzón. El menú y el pie enlazan las páginas publicadas. Ajustes activa mantenimiento. Mi cuenta, pedidos y el acceso del personal siguen disponibles. Reiniciar demo restaura los datos de ejemplo.

No uses datos de clientes en la demo. El modo predeterminado guarda los cambios en la sesión de la pestaña, simula el pago y concede acceso al panel local. La cesta es temporal. La pestaña de otro visitante tiene un estado independiente.

## Pasar al entorno de pruebas compartido

1. Revisa [transacciones y migraciones](docs/TRANSACCIONES.md). Usa una base de pruebas vacía. Aplica las migraciones ordenadas y la semilla solo en pruebas. Da de alta al administrador mediante su UUID verificado.
2. Lee [pagos y conciliación](docs/PAGOS.md), copia `.env.example` a `.env` localmente y configura las variables. Las dos URL de Supabase deben identificar el mismo proyecto. Configura los webhooks y la tarea de conciliación antes de aceptar pruebas.
3. En modo `test`, crea una cuenta, confirma el correo e inicia sesión para comprar. El carné es opcional para comprar y sirve para inscribirse en actividades. Prueba los permisos con dos clientes y un encargado. Ninguna clave de servicio va al navegador.
4. Lee [entrega, operación y pendientes de producción](docs/OPERACION.md). El servidor rechaza claves de pago real. No se ha desplegado esta versión como comercio real.

## Verificación

```bash
npm run seed:check
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
npm run github:check
```

Las pruebas de base de datos se omiten cuando falta `SQL_TEST_DATABASE_URL`. Para ejecutarlas, crea un PostgreSQL **aislado y desechable** con permisos de creación de roles, base nueva y sin el esquema shop. La suite crea los usuarios y roles simulados que necesita. Ejemplo en WSL con Docker ya instalado, desde la raíz del proyecto y con un puerto local libre.

```bash
export PGPASSWORD="$(openssl rand -hex 24)"
docker run --name guarida-pg-test --rm -d -e POSTGRES_PASSWORD="$PGPASSWORD" -e POSTGRES_DB=la_guarida_test -p 127.0.0.1:55432:5432 postgres:17
until docker exec guarida-pg-test pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
SQL_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/la_guarida_test npm test
docker stop guarida-pg-test
unset PGPASSWORD
```

La integración continua repite el proceso en una base efímera. Las pruebas de navegador arrancan la compilación local con `NUXT_PUBLIC_MODE=demo`. El conjunto de PostgreSQL incluye carreras por la última carta y el último cupón, bloqueos simultáneos, reintentos, concurrencia de administradores, bultos, acceso por rol y mantenimiento. Una auditoría de npm sin alertas solo informa de dependencias conocidas a fecha de ejecución.

## Primera publicación en GitHub

Desde la carpeta `la-guarida-tcg` del ZIP, usa el script para Linux/WSL. No subas el ZIP. Comprueba en `gh auth status` que la cuenta personal es la correcta y que tiene permisos de escritura y de publicación de workflows. Si falta sesión, usa `gh auth login --hostname github.com --web --git-protocol https`. No pegues tokens en el chat.

```bash
npm run github:check
npm run github:publish
```

El segundo comando crea **la-guarida-tcg público** en la cuenta activa mediante GitHub CLI, publica un primer commit aislado y verifica su SHA. Se detiene si la creación falla. No reemplaza un repositorio existente. Si lo creó pero falló el push, inspecciona el remoto vacío antes de continuar. Para colaborar, clona la URL verificada y usa ramas y pull requests. `private: true` de package.json previene la publicación accidental en el registro npm y no decide la visibilidad de GitHub.

La copia privada del ZIP incluye las ilustraciones y el audio de referencia. El publicador omite el logo de @dulze_salado, las fotos del local y de determinadas ofertas, las cartas y el audio. Las tipografías conservan sus licencias. Al usar el clon público, el arranque prepara imágenes de sustitución para los recursos ausentes. Para comprobar la fidelidad visual usa la carpeta public del paquete privado en local y respeta las exclusiones de Git. Antes de distribuir material adicional, verifica derechos y autorizaciones. No se concede una licencia general sobre marcas, fotos o ilustraciones.

## Cómo continuar

Consulta [instrucciones de trabajo](AGENTS.md) y [el encargo completo](docs/CODEX.md). La referencia visual se incluye como proyecto hermano en la descarga privada. No confundir la demo compartida anteriormente con el nuevo código.
