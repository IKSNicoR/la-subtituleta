# La Subtituleta v0.6.8 — Windows y macOS

Menos retoques en el timeline: subtítulos con más aire para leer, frases mejor agrupadas y nombres que permanecen unidos.

## Qué mejora desde la v0.6.5

- **Más tiempo para leer.** Cuando hay una pausa, el subtítulo puede quedarse hasta ocho cuadros más en pantalla. La extensión limita ese tiempo por el siguiente caption, los cortes del montaje y el final de la secuencia. Si la voz sigue de corrido, no se superpone con el texto siguiente.
- **Menos palabras sueltas.** Mejora la distribución para evitar captions mínimos generados por finales de frase poco útiles o cortes que caen dentro de una palabra.
- **Nombres unidos.** La detección local protege grupos de nombres y apellidos para mantenerlos juntos entre líneas y captions. Es conservadora y depende de cómo los haya escrito el motor; no garantiza identificar todos los nombres propios.
- **Frases mejor agrupadas.** El objetivo de palabras por línea admite un pequeño margen en captions de una línea para completar una idea, y evita terminar con artículos o preposiciones cuando puede redistribuir el texto.
- **Mejor limpieza en inglés.** Quitar puntuación conserva los apóstrofes de contracciones y posesivos.
- **El mismo criterio al reformatear.** Las mejoras se aplican tanto al primer subtitulado como a Reflow Lines, sin una nueva transcripción para reformatear.
- **JSON más trazable.** Registra ajustes de lectura y agrupación sin reemplazar los tiempos originales de las palabras.

No se suman servicios ni APIs nuevas. Se conservan las claves y la biblioteca local al actualizar.

## Actualizar

Descargá el ZIP de tu sistema, cerrá Premiere y seguí las instrucciones incluidas. En Configuración debe aparecer **versión 0.6.8**.

## Gracias

Gracias a **Juan Gonto** por sus pruebas y su feedback sobre subtítulos en inglés y tiempos de lectura, y a **Ale Ulloa** por sus aportes sobre la agrupación de frases.

## Validación

101 pruebas automáticas de Windows y 108 de macOS aprobadas. Las pruebas automatizadas de macOS se ejecutaron desde Windows; no sustituyen la validación en un Mac real. El reporte general de desfase de algunos usuarios sigue bajo investigación: esta versión no aplica un corrimiento global del audio.
