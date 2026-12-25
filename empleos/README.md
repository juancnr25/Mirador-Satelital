# Empleos JC

Buscador de ofertas de trabajo según el perfil HSE de JC, con alertas en el celular.

- **Buscador** (`scanner/`): corre en GitHub Actions varias veces al día. Lee empleos del Estado (convocatoriasdetrabajo.com y perutrabajos.com), trabajo.org, talent.com, trabajando.pe, las webs de OCA Global y Ransa, las páginas que agregues en Ajustes y los enlaces que le mandes al bot. Además hace dos búsquedas web con IA por corrida y solo acepta enlaces que el buscador web devolvió. Consulta el `robots.txt` de cada sitio y lo respeta: Computrabajo, Bumeran, Indeed y LinkedIn no permiten robots, por eso la app trae accesos directos y un botón para agregar avisos a mano.
  - `puntaje.mjs`: reglas de calce, lectura de plazos y detección de la carrera que pide el aviso. Lo comparten el buscador y la app.
  - `ia.mjs`: evaluación con Groq y Gemini, con espera cuando el plan gratuito limita. Lo que no alcanza turno queda para la siguiente búsqueda.
  - `pruebas.mjs`: pruebas sin red (`node pruebas.mjs`).
- **App** (`web/` + `src/`): PWA para iPhone en https://juancnr25.github.io/Mirador-Satelital/empleos/ y APK para Android en Releases (`empleos-apk-latest`).
  - `main.js` pantallas, `ofertas.js` reglas de la lista, `ui.js` íconos y manómetro, `agregar.js` ofertas a mano, `recordatorios.js` avisos del teléfono y "Compartir > Empleos JC".
  - El seguimiento de postulaciones se guarda en `empleos_ruta` con id `s:<oferta>`.
- **Ruta** (`src/ruta.js`, `src/banco.js`): metas con requisitos oficiales, expediente, brecha por oferta y banco de preguntas con repaso SM-2. Se guarda en `empleos_ruta`, que exige la clave de la app para leer y escribir.

En cada despliegue sube `VERSION_WEB` (`src/config.js`) y `CACHE` (`web/sw.js`).

## Secretos de GitHub (Settings › Secrets and variables › Actions)

| Secreto | Para qué |
| --- | --- |
| `EMPLEOS_KEYSTORE_PASS` | Firma del APK con la llave fija de `android-key/`. Sin esto no se compila. |
| `TELEGRAM_BOT_TOKEN` | Token del bot creado con @BotFather. Luego escribe `/start` al bot. |
| `GROQ_API_KEY` | IA del buscador (console.groq.com). |
| `GEMINI_API_KEY` | IA del buscador y respaldo (aistudio.google.com). |
| `VAPID_PRIVATE_KEY` | Notificaciones push de la PWA. |
| `TELEGRAM_CHAT_ID` | Opcional. El buscador lo detecta solo con tu `/start`. |

## Actualizaciones del APK sin desinstalar

Cada APK se firma con la misma llave (`android-key/empleos.p12`) y lleva un `versionCode` mayor (número de ejecución del workflow). La app consulta la última versión en Releases al abrirse y cada 6 horas; si hay una nueva, muestra **Actualizar**, descarga el APK y Android lo instala encima conservando los datos.

## Probar el buscador sin guardar ni avisar

Actions › Buscar empleos › Run workflow › marca "Solo probar".
