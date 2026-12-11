# Plantillas disponibles y controles de paneles

El usuario autoriza ejecutar las mejoras. Confirma que «Por defecto» usa la plantilla incluida del plugin; las personalizadas se habilitan por función y se eligen desde los paneles.

- Los ajustes generales contienen siete listas: visualización de ítems/anotaciones y cinco clases de salida. Permiten añadir y quitar archivos de la carpeta de plantillas; cada entrada muestra la ruta completa dentro de la bóveda. Las rutas guardadas siguen siendo relativas a esa carpeta, como las claves del motor. Se migran las antiguas elecciones individuales a listas de una entrada; una lista explícita vacía prevalece sobre ajustes antiguos.
- Los selectores de panel muestran solo plantillas habilitadas para su función y existentes, con el nombre de archivo visible y la ruta como valor y ayuda para distinguir nombres iguales. Siempre se conserva «Por defecto» y las cinco opciones incluidas de enlaces. Quitar o borrar una plantilla activa devuelve esa función actual y persistida a la incluida. Las rutas físicas exactas, incluidos sus espacios iniciales, prevalecen sobre los alias de Nunjucks. Los eventos de archivos actualizan listas y paneles. Cambiar ajustes no guarda filtros de otras vistas.
- «Formato de fila» desaparece de ajustes generales. En Ítems ofrece únicamente los seis formatos incluidos. Se conserva una elección antigua incluida y se descartan formatos personalizados de fila.
- Colecciones añade un botón discreto para desplegar/plegar todas sus ramas sin cambiar filtros ni selección. El botón del menú de seleccionados se llama «Limpiar».
- El selector de visualización pasa a la barra de orden y agrupación, al final y alineado a la derecha.
- El Explorador mantiene su selector dentro del modal para respetar su foco. Su anchura queda limitada al contenido del modal y los nombres largos usan puntos suspensivos. La biblioteca completa es recorrible mediante una lista virtual de filas fijas de 28 px, sin corte de 200 entradas; búsqueda y selección usan todas las coincidencias.

No se alteran API local, salida dorada, bibliotecas personales, dependencias ni publicación. Los datos de prueba son sintéticos. La comprobación geométrica aislada no certifica integración real en Obsidian.
