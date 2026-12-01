# VentaBase

Aplicación inicial de ventas con Next.js: inicio de sesión, menú por rol y módulos de productos, categorías, ventas, usuarios y permisos.

## Iniciar

1. Crea un archivo `.env.local` en la raíz y establece dos contraseñas propias:

   ```dotenv
   ADMIN_PASSWORD=elige-una-contrasena-para-admin
   SELLER_PASSWORD=elige-una-contrasena-para-vendedor
   ```

2. Ejecuta `npm run dev` y abre <http://localhost:3000>. Si modificas las contraseñas, reinicia el servidor.
3. Entra con el usuario `admin` o `vendedor` y la contraseña correspondiente.

El administrador puede consultar todos los módulos y crear productos y categorías. El vendedor puede acceder a Inicio, Productos, Categorías y Ventas, consultar el catálogo y registrar ventas. Solo el vendedor puede registrar ventas. El menú y el backend comprueban los permisos. Aún no se pueden editar ni eliminar datos.

Al crear un producto, se solicitan nombre, una categoría existente del desplegable, precio en pesos colombianos (COP) e inventario en unidades enteras. Las categorías se crean en el módulo Categorías y no admiten nombres duplicados. El precio admite hasta dos decimales y puede ser cero; el inventario no puede ser negativo. Los productos y categorías creados desaparecen al reiniciar el servidor.

El catálogo muestra el total de productos registrados, tanto para administradores como para vendedores.

En Ventas, el vendedor puede agregar varios productos y cantidades. Al confirmar, el servidor calcula el total con los precios actuales, valida que todos los productos tengan inventario suficiente y descuenta las unidades. Si alguna línea no es válida, no se registra la venta ni se descuenta inventario. Las ventas también son temporales; las filas marcadas como «Ejemplo» son datos iniciales.

En celulares y tabletas, abre los módulos con el botón de menú en la barra superior. En pantallas grandes el menú permanece visible.

## Pruebas con Cypress

Con las contraseñas configuradas como se indicó arriba, inicia el servidor con `npm run dev`. En otra terminal ejecuta `npm run test:e2e` para probar acceso, permisos, catálogo, ventas e interfaz adaptable. Para abrir la interfaz de Cypress, usa `npm run test:e2e:open`.

La ejecución automática usa Firefox, que debe estar instalado. Si npm bloqueó la instalación del ejecutable de Cypress, ejecuta `npx cypress install`. Cypress usa las contraseñas de las mismas variables de entorno que Next.js; el servidor debe ejecutarse con esos mismos valores. Si utilizas otra URL, configura `CYPRESS_BASE_URL` antes de ejecutar Cypress. Las pruebas crean categorías, productos y ventas de prueba en la memoria del servidor: usa una instancia de pruebas aislada, no una instancia con datos que debas conservar.

Para ejecutar las pruebas de validación de productos y ventas, usa `npm run test:unit`.

## Backend y limitaciones

`GET /api/menu` devuelve el menú autorizado. `GET /api/productos`, `/api/categorias`, `/api/ventas`, `/api/usuarios` y `/api/permisos` requieren sesión y permiso para el módulo: responden 401 sin sesión y 403 sin permiso.

Los usuarios, las sesiones y los datos de ejemplo son temporales y están en memoria del proceso. Las sesiones desaparecen al reiniciar y no se comparten entre procesos o instancias. Esta es una base local de demostración, no una solución de autenticación lista para producción: antes de publicarla se necesitan almacenamiento persistente, controles contra intentos de acceso, gestión de usuarios y credenciales, y una revisión de seguridad.

## Requerimientos

Los requerimientos y las historias de usuario del alcance actual están en [REQUERIMIENTOS.md](./REQUERIMIENTOS.md). Los diagramas siguientes son ilustrativos y no describen completamente la implementación actual.

```mermaid
requirementDiagram

    functionalRequirement HU_01_Login {
        id: "HU-01"
        text: "Como usuario, quiero iniciar sesión para acceder a mi perfil."
        risk: high
        verifymethod: demonstration
    }

    requirement CA_01_Credenciales {
        id: "CA-01.1"
        text: "Dado correo y clave válidos, cuando ingrese, entonces redirige al dashboard."
        risk: medium
        verifymethod: test
    }

    requirement CA_02_Error {
        id: "CA-01.2"
        text: "Dado clave inválida, cuando intente entrar, muestra mensaje de error."
        risk: low
        verifymethod: test
    }

    element test_e2e_login {
        type: "Prueba Automatizada"
        docref: "cypress/e2e/inciarsesion.cy.js"
    }

    HU_01_Login - contains -> CA_01_Credenciales
    HU_01_Login - contains -> CA_02_Error
    test_e2e_login - verifies -> CA_01_Credenciales

```

## Diagrama de clases

```mermaid
classDiagram
    class Usuario {
        +UUID id
        +String correo
        -String passwordHash
        +iniciarSesion(correo, clave) bool
        +cerrarSesion() void
    }

    class Pedido {
        +int numeroOrden
        +Date fecha
        +float total
        +calcularTotal() float
    }

    class ServicioAuth {
        <<service>>
        +generarToken(Usuario u) String
        +validarToken(String token) bool
    }

    Usuario "1" --> "0..*" Pedido : realiza
    ServicioAuth ..> Usuario : autentica


```
## Flujo de release

### Implementación actual en GitHub Actions

El flujo implementado prepara **CI y un artefacto**, pero todavía no despliega a QA ni a producción. La aplicación usa memoria de proceso y no está lista para producción; antes de desplegarla hay que definir el destino y resolver sus limitaciones de persistencia y seguridad.

1. Los pushes a `main`, `develop`, `feature/**`, `bugfix/**` y `hotfix/**`, y los PR hacia `main` o `develop`, ejecutan lint, pruebas unitarias, compilación y Cypress. El artefacto `ventabase-build-<commit>-<intento>` se conserva siete días; no incluye dependencias ni secretos.
2. Integra los PR de `feature/**` y `bugfix/**` en `develop`. Si CI pasa en el último commit y hay cambios pendientes, se crea `release/vX.Y.Z` desde ese commit y un PR a `main`, incrementando el patch de `package.json` y `package-lock.json`. Solo se prepara una release a la vez. No se crea un tag ni un GitHub Release en esta etapa.
3. Al crear el nuevo PR se elimina la rama release integrada más reciente, solo si aún apunta al commit integrado y no tiene otros PR abiertos. No se eliminan tags ni GitHub Releases. Si la rama cambió o está protegida, la limpieza falla sin borrarla.
4. Aprobar e integrar el PR de release en `main` expresa la decisión de pasar a producción. Una vez que CI pasa en ese commit de `main`, se crea el tag `vX.Y.Z` apuntando al commit integrado. No se crea un GitHub Release ni se despliega a un servidor. Si el tag ya apunta a otro commit, el proceso falla sin modificarlo.
5. Después del tag, se integra ese commit de `main` automáticamente en `develop` y se inicia su CI explícitamente. Si hubo cambios nuevos en `develop`, se conservarán y podrán generar la siguiente release. Los conflictos o rechazos de protección detienen la sincronización y requieren resolución manual. Un PR `hotfix/**` integrado en `main` sigue creando un PR de sincronización para revisión.

**Configuración necesaria en GitHub:**

- Instala estos cambios primero en la rama predeterminada `main` y sincronízalos inicialmente a `develop`; los workflows de preparación se ejecutan desde `develop`.
- En **Settings → Actions → General → Workflow permissions**, habilita **Allow GitHub Actions to create and approve pull requests**. Protege `main` y exige **Lint, pruebas y compilación** y las revisiones deseadas antes de integrar. Configura las reglas de `develop` para permitir al token de Actions el push de sincronización y las reglas de tags y ramas para permitir su creación y limpieza.
- Los PR creados o actualizados con `GITHUB_TOKEN` pueden dejar sus workflows en espera de aprobación; una persona con permiso de escritura debe seleccionar **Approve workflows to run**. La aprobación del workflow es distinta de aprobar el PR. No se crean secretos de producción: CI genera contraseñas temporales para su instancia de prueba.
- Si activas **Automatically delete head branches**, protege primero `develop` y `main` para que GitHub no las elimine al integrar PR; la opción no borra retroactivamente ramas ya integradas.
- Los pushes de `GITHUB_TOKEN` no activan CI normalmente: la sincronización inicia `workflow_dispatch` en `develop`, por lo que Actions necesita permiso de escritura en Actions.
- Los fallos se muestran en Actions y en los checks del PR; este flujo no configura notificaciones adicionales ni un ambiente QA externo.

### Si no aparece la release

1. Revisa en **Actions** la última ejecución de `develop` y el job **Preparar release desde develop**. Si indica que falta el workflow en `main`, integra primero el PR inicial de `develop` a `main`.
2. Si GitHub impide crear el PR, habilita el permiso de Actions indicado arriba y selecciona **Re-run failed jobs**. Si ya se había creado la rama de release para ese mismo commit, el reintento la reutiliza.
3. En el PR, autoriza los workflows si GitHub lo solicita y espera a que pase CI antes de integrarlo. Después revisa CI de `main` y **Marcar producción y sincronizar develop**.
4. Si falla la sincronización, resuelve los conflictos o permisos y reejecuta el workflow fallido. Un tag existente en otro commit requiere revisión manual y nunca se mueve automáticamente.

```mermaid
flowchart LR
    Feature[feature / bugfix] --> Develop[PR e integración en develop]
    Develop --> CI[CI de develop]
    CI --> Release[Rama release y PR a main]
    Release --> Cleanup[Eliminar rama release anterior integrada]
    Release --> Review[Revisión y CI del PR]
    Review --> Merge[Integrar en main para producción]
    Merge --> MainCI[CI de main]
    MainCI --> Tag[Crear tag de producción]
    Tag --> Sync[Sincronizar develop y ejecutar CI]
```