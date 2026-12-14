# «La forma de las cadenas» y «Escribamos entonces»

Videoinstalación generativa y poesía colectiva de *Relatos al margen*,
para la presentación del Laboratorio *Cuerpo, relato y poesía*
(Biblioteca Nacional de Uruguay, jueves 10 de diciembre, 18:00).

- La obra: <https://relatosalmargen.org/obra> (dentro del sitio, con su encabezado; sin entrada en el menú)
- Pantalla de la sala, **con el sonido**: <https://relatosalmargen.org/sala> (la obra sola; la dirección anterior, `/obra?sala=1`, lleva ahí)
- Monitor, **sin sonido**: <https://relatosalmargen.org/monitor> (la obra y el muro «Escribamos entonces» con el QR)

### Cómo funciona hoy (ajustes posteriores al prompt)
- **Ciclo de 5 minutos** según el reloj del dispositivo (18:00, 18:05…), en cuatro momentos, todos con música:
  1. **Poema en lengua de señas** (0:00 – 2:07): la intérprete (video «Mi bandera Maxi», 126 s), sin distorsión.
  2. **«La forma de las cadenas»** (2:08 – 3:24): la voz, los versos en pantalla y, en el marco, una textura generativa. La intérprete no se ve.
  3. **Videos en lengua de señas del público** (desde 3:26): los aprobados, uno detrás de otro.
  4. **Versos escritos del público**: dichos con la voz más natural del dispositivo (en Edge, Valentina o Mateo de Uruguay).
  - Los momentos 3 y 4 comparten el final del ciclo: si hay versos escritos, los videos se cortan a las 4:10 para dejarles lugar. Lo que no entra en un ciclo (un video o un verso cortado incluido) sigue en el siguiente.
  - Los momentos 1 y 2 tienen hora fija: la sala y el monitor coinciden.
- Cada verso aparece en cursiva sobre la imagen y en imprenta debajo, con el título de lo que se está viendo.
- **Sonido encendido desde el inicio.** Si el navegador lo bloquea, empieza con el primer toque o tecla. Un botón chico lo apaga.
- **Sincronía**: en la pantalla con sonido, el texto (cursiva e imprenta) sigue a la grabación que se escucha, no al reloj. Cada verso tiene su inicio y su fin medidos sobre la voz (ventanas de 20 ms); la imprenta aparece 0,15 s antes, como un subtítulo, y la cursiva se completa cuando el verso termina de decirse.
- **Versos**: de 3 a 140 caracteres. **Videos**: hasta 15 segundos.

### Videos en lengua de señas
- Desde «Escribamos entonces», con la cámara del celular: hasta 15 segundos, sin sonido, en calidad baja (480 × 640, 24 cuadros por segundo): menos de 1 MB por video.
- **Moderación previa**: ningún video se ve hasta que se aprueba en **Panel → Videos**. Ahí se aprueba, se oculta o se elimina (eliminar libera espacio).
- Límites, para cuidar el sitio y la base (plan gratuito de Atlas, 512 MB):
  - 3 MB por video como máximo;
  - un video por minuto por persona y 15 cada 10 minutos por red;
  - hasta 60 videos esperando revisión;
  - 200 MB en total para videos.
  - Al llegar a un tope, la página avisa «Por ahora no estamos recibiendo más videos».
- La obra trae la lista de videos aprobados cada 30 s, y cada archivo queda en caché una hora.

---

## 1. Prompt mejorado

> Sos especialista en desarrollo web accesible, arte digital, literatura
> electrónica y poesía generativa. Desarrollá dentro del sitio «Relatos al
> margen» (React 19 + React Router, Express 5 + MongoDB, desplegado en Vercel
> como función serverless) dos piezas nuevas.
>
> **Sistema de diseño Borde, sin excepciones:**
> - tema claro único en estas dos páginas, aunque el sistema operativo esté en oscuro;
> - Archivo para títulos y Atkinson Hyperlegible Next para textos;
> - voseo, sin emojis ni signos de exclamación;
> - objetivos táctiles de 44 px como mínimo y foco visible;
> - contraste 4.5:1 en todo texto;
> - la letra manuscrita es solo decorativa: todo texto dibujado tiene su equivalente en texto real.
>
> El público llega escaneando un QR en la pared del museo, con su celular.
>
> **Insumos** (carpeta «Videoinstalación Generativa»):
> - el poema «La forma de las cadenas» (.odt, 24 versos);
> - la voz que lo lee (.m4a, AAC, 76 s), con la marca de inicio de cada verso tomada de `poema.json`;
> - el video de una intérprete en Lengua de Señas Uruguaya (LSU.mp4, H.264, 48 s);
> - cuatro pistas de música (Caribe Can Can, Hypnotic Bass Installation, Jolgorio, Subtropical);
> - la invitación, como referencia estética de cómo debe verse en pantalla.
>
> ### Pieza 1 · La obra (`/obra`)
>
> **Composición, como la invitación:**
> - «Relatos al margen» (h1, Archivo 800);
> - una regla fina violeta;
> - «Presentación del Laboratorio:» y «Cuerpo, relato y poesía»;
> - debajo, el escenario: el video en blanco y negro dentro de un marco con un rectángulo interior fino;
> - una línea de puntos braille arriba;
> - versos manuscritos en el margen izquierdo, que se montan sobre la imagen;
> - círculos violeta e índigo, dos anillos finos abajo a la derecha y un trazo violeta ondulado;
> - las manchas de degradado de marca en las esquinas.
>
> **Tres capas de programación creativa**, cargadas solo en esta ruta (división de código):
> 1. **hydra-synth** (hydra.cc) toma el video LSU como textura y lo distorsiona: desplazamientos, desgarros y ecos lentos, en blanco y negro con un leve tinte violeta. Sin inversiones ni destellos: menos de 3 cambios bruscos de luminancia por segundo (WCAG 2.3.1).
> 2. **p5.js** dibuja encima la línea braille, que escribe en braille español lo que se está diciendo; los versos en letra manuscrita (Caveat), que se trazan letra por letra; y los anillos que laten.
> 3. **El DOM** lleva los textos reales: títulos, el poema completo, el estado de la lectura y los controles.
>
> **Ciclo, según el reloj del dispositivo:**
> - Cada 3 minutos exactos (18:00:00, 18:03:00…) empieza la lectura: 76 s en los que la voz y la intérprete se ven y se oyen sin distorsión.
> - Durante la lectura el video original va en blanco y negro, sin la capa hydra; los versos manuscritos y el braille siguen las marcas de tiempo; la música baja.
> - El resto del ciclo el video se distorsiona y el margen muestra los versos colectivos más recientes.
> - El video LSU dura 48 s: arranca con la voz y, al terminar, queda en su último cuadro hasta que termina la lectura.
> - Quien llega en medio de una lectura entra en el punto exacto.
>
> **Sonido:**
> - La música (las cuatro pistas en secuencia, en bucle) suena siempre, pero solo en la pantalla de la sala (`?sala=1`).
> - En la sala (`?sala=1`) el sonido arranca solo. En la página `/obra` y en la portada empieza apagado: la persona lo enciende con «Sonido», porque los navegadores solo dejan sonar audio después de un gesto. Hasta entonces no se descarga ningún audio.
> - Controles en todos los modos: «Sonido» (botón con `aria-pressed`), «Volumen» (control deslizante) y «Pausar movimiento».
> - Los navegadores bloquean el sonido sin un gesto: si el inicio automático falla, aparece «Iniciar la obra con sonido».
> - Con Chrome en modo quiosco y `--autoplay-policy=no-user-gesture-required`, arranca solo.
>
> **Accesibilidad:**
> - botón «Pausar movimiento» (WCAG 2.2.2), que detiene hydra y p5;
> - con `prefers-reduced-motion`, arranca en pausa;
> - el poema completo como texto, en un desplegable «Leer el poema»;
> - un estado no intrusivo: «Lectura en curso» o «Próxima lectura a las 18:03»;
> - los lienzos, `aria-hidden`.
>
> **Estructura:**
> - sin la cabecera ni el pie del sitio;
> - un único enlace al final: «Escribamos entonces».
>
> **Modo sala (`/obra?sala=1`):**
> - pantalla completa sin desplazamiento: la obra a la izquierda y el muro de versos a la derecha;
> - el muro muestra el poema colectivo, con el último verso abajo;
> - un QR hacia `relatosalmargen.org/escribamos-entonces` con la dirección escrita;
> - se pide al sistema que no apague la pantalla (Wake Lock).
>
> ### Pieza 2 · «Escribamos entonces» (`/escribamos-entonces`)
>
> **La página solo dice:**
> - «Escribamos entonces» (h1);
> - «Poesía colectiva»;
> - «Esta poesía necesita de tus versos.», que es la etiqueta visible del cuadro de texto;
> - el contador («240 caracteres», que baja al escribir);
> - el botón «Enviar verso»;
> - al lado (debajo en el celular), «El poema, hasta ahora», con los versos en orden de llegada.
>
> **Versos:**
> - de 3 a 240 caracteres, en una sola línea y sin firma;
> - aparecen para todos en esta página, en el margen de la obra y en el muro de la sala;
> - Vercel no admite conexiones persistentes, así que «al instante» es una consulta cada 5 s, solo con la pestaña visible.
>
> **Moderación:**
> - sin enlaces, direcciones de correo ni cuentas (`@usuario`);
> - un filtro de insultos y de expresiones capacitistas que normaliza tildes, mayúsculas, letras repetidas y números usados como letras;
> - un verso cada 20 s por conexión (cookie anónima), más un tope por IP de 30 cada 10 minutos, porque en la sala todos comparten la red;
> - un campo trampa contra bots: el envío se descarta en silencio;
> - el panel `/panel/versos`, protegido por la clave del panel existente (no una clave en la URL), donde se ocultan y se vuelven a mostrar versos;
> - un verso oculto desaparece en todas las pantallas en la siguiente consulta.
>
> **Entrega:**
> - código con tests (servidor, componentes con axe, unidad de reloj y braille);
> - puesta en marcha para la sala;
> - verificación en producción en celular y en modo sala.

---

## 2. Puesta en marcha

### Sitio
No requiere configuración nueva: usa la misma base y el mismo despliegue.
Los archivos de la obra están en `client/public/instalacion/`:
- `lsu.mp4`;
- `voz.m4a`;
- `musica-1.mp3` a `musica-4.mp3`;
- el QR se genera en la página, con la dirección del sitio.

Para cambiar una pista, reemplazá el archivo con el mismo nombre.

### Pantalla de la sala
1. Una computadora con Chrome o Edge, conectada a internet y con la hora del sistema sincronizada (automática).
2. Abrí Edge en modo quiosco, con sonido sin gesto. Con Edge, la poesía colectiva usa las voces naturales de Microsoft (Valentina o Mateo, de Uruguay):

   ```powershell
   & "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk "https://relatosalmargen.org/sala" --edge-kiosk-type=fullscreen --autoplay-policy=no-user-gesture-required
   ```

   Con Chrome (la voz de la poesía colectiva suena menos natural):

   ```powershell
   & "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --autoplay-policy=no-user-gesture-required "https://relatosalmargen.org/sala"
   ```

   Sin esa opción, tocá «Iniciar la obra con sonido» una vez.
3. **Monitor** (otra computadora o la misma con una segunda pantalla), sin sonido:

   ```powershell
   & "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk "https://relatosalmargen.org/monitor" --edge-kiosk-type=fullscreen
   ```

   Las dos pantallas siguen el mismo reloj: conviene que ambas computadoras tengan la hora automática.
4. Para salir del modo quiosco: `Alt + F4`.
   - **Abrí las dos pantallas unos 5 minutos antes.** Con una conexión lenta, el video de la intérprete (6,9 MB) y la música tardan en descargarse la primera vez; después quedan guardados en el navegador.
5. El QR para la pared, que lleva a la obra en el celular, apunta a `https://relatosalmargen.org/obra`. Está listo para imprimir en la carpeta «Videoinstalación Generativa»: `QR pared - La forma de las cadenas.svg` (cualquier tamaño) y `.png`. Conviene imprimirlo de al menos 10 cm de lado, con la dirección escrita debajo.

### Moderación
1. Entrá al panel. En el menú, «Versos».
   - **Vaciar el poema** (para empezar de cero): oculta todos los versos visibles. No borra nada; cualquier verso se puede volver a mostrar.
2. «Ocultar» saca el verso de todas las pantallas en menos de 5 s. «Mostrar» lo devuelve.
3. Las palabras del filtro están en `server/src/utils/versos.js` (lista `PALABRAS_BLOQUEADAS`).

### Ajustes de tiempo
En `client/src/obra/poema.js`:
- `CICLO_S` (300);
- `DURACION_VOZ_S` (76);
- `DURACION_LSU_S` (126,1: el video de la intérprete; el momento de «La forma de las cadenas» dura eso);
- el inicio de cada verso.

---

## 3. Verificación
- Tests de servidor (`npm test -w server`) y de cliente (`npm test -w client`).
- Prueba en navegador real:
  - `/obra` en el ancho de un celular: encabezado del sitio, título, botón de sonido y la obra;
  - `/sala`: muro, QR y sonido;
  - `/escribamos-entonces`: enviar, rechazar un enlace, límite de 20 s.
- Un verso enviado aparece en el muro de la sala en la siguiente consulta, y al ocultarlo desaparece.
