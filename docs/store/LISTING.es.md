# Store listing, Spanish (es)

Translation of the summary and description in [LISTING.md](LISTING.md). Keep both in step, and never claim more
than the code does. Draft awaiting native review, like the Spanish interface.

## Summary
<!-- Chrome: from the package (extDesc in public/_locales/es/messages.json), not editable in the dashboard. AMO: paste. -->
Sustituye los datos personales de tus mensajes de chat con IA por marcadores antes de enviarlos. Local, sin cuenta ni servidor.

## Description
PII Airlock sustituye los datos personales de tus mensajes de chat con IA por marcadores antes de enviarlos y luego muestra la respuesta del chat con tus valores reales. Todo funciona en tu navegador. Sin cuenta, sin servidor y sin estadísticas de uso.

Qué detecta
- Correos electrónicos, números de teléfono, números de tarjeta, IBAN, direcciones IP y de criptomonedas.
- Números de identidad, fiscales y de empresa de Suiza, Francia, Alemania, Italia, España, Reino Unido y Estados Unidos, comprobados con su dígito de control, cuando lo tengan.
- Secretos: claves de API, tokens, claves privadas y contraseñas en líneas de configuración y enlaces.
- Nombres, también en tablas y formularios pegados, y en nombres de archivo.
- Valores introducidos para eludir una comprobación: «nombre [at] ejemplo [dot] com», caracteres ocultos o parecidos, letras separadas por espacios.

Cómo funciona
- Escribe o pega un mensaje. Una pequeña etiqueta junto al cuadro de texto muestra lo que se va a sustituir.
- Pulsa Intro o el botón de enviar. Cada valor se convierte en un marcador como <EMAIL_ADDRESS_482913>. Un nombre encontrado una vez se sustituye en todo el mensaje, y el mismo valor conserva el mismo marcador durante el día, en todas las pestañas.
- La respuesta del chat se muestra con tus valores reales, solo en tu pantalla.
- Si la comprobación falla por cualquier motivo, el mensaje no se envía. Puedes editarlo o enviarlo expresamente sin comprobar.

Funciona en
Los sitios de chat con IA más populares. La lista completa de sitios compatibles se mantiene actualizada en la página del proyecto (enlace en esta ficha). No se modifica ningún otro sitio.

Modos
- Auto (predeterminado): sustituye los datos personales sin preguntar.
- Revisar: muestra lo que se va a sustituir antes de enviar.
- Desactivado, desactivado para un sitio y una pausa de 1 hora.
- Listas «No sustituir nunca» y «Sustituir siempre», y ajustes por tipo de dato.

Opcional: mejor detección de nombres
Actívala en Ajustes para descargar un modelo que funciona en tu dispositivo (unos 181 MB, una sola vez, de una versión fijada de Hugging Face, con suma de comprobación verificada). Es multilingüe y encuentra nombres que una lista pasaría por alto. Analiza tu texto mientras haces una pausa al escribir, y el envío espera su respuesta. Se libera de la memoria tras 10 minutos sin uso. Tu texto nunca forma parte de esa descarga.

Privacidad
- La extensión no envía tu texto a ninguna parte. El sitio de chat solo recibe el mensaje con marcadores.
- La relación entre marcadores y valores reales se guarda en memoria para la pestaña y se borra al cerrar el navegador. Nunca se escribe en el disco.
- Permisos: storage, los sitios de chat compatibles y, en Chrome y Edge, también scripting (para proteger las pestañas de chat ya abiertas al instalar o actualizar) y offscreen (para ejecutar el modelo opcional fuera de la página).

Límites
La detección reduce el riesgo, pero no puede garantizar que se encuentre todo. Los archivos adjuntos, las imágenes, la entrada de voz y las capturas de pantalla no se comprueban.

Idiomas de la interfaz: inglés, francés, alemán, español, italiano.

## Firefox: "Works on" paragraph
On AMO, replace the "Funciona en" paragraph above with:

Funciona en
ChatGPT, Claude, Gemini, Microsoft Copilot (también en Microsoft 365), Perplexity, Poe, Le Chat de Mistral y Euria de Infomaniak (también en kSuite). No se modifica ningún otro sitio.
