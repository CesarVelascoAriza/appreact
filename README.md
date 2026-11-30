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
2. Si pasa CI en el último commit de `develop` y hay cambios pendientes, se crea un PR de `develop` a `main`, sin integrarlo automáticamente. Si ya hay uno abierto, se reutiliza. Un cambio posterior en `develop` debe pasar CI antes de integrarse.
3. Si pasa CI en el último commit de `main`, se crea un GitHub Release con el tag `v<version>` usando `version` de `package.json`. Si el tag apunta a otro commit, se conserva sin modificar y no se publica un release para ese commit: cambia la versión antes de integrar. Si la publicación falló después de crear el tag, se puede reintentar el job. Un release manual existente para ese tag no se modifica.
4. Cuando se integra en `main` un PR de una rama `hotfix/**` del mismo repositorio, se crea un PR de `main` a `develop` si hay cambios pendientes. El PR no se integra automáticamente. Una sincronización sin cambios de archivos no vuelve a generar un PR de promoción.

Después de publicar un release, ya sea mediante CI o manualmente, se elimina el release anterior creado por este flujo y su tag. Los releases manuales y sus tags no se borran. La eliminación ocurre solo después de publicar el nuevo release; si hay más de un release automático anterior, el job falla sin eliminar ninguno para que se revise el estado. Los artefactos de Actions siguen teniendo su propia retención de siete días.

**Configuración necesaria en GitHub:**

- Publica el repositorio y crea las ramas `main` y `develop`. Los archivos de workflow deben estar presentes en la rama predeterminada para que funcione el evento de hotfix.
- En **Settings → Actions → General → Workflow permissions**, habilita que GitHub Actions cree pull requests. Configura protección de ramas y exige el check **Lint, pruebas y compilación**, además de las revisiones que desees, antes de integrar en `main` y `develop`.
- Los PR creados o actualizados con `GITHUB_TOKEN` pueden dejar sus workflows en espera de aprobación; una persona con permiso de escritura debe seleccionar **Approve workflows to run**. No se crean secretos de producción: CI genera contraseñas temporales para su instancia de prueba.
- El token de Actions debe poder escribir en el contenido del repositorio y las reglas de protección deben permitirle crear y eliminar tags. Los eventos creados por `GITHUB_TOKEN` no disparan normalmente otros workflows: por eso CI ejecuta la limpieza directamente y el workflow de releases cubre las publicaciones manuales.
- Los fallos se muestran en Actions y en los checks del PR; este flujo no configura notificaciones adicionales ni un ambiente QA externo.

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
        Build --> Release[Sube la version del de la aplicacion]
        Release --> Pruebas[realiza las pruebas ambiente de qa]
        Pruebas --Si --> Pasan[pasan las pruebas]
        Pruebas --No --> Trigger
    end
    %% Fase 3: Integración Continua Ambente PR
    subgraph CIPR ["3. Integración Continua Ambente PR"]
        Pasan --> VersionProd[crear pull request para rama main]
        VersionProd --> Ingtegracion[crea la integracion con la rama main]
        Ingtegracion --> Tag[Crear tag y publicar release]
        Tag --> Limpieza[Eliminar release automático anterior y su tag]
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