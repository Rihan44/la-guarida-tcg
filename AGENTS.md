# Instrucciones de trabajo

Lee README.md y docs/CODEX.md, docs/PAGOS.md, docs/TRANSACCIONES.md y docs/OPERACION.md. Respeta las decisiones del dueño del proyecto y las condiciones documentadas de cada proveedor. Trabaja desde esta raíz.

- La apariencia aprobada es la referencia. Reutiliza el logo, textos, CSS, tipografía, audio voluntario, composiciones y rutas. Prioriza móvil. Compara 360, 390, 430, 768, 1024 y 1440 px. No cambies el diseño aprobado. La web actual de demostración no es un destino de despliegue de producción.
- Coordina dos sesiones distintas de Claude Code por ramas y directorios independientes cuando la instalación lo permita. Identifica herramientas disponibles antes de anunciar que delegaste algo. No pases secretos, archivos .env, cookies, directorios personales, material privado ni datos de compradores a un modelo. No habilites opciones que supriman los controles de permisos.
- Codex es responsable del contrato compartido, integraciones y revisión. Una sola persona o sesión edita cada migración. No reescribas migraciones ya aplicadas. Prefiere cambios compatibles y reversibles, con pruebas y rollback documentado. Usa Git sin pisar modificaciones del usuario.
- Evita floats para el dinero. Procesa importes en céntimos en servidor. La identidad procede de Supabase Auth verificada por Nitro. Los roles y el stock se comprueban en servidor. Las RPC de servicio nunca se conceden al navegador. No guardes datos de tarjetas.
- Comprueba permisos por objeto, claves estables por intento y huella del contenido. Usa transacciones breves, bloqueo en orden fijo, restricciones de unicidad y versiones. No hagas peticiones externas dentro del bloqueo. Deduplica tareas y eventos. Ante resultado incierto, consulta al proveedor y conserva evidencia mínima.
- Separa estado de cobro, reserva de unidades y preparación. Un redirect nunca acredita un pago. Un envío creado no demuestra entrega al operador. Un cron que falla exige alarma y recuperación. Antes de asociar inventario compartido, resuelve también Cardmarket y TPV.
- Mantén la rama normal en modo demo o sandbox. No uses dinero real ni contrates etiquetas por iniciativa propia. Ejecuta las suites con instalaciones reproducibles y bases de datos desechables. No omitas los fallos de concurrencia, dependencias, rendimiento o accesibilidad.
- El usuario ha pedido un repo público. Revisa la instantánea con npm run github:check. El remoto ya existe. No vuelvas a crearlo. No hagas público el paquete ZIP, el historial privado, la referencia React ni el material excluido. Si existe un remoto, verifica identidad y estado antes de trabajar en ramas. No fuerces el historial.

En cada sesión nueva sigue el arranque en docs/CODEX.md. Usa una rama feat/* o fix/* por tarea y PR a develop. Valida en release/X.Y.Z antes de pasar a main, según docs/RELEASE.md.

Para cada entrega enumera los cambios, pruebas realmente ejecutadas, capturas comparables, limitaciones, pasos de despliegue y riesgos que impiden activar un cobro real.
