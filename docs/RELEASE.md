# Publicación y control de versiones

La referencia de partida es el commit público [ff40061](https://github.com/Rihan44/la-guarida-tcg/commit/ff40061dea5ff56f8ef462c3ac7f3488b56edd05). La primera candidata es **0.1.0 de demostración**. Ninguna etiqueta autoriza un cambio de entorno, una venta o un envío real.

## Flujo diario

- **main** contiene la última referencia aprobada. **develop** reúne PR verificadas. No se empuja trabajo diario a ninguna de ellas.
- Desde origin/develop crea una rama por tarea. Usa feat/ para funciones, fix/ para errores, test/ para cobertura y chore/ para mantenimiento. Para un error incluye la regresión que fallaba antes. Un desarrollador por migración y un worktree por sesión.
- Describe el cambio en la PR, enlaza pruebas y explica cómo revertirlo. Comprueba el diff de archivos, secretos, permisos efectivos, concurrencia, recursos y posibles cambios visuales. Requiere revisión del coordinador y ejecución satisfactoria de Verificar tienda en el último commit. Esta guía describe el procedimiento. No presupone reglas de protección activadas en GitHub.

## Congelar la candidata

1. Verifica origin/develop, un árbol limpio y la versión de package.json y del lockfile. Crea release/X.Y.Z desde ese commit y súbela al origen. Registra el SHA y el enlace a Actions. A partir de aquí solo se corrigen defectos de la candidata mediante fix/* desde esa rama y PR hacia ella. Sin nuevas funciones. Sin mezclar avances posteriores de develop.
2. En un clon limpio de la candidata repite los comandos de README.md. Verifica que la suite incluye PostgreSQL desechable sin omisiones, compilación y Chromium. Compara el árbol emitido por npm run github:check con el de la ejecución remota. Guarda huellas, versiones, incidencias, revisión de permisos y resultados de cada envío de prueba.
3. Ejecuta primero móvil 360 × 800, 390 × 844 y 430 × 932. Sigue con tablet 768 × 1024 y 1024 × 768. Termina con escritorio 1440 × 900. Comprueba entrada táctil, teclado, movimiento reducido, desbordamientos, botones, cesta, pergamino y administración. La suite e2e/pantallas.spec.ts automatiza el recorrido básico con Chromium. Compara capturas con los mismos recursos y datos, en el mismo navegador y con las animaciones estabilizadas. Revisa también un móvil físico, tablet, Safari y Firefox antes de lanzar a público. No rediseñar.
4. En entorno de pruebas valida dos cuentas, un encargado, última unidad y cupón, reintentos, cancelación, cobro confirmado, conciliación, recogida, dos bultos y recuperación tras timeout. Sin claves de pruebas de un proveedor, marca pendiente la integración y separa simulaciones de resultados externos. Para comercio real se añaden los controles de docs/OPERACION.md y docs/PAGOS.md.
5. Con el mismo SHA validado abre PR hacia main. Repite CI tras cambios. Tras aprobación etiqueta vX.Y.Z sobre el commit de main, prepara notas y reintegra los arreglos en develop. Si falta aprobación conserva la rama candidata. No publiques etiquetas finales ni despliegues automáticamente.

## Reversión

Conserva el artefacto y la referencia anterior. Si hay fallos de stock o cobro, activa mantenimiento y detén nuevas compras. Mantén webhooks y conciliación. Contrasta los movimientos pendientes, identifica el último commit sano y revierte por PR. No reviertas transacciones económicas ni borres pedidos al revertir código. Usa migraciones correctivas compatibles. Restaura copias en una base aislada antes de plantear recuperación con datos reales.
