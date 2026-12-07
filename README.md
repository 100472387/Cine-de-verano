# Cine de Verano

Aplicación web estática para organizar la cartelera, votar películas, gestionar
recomendaciones y una estantería personal.

## Estructura

    index.html                 Estructura y vistas de la interfaz
    styles.css                 Estilos de la aplicación
    script.js                  Punto de entrada: crea y conecta los módulos
    firebase-config.js         Inicialización y exportaciones de Firebase
    utils.js                   Utilidades compartidas de DOM, validación y red

    services/
      movie-data.js            Consulta y caché de datos de OMDb
      barcode-lookup.js        Búsqueda de productos por código de barras

    modules/
      app-constants.js         Constantes de producto y encuesta
      app-state.js             Único estado compartido de la aplicación
      auth-controller.js       Inicio/cierre de sesión y preparación de sesión
      navigation.js            Navegación entre vistas y menú lateral
      profile-store.js         Perfiles y caché de perfiles
      schedule.js              Cartelera, votos y sincronización con Firestore
      recommendations.js       Envío, recepción y presentación de recomendaciones
      randomizer.js            Aleatorizador de películas
      shelf*.js                Estantería, lector y previsualización de carátulas
      barcode-scanner.js       Cámara y lectura de códigos

    vendor/
      zxing.min.js             Dependencia local del lector de códigos

El archivo script.js debe mantenerse pequeño: solo ensambla dependencias e
inicia los módulos. La lógica nueva debe añadirse al módulo responsable de su
dominio, evitando variables globales y manejadores onclick en el HTML.

## Desarrollo

No requiere paso de compilación: abre el proyecto con un servidor estático.
Los archivos JavaScript usan módulos nativos del navegador, por lo que las
rutas de importación deben ser relativas al archivo que importa.
