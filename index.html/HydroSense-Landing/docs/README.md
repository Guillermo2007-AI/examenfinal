# HydroSense — Aplicación Web de Monitoreo y Ahorro Hídrico (TB2)

**Curso:** HCI for UX Design (`1ASI0784` · NRC `15276`)
**Despliegue:** `https://aokai77.github.io/HydroSense-Landing/`

## Estructura
`index.html` (inicio, acceso, panel hogar, panel líder) · `pages/` (analisis, retos, proyeccion, consejos, dispositivos, monitoreo, medidores, incidencias, comunicados) · `css/` · `js/main.js` (sesión, cuentas, configuración) · `js/hydrosense-views.js` (lógica de las pantallas internas, modo accesible, voz, QR, menú móvil).

## Cuentas de prueba
`demo@hydrosense.pe` / `demo1234` (hogar) · `lider@hydrosense.pe` / `lider1234` (líder). También puedes crear una cuenta (el código de verificación se muestra en pantalla porque no hay servidor de correo).

## Notas técnicas
- El escáner QR usa la cámara y `BarcodeDetector` (Chrome/Edge en Android y escritorio con cámara). Si el dispositivo no lo soporta, se desactiva y se usa el serial manual `HS-XX-0000-0000`.
- La biometría usa WebAuthn y solo aparece si el dispositivo tiene huella/Face ID y ya se inició sesión una vez.
- Modo accesible: una sola preferencia (`hydrosense_accessible`) compartida por todas las pantallas.

## Trazabilidad de las 30 Historias de Usuario Core
> Verifica que los IDs coincidan con tu Product Backlog antes de entregar.

| ID HU | Historia de Usuario | Dónde se implementa |
| :-: | :--- | :--- |
| HU-001 | Registro / acceso según perfil | `index.html` · vista Acceso (registro con código, login, biometría) |
| HU-002 | Vinculación del medidor IoT | `pages/dispositivos.html` (QR real o serial manual) |
| HU-003 | Hogar compartido y roommates | `index.html` · panel hogar → “Mi hogar compartido” |
| HU-004 | Perfil comunal y tipo de local | `index.html` · Acceso (perfil Líder, aforo) |
| HU-005 | Edición de perfil y límites | `index.html` · panel hogar → “Mi perfil y límites” |
| HU-006 | Notificaciones y canales | `index.html` · panel hogar → “Notificaciones y canales” |
| HU-007 | Consumo en tiempo real | `index.html` panel hogar (anillo diario) |
| HU-008 | Historial diario/semanal/mensual | `pages/analisis.html` |
| HU-009 | Desglose por puntos de uso | `pages/analisis.html` |
| HU-010 | Proyección de facturación | `pages/proyeccion.html` |
| HU-011 | Detección de fuga continua | `pages/consejos.html` (guía de alerta de fuga) |
| HU-012 | Alerta de corte de servicio | `pages/consejos.html` |
| HU-013 | Sobrepaso de límite diario | `pages/consejos.html` |
| HU-015 | Comparativa con hogares similares | `pages/proyeccion.html` |
| HU-016 | Retos de ahorro | `pages/retos.html` |
| HU-018 | Ranking entre roommates | `pages/retos.html` |
| HU-019 | Consulta por voz | Botón flotante 🎤 (todas las pantallas) |
| HU-020 | Asistente en lenguaje simple | Respuestas del asistente por voz/texto |
| HU-021 | Modo accesible | Interruptor global en la barra superior |
| HU-023 | Reportes para asambleas | `pages/monitoreo.html` (imprimir/guardar PDF) |
| HU-024 | Difusión por WhatsApp | `pages/comunicados.html` |
| HU-025 | Registro de incidentes | `pages/incidencias.html` y `pages/comunicados.html` |
| HU-026 | Panel presupuestal y cuotas | `pages/monitoreo.html` |
| HU-027 | Roles de administración | `index.html` · panel líder → “Roles y accesos del grupo” |
| HU-028 | Metas de consumo | `pages/proyeccion.html` |
| HU-029 | Fugas menores / grifos | `pages/consejos.html` |
| HU-031 | Ahorro monetario acumulado | `pages/proyeccion.html` |
| HU-033 | Variaciones de presión | `pages/consejos.html` |
| HU-045 | Comparador de tarifas | `pages/consejos.html` (simulador de tarifa) |
| HU-014 | Historial de alertas de red | `pages/incidencias.html` |
