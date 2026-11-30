# Requerimientos e historias de usuario — VentaBase

## 1. Objetivo y alcance

VentaBase es una aplicación de demostración para consultar productos y registrar ventas que descuentan el inventario. Incluye inicio de sesión, navegación según el rol y datos temporales en memoria.

Este documento describe el **alcance actual** de la aplicación. Las funcionalidades pendientes al final son propuestas, no funciones implementadas.

## 2. Roles y permisos

| Funcionalidad | Administrador | Vendedor |
|---|---|---|
| Iniciar y cerrar sesión | Sí | Sí |
| Consultar productos, categorías y ventas | Sí | Sí |
| Crear productos y categorías | Sí | No |
| Registrar ventas | No | Sí |
| Consultar usuarios y permisos | Sí | No |
| Crear o modificar usuarios y permisos | No disponible | No disponible |

## 3. Requerimientos funcionales

| ID | Requerimiento |
|---|---|
| RF-01 | El sistema debe permitir iniciar sesión con nombre de usuario y contraseña configurados. |
| RF-02 | El sistema debe permitir cerrar sesión e invalidar la sesión actual. |
| RF-03 | El menú debe mostrar únicamente los módulos disponibles para el rol autenticado. |
| RF-04 | El servidor debe comprobar la sesión y los permisos al consultar módulos y ejecutar acciones. |
| RF-05 | Ambos roles deben poder consultar el catálogo, sus categorías y las ventas registradas. |
| RF-06 | El administrador debe poder crear categorías con nombre obligatorio y sin duplicados, sin distinguir mayúsculas de minúsculas. |
| RF-07 | El administrador debe poder crear productos indicando nombre, categoría existente, precio en COP e inventario. |
| RF-08 | El formulario de productos debe ofrecer las categorías existentes en una lista desplegable. |
| RF-09 | El vendedor debe poder registrar una venta con uno o varios productos y cantidades. |
| RF-10 | El sistema debe calcular el total usando los precios del servidor y descontar el inventario solo si toda la venta es válida. |
| RF-11 | El administrador debe poder consultar los usuarios de ejemplo y los permisos asignados a cada rol. |
| RF-12 | En celulares y tabletas, el usuario debe poder abrir y cerrar el menú mediante un botón. |

## 4. Reglas de negocio y restricciones

- **RN-01.** Los usuarios de ejemplo son `admin` y `vendedor`; sus contraseñas se configuran mediante variables de entorno.
- **RN-02.** El nombre del producto es obligatorio y admite hasta 100 caracteres. La categoría debe existir.
- **RN-03.** El precio puede ser cero, admite hasta dos decimales y no puede superar 999.999.999 COP.
- **RN-04.** El inventario debe ser entero, entre 0 y 1.000.000 unidades.
- **RN-05.** El nombre de la categoría, sin espacios iniciales ni finales, debe tener entre 1 y 60 caracteres. No se permiten nombres duplicados ignorando mayúsculas y minúsculas.
- **RN-06.** Una venta admite entre 1 y 100 líneas. Cada cantidad debe ser un entero positivo y la cantidad total por producto no puede superar 1.000.000 unidades.
- **RN-07.** Si un producto aparece varias veces en la venta, sus cantidades se suman para validar el inventario.
- **RN-08.** Si falta inventario, un producto no existe o alguna línea es inválida, no se registra la venta ni se descuenta inventario.
- **RN-09.** La venta se registra con cliente «Cliente general», fecha, vendedor, productos, cantidades y total. Las ventas de ejemplo iniciales están identificadas como tales.
- **RN-10.** Los datos y las sesiones se guardan en memoria del proceso; se pierden al reiniciar y no se comparten entre instancias.

## 5. Requerimientos no funcionales

| ID | Requerimiento o restricción |
|---|---|
| RNF-01 | La interfaz debe adaptarse a escritorio, tabletas y celulares, manteniendo utilizables el menú y los formularios. |
| RNF-02 | Las contraseñas no deben almacenarse en texto plano en el almacén de usuarios en memoria. |
| RNF-03 | Las consultas de la API deben responder 401 sin sesión, 403 sin permiso y 404 para recursos inexistentes cuando hay sesión. |
| RNF-04 | La sesión debe usar una cookie `HttpOnly`, con atributo `Secure` en producción, y expirar después de ocho horas. |
| RNF-05 | El backend se ejecuta en Next.js y el almacenamiento actual es en memoria; esta solución es únicamente de demostración local. |
| RNF-06 | Los permisos del menú y de la API deben poder verificarse mediante las pruebas Cypress existentes. |

## 6. Historias de usuario

### HU-01 — Iniciar sesión

**Como** usuario, **quiero** iniciar sesión con mi usuario y contraseña **para** acceder a los módulos autorizados.

**Criterios de aceptación**

1. Dadas credenciales válidas configuradas, al iniciar sesión se muestra el panel del usuario.
2. Dadas credenciales incorrectas, se muestra un error y no se inicia sesión.
3. Si faltan las contraseñas requeridas en la configuración, se informa que deben configurarse.

**Requerimientos:** RF-01, RF-04. **Prioridad:** alta.

### HU-02 — Cerrar sesión

**Como** usuario autenticado, **quiero** cerrar sesión **para** terminar mi acceso.

**Criterios de aceptación**

1. Al seleccionar «Cerrar sesión», se invalida la sesión y se muestra el formulario de acceso.
2. Después de cerrar sesión, una consulta a la API protegida responde 401.

**Requerimientos:** RF-02, RF-04. **Prioridad:** alta.

### HU-03 — Navegar según permisos

**Como** usuario autenticado, **quiero** ver los módulos de mi rol **para** acceder a las funciones permitidas.

**Criterios de aceptación**

1. El administrador ve Inicio, Productos, Categorías, Ventas, Usuarios y Permisos.
2. El vendedor ve Inicio, Productos, Categorías y Ventas.
3. Si el vendedor intenta consultar Usuarios o Permisos directamente, el servidor rechaza el acceso; la API responde 403.

**Requerimientos:** RF-03, RF-04. **Prioridad:** alta.

### HU-04 — Consultar productos y categorías

**Como** administrador o vendedor, **quiero** consultar productos y categorías **para** conocer el catálogo disponible.

**Criterios de aceptación**

1. Productos muestra nombre, categoría, precio e inventario.
2. Categorías muestra los nombres disponibles.
3. Un producto o categoría creados se muestran en sus respectivas listas mientras el servidor mantiene los datos en memoria.

**Requerimientos:** RF-05. **Prioridad:** alta.

### HU-05 — Crear categorías

**Como** administrador, **quiero** crear categorías **para** organizar los productos.

**Criterios de aceptación**

1. Al registrar un nombre válido y no duplicado, la categoría aparece en la lista y puede seleccionarse al crear un producto.
2. Un nombre vacío, mayor de 60 caracteres o duplicado se rechaza con un mensaje.
3. El vendedor puede consultar categorías, pero no puede crearlas; el servidor también comprueba este permiso.

**Requerimientos:** RF-04, RF-06, RF-08. **Prioridad:** alta.

### HU-06 — Crear productos

**Como** administrador, **quiero** crear productos con categoría, precio e inventario **para** incorporarlos al catálogo.

**Criterios de aceptación**

1. El formulario permite seleccionar una categoría existente y registrar nombre, precio en COP e inventario.
2. Con datos válidos, el producto aparece en el catálogo.
3. Se rechazan categorías inexistentes, nombres vacíos y precios o inventarios fuera de las reglas RN-02 a RN-04.
4. El vendedor no puede crear productos; el servidor también comprueba este permiso.

**Requerimientos:** RF-04, RF-07, RF-08. **Prioridad:** alta.

### HU-07 — Registrar una venta y descontar inventario

**Como** vendedor, **quiero** registrar una venta de uno o varios productos **para** actualizar el inventario.

**Criterios de aceptación**

1. El vendedor puede seleccionar productos y cantidades enteras positivas.
2. Al confirmar una venta válida, se registra con su detalle y total y se descuentan las cantidades vendidas.
3. El total se calcula en el servidor con los precios vigentes, no con un importe enviado por el cliente.
4. Si no hay inventario suficiente para alguna línea, se informa el error y no se registra ni se descuenta ninguna línea.
5. Si un producto se repite, se suma su cantidad antes de comprobar el inventario.
6. El administrador puede consultar ventas, pero no registrarlas; el servidor también comprueba este permiso.

**Requerimientos:** RF-04, RF-09, RF-10. **Prioridad:** alta.

### HU-08 — Consultar ventas

**Como** administrador o vendedor, **quiero** consultar las ventas registradas **para** revisar su detalle y total.

**Criterios de aceptación**

1. La lista muestra referencia, cliente, fecha, productos, vendedor y total.
2. Una venta nueva aparece en la lista con los productos y cantidades registrados.
3. Los registros de ejemplo se distinguen de las ventas registradas.

**Requerimientos:** RF-05. **Prioridad:** media.

### HU-09 — Consultar usuarios y permisos

**Como** administrador, **quiero** consultar los usuarios de ejemplo y los módulos permitidos por rol **para** conocer la configuración de acceso.

**Criterios de aceptación**

1. Usuarios muestra nombre, usuario y rol, sin mostrar contraseñas.
2. Permisos muestra los módulos asignados a cada rol.
3. El vendedor no puede consultar estos módulos.

**Requerimientos:** RF-04, RF-11. **Prioridad:** media.

### HU-10 — Usar el menú en dispositivos móviles

**Como** usuario en un celular o tableta, **quiero** abrir y cerrar el menú con un botón **para** disponer de más espacio en los formularios.

**Criterios de aceptación**

1. En pantallas de hasta 1024 px aparece el botón para abrir el menú; en pantallas mayores el menú permanece visible.
2. El menú puede cerrarse con su botón, con Escape o seleccionando un módulo.
3. Los formularios se adaptan al espacio disponible sin desbordarse horizontalmente.

**Requerimientos:** RF-12, RNF-01. **Prioridad:** media.

## 7. Validación disponible

- [Pruebas Cypress del menú y permisos](./cypress/e2e/menu-api.cy.js): consultas sin sesión, acceso por rol y recurso inexistente.
- [Pruebas Cypress de sesión](./cypress/e2e/inciarsesion.cy.js): credenciales incorrectas, acceso y cierre de sesión (HU-01 y HU-02).
- [Pruebas Cypress de catálogo](./cypress/e2e/catalogo.cy.js): creación y consulta de productos y categorías, usuarios y permisos, y rechazo de acciones no autorizadas en el servidor (HU-04 a HU-06 y HU-09).
- [Pruebas Cypress de ventas](./cypress/e2e/ventas.cy.js): ventas con varios productos, rechazo sin descuentos ante inventario insuficiente y rechazo de ventas del administrador (HU-07 y HU-08).
- [Pruebas Cypress de navegación](./cypress/e2e/navegacion.cy.js): menú y formularios en pantallas móviles y de escritorio (HU-10).
- [Pruebas de validación de productos](./tests/product-validation.test.mjs): datos de producto y categoría.
- [Pruebas de ventas](./tests/sales.test.mjs): cálculos, líneas repetidas y rechazos por cantidades, inventario o importe.

Estas pruebas no cubren todos los criterios de aceptación anteriores. Las instrucciones para ejecutarlas están en el [README](./README.md).

## 8. Pendiente / fuera del alcance actual

- Crear, editar o eliminar usuarios; asignar o modificar roles y permisos desde la aplicación.
- Editar o eliminar productos y categorías; anular ventas.
- Guardar datos de forma persistente y compartirlos entre instancias.
- Gestionar clientes reales, pagos, facturación e impuestos.
- Preparar autenticación y seguridad para producción, incluidos controles contra intentos de acceso.

La prioridad, el alcance y las reglas de las funcionalidades pendientes deben acordarse antes de implementarlas.
