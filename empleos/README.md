# Empleos JC

Buscador de ofertas de trabajo según el perfil HSE de JC, con alertas en el celular.

- **Buscador** (`scanner/`): corre en GitHub Actions cada 3 horas. Revisa empleos del Estado (convocatoriasdetrabajo.com y perutrabajos.com: SUNAFIL, OEFA, OSINERGMIN y demás), trabajando.pe y las páginas de empresas que agregues en Ajustes. Computrabajo, Bumeran, Indeed y LinkedIn bloquean lectores automáticos: la app trae accesos directos para revisarlas y activar sus alertas propias. Puntúa cada oferta por palabras clave y luego con IA (Groq y Gemini), la guarda en Supabase y avisa por Telegram y push.
- **App** (`web/` + `src/`): PWA para iPhone en https://juancnr25.github.io/Mirador-Satelital/empleos/ y APK para Android en Releases (`empleos-apk-latest`).

- **Ruta** (`src/ruta.js`, `src/banco.js`): metas con requisitos oficiales, expediente, brecha por oferta y banco de preguntas con repaso SM-2. Se guarda en la tabla `empleos_ruta`, que exige la clave de la app para leer y escribir.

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
