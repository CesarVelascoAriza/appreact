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
## flujo des despligue automatico

### Implementación actual en GitHub Actions

El flujo implementado prepara **CI y un artefacto**, pero todavía no despliega a QA ni a producción. La aplicación usa memoria de proceso y no está lista para producción; antes de desplegarla hay que definir el destino y resolver sus limitaciones de persistencia y seguridad.

1. Los pushes a `main`, `develop`, `feature/**`, `bugfix/**` y `hotfix/**`, y los PR hacia `main` o `develop`, ejecutan lint, pruebas unitarias, compilación y Cypress en una instancia local aislada. Si todo pasa, Actions guarda durante siete días el artefacto `ventabase-build-<commit>-<intento>`. Incluye la compilación, `public`, manifiestos y configuración; no incluye `.env`, dependencias ni el caché de compilación y no funciona por sí solo sin instalar dependencias.
2. Si pasa CI en el último commit de `develop` y hay cambios pendientes, se crea desde ese commit una rama `release/vX.Y.Z`. El patch se incrementa sobre la versión estable más alta de `develop`, `main` y los tags existentes; se actualizan `package.json` y `package-lock.json`. Se abre un PR de esa rama a `main`. Solo se prepara una release a la vez: si ya hay un PR de release abierto, se espera a que se integre o cierre.
3. La publicación espera a que el PR de release esté abierto, tenga al menos una aprobación del commit actual, no tenga revisiones con cambios solicitados y pase el check **Lint, pruebas y compilación** del commit de integración. Cuando se cumplen esas condiciones, se crea el tag y GitHub Release para el commit aprobado de la rama `release/*`; el PR no se integra automáticamente. Espera a que aparezca el release antes de integrar el PR. Si el tag ya apunta a otro commit o el release existente es manual, se detiene sin modificarlos.
4. Cuando se integra en `main` un PR de una rama `hotfix/**` del mismo repositorio, se crea un PR de `main` a `develop` si hay cambios pendientes. El PR no se integra automáticamente. Una sincronización sin cambios de archivos no vuelve a generar un PR de promoción.

Después de publicar un release, ya sea mediante CI o manualmente, se elimina el release anterior creado por este flujo y su tag. Los releases manuales y sus tags no se borran. La eliminación ocurre solo después de publicar el nuevo release; si hay más de un release automático anterior, el job falla sin eliminar ninguno para que se revise el estado. Los artefactos de Actions siguen teniendo su propia retención de siete días.

**Configuración necesaria en GitHub:**

- Publica el repositorio y crea las ramas `main` y `develop`. Para instalar este cambio por primera vez, integra los workflows de `develop` en `main` mediante un PR inicial; hasta entonces no se prepara una release porque GitHub necesita el workflow de publicación en la rama predeterminada. Después, los PR de publicación serán de `release/*` a `main`.
- En **Settings → Actions → General → Workflow permissions**, habilita **Allow GitHub Actions to create and approve pull requests**. Configura protección de ramas y exige el check **Lint, pruebas y compilación** y las revisiones deseadas antes de integrar en `main` y `develop`.
- Los PR creados o actualizados con `GITHUB_TOKEN` pueden dejar sus workflows en espera de aprobación; una persona con permiso de escritura debe seleccionar **Approve workflows to run**. La aprobación del workflow es distinta de aprobar el PR. No se crean secretos de producción: CI genera contraseñas temporales para su instancia de prueba.
- Una vez aprobado el PR, espera a que finalice **Publicar release aprobada** y comprueba el nuevo release antes de integrar. Si el PR se modifica después de publicarlo, el tag no se mueve: cierra el PR y prepara una nueva release. Si es necesario reintentar la publicación, ejecuta manualmente **Publicar release aprobada** con el número del PR mientras siga abierto; las comprobaciones de aprobación y CI se repiten.
- Si activas **Automatically delete head branches**, protege primero `develop` y `main` para que GitHub no las elimine al integrar PR; la opción no borra retroactivamente ramas ya integradas.
- El token de Actions debe poder escribir en el contenido del repositorio y las reglas de protección deben permitirle crear y eliminar tags. Los eventos creados por `GITHUB_TOKEN` no disparan normalmente otros workflows: por eso CI ejecuta la limpieza directamente y el workflow de releases cubre las publicaciones manuales.
- Los fallos se muestran en Actions y en los checks del PR; este flujo no configura notificaciones adicionales ni un ambiente QA externo.

### Si no aparece la release

1. Revisa en **Actions** la última ejecución de `develop` y el job **Preparar release desde develop**. Si indica que falta el workflow en `main`, integra primero el PR inicial de `develop` a `main`.
2. Si GitHub impide crear el PR, habilita el permiso de Actions indicado arriba y selecciona **Re-run failed jobs**. Si ya se había creado la rama de release para ese mismo commit, el reintento la reutiliza.
3. En el PR de release, aprueba la ejecución de los workflows si GitHub lo solicita y espera a que pase **Lint, pruebas y compilación**. Aprueba después los cambios del PR y verifica el job **Publicar release aprobada** antes de integrarlo.

```mermaid
flowchart TD
    %% Fase 1: Desarrollo
    subgraph DEV ["1. Desarrollo y Control de Versiones"]
        Commit([Push / Pull Request feature/bugfix a develop]) --> Trigger[Disparar Pipeline CI/CD]
    end
    %% Fase 2: Integración Continua (CI)
    subgraph CI ["2. Integración Continua (CI)"]
        Trigger --> Lint[Análisis estático / Linter]
        Lint --> Tests{¿Pruebas unitarias<br>e integración pasan?}
        Tests -- No --> NotificarFallo[Notificar fallo al equipo]
        NotificarFallo --> FinError([Detener despliegue])
        
        Tests -- Sí --> Build[Construir aplicacion]
        Build --> Pruebas[Ejecutar pruebas automatizadas]
        Pruebas --Si --> Pasan[pasan las pruebas]
        Pruebas --No --> Trigger
    end
    %% Fase 3: Integración Continua Ambente PR
    subgraph CIPR ["3. Integración Continua Ambente PR"]
        Pasan --> RamaRelease[Crear rama release y aumentar patch desde develop]
        RamaRelease --> VersionProd[Crear PR release a main]
        VersionProd --> PruebasPR[Ejecutar CI del PR]
        PruebasPR --> Aprobacion[Aprobar el PR]
        Aprobacion --> Tag[Crear tag y publicar release]
        Tag --> Limpieza[Eliminar release automático anterior y su tag]
        Limpieza --> Ingtegracion[Integrar PR en main]
        PublicacionManual[Publicar release manual] --> Limpieza
    end
    %% Fase 4: Integración Continua Nivelacion ambiente Hotfix
    subgraph CIHTPR ["4. Integración Continua Nivelacion ambiente Hotfix "]
         CommitDEV([Push / Pull Request Hotfix a main]) --> TriggerDev[Disparar Pipeline CI/CD]
        
    end
    %% Fase 5: Integración Continua Dev (CI)
    subgraph CIDV ["5. Integración Continua Dev (CI)"]
        TriggerDev --> nivelar[crear pull request para rama dev]
        nivelar --> IngtegracionDev[crea la integracion de la rama main con la de develop]
        IngtegracionDev --> Merge[ Merge develop]
    end
    

```