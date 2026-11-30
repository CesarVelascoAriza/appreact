import Link from "next/link";
import { login } from "@/app/actions";
import { AppShell } from "@/components/app-shell";
import { CategoryForm } from "@/components/category-form";
import { ProductForm } from "@/components/product-form";
import { SaleForm } from "@/components/sale-form";
import { currentUser } from "@/lib/auth";
import { canAccess, canCreateCategory, canCreateProduct, canCreateSale, getCategories, getMenu, getModuleData, getProductsForSale, isConfigured, modules, type Module, type PublicUser } from "@/lib/store";

function Login({ error }: { error?: string }) {
  return (
    <main className="login-screen">
      <div className="login-card">
        <div className="brand"><span className="brand-icon">◈</span><span>VentaBase<small>PANEL DE GESTIÓN</small></span></div>
        <h1>Bienvenido de nuevo</h1>
        <p className="subtitle">Ingresa a tu espacio de trabajo.</p>
        {!isConfigured() && <p className="error">Configura ADMIN_PASSWORD y SELLER_PASSWORD en .env.local y reinicia el servidor. Consulta el README.</p>}
        {isConfigured() && error === "credentials" && <p className="error" role="alert">Usuario o contraseña incorrectos.</p>}
        {isConfigured() && error === "config" && <p className="error" role="alert">La configuración de contraseñas no estaba disponible. Inténtalo de nuevo.</p>}
        <LoginForm />
        <p className="login-note">Usuarios de ejemplo: admin y vendedor. Los datos se almacenan temporalmente en memoria.</p>
      </div>
    </main>
  );
}

function LoginForm() {
  return (
    <form className="login-form" action={login}>
      <label>Usuario<input name="username" autoComplete="username" required /></label>
      <label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={1024} /></label>
      <button className="primary-button" type="submit">Iniciar sesión</button>
    </form>
  );
}

function ModuleContent({ module, user }: { module: Module; user: PublicUser }) {
  const info = modules.find((item) => item.id === module)!;
  if (module === "inicio") {
    return (
      <>
        <div className="eyebrow">Resumen general</div>
        <h1>Hola, {user.name}</h1>
        <p className="subtitle">Bienvenido a tu panel de gestión.</p>
        <div className="banner"><h2>Todo en un mismo lugar</h2><p>Consulta tus productos y ventas, y accede a las herramientas disponibles para tu rol.</p></div>
        <h2 className="section-heading">Tus módulos</h2>
        <div className="cards">
          {getMenu(user).filter((item) => item.id !== "inicio").map((item) => (
            <Link className="card" href={`/${item.id}`} key={item.id}>
              <span className="card-icon" aria-hidden="true">{item.icon}</span>
              <h3>{item.title}</h3><p>{item.description}</p><span className="card-arrow">Abrir módulo →</span>
            </Link>
          ))}
        </div>
      </>
    );
  }

  const rows = getModuleData(module);
  const headers = rows.length ? Object.keys(rows[0]) : [];
  return (
    <>
      <div className="eyebrow">Módulo de gestión</div>
      <h1>{info.title}</h1>
      <p className="subtitle">{info.description}</p>
      {module === "productos" && canCreateProduct(user) && <ProductForm categories={getCategories()} />}
      {module === "categorias" && canCreateCategory(user) && <CategoryForm />}
      {module === "ventas" && canCreateSale(user) && <SaleForm products={getProductsForSale()} />}
      <div className="panel">
        <div className="panel-header"><h2>{module === "productos" ? "Catálogo de productos" : module === "categorias" ? "Categorías disponibles" : module === "ventas" ? "Ventas registradas" : `${info.title} de ejemplo`}</h2><p>Información almacenada temporalmente en memoria.{module === "productos" && ` Productos en el catálogo: ${rows.length}.`}</p></div>
        <table>
          <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>{Object.values(row).map((value, cell) => <td key={cell}>{value}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

export async function Dashboard({ module, error }: { module: Module; error?: string }) {
  const user = await currentUser();
  if (!user) return <Login error={error} />;
  const info = modules.find((item) => item.id === module)!;
  return (
    <AppShell user={user} module={module} title={info.title} menu={getMenu(user)}>
      {canAccess(user, module) ? <ModuleContent module={module} user={user} /> : <><h1>Acceso denegado</h1><p className="subtitle">Tu usuario no tiene permiso para acceder a este módulo.</p></>}
    </AppShell>
  );
}
