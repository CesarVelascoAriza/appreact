import "server-only";
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { ProductInput } from "@/lib/product-validation";
import { formatCOP, prepareSale, type SaleItem, type SaleProduct } from "@/lib/sales";

export type Module = "inicio" | "productos" | "categorias" | "ventas" | "usuarios" | "permisos";
export type Role = "administrador" | "vendedor";

export const modules: { id: Module; title: string; description: string; icon: string }[] = [
  { id: "inicio", title: "Inicio", description: "Tu espacio de trabajo.", icon: "⌂" },
  { id: "productos", title: "Productos", description: "Consulta el catálogo de productos.", icon: "▦" },
  { id: "categorias", title: "Categorías", description: "Consulta las categorías del catálogo.", icon: "▧" },
  { id: "ventas", title: "Ventas", description: "Revisa las ventas registradas.", icon: "▤" },
  { id: "usuarios", title: "Usuarios", description: "Consulta los usuarios del sistema.", icon: "♙" },
  { id: "permisos", title: "Permisos", description: "Revisa el acceso a cada módulo.", icon: "◇" },
];

export const rolePermissions: Record<Role, Module[]> = {
  administrador: ["inicio", "productos", "categorias", "ventas", "usuarios", "permisos"],
  vendedor: ["inicio", "productos", "categorias", "ventas"],
};

type User = { id: string; username: string; name: string; role: Role; passwordHash: Buffer; salt: Buffer };
export type PublicUser = Pick<User, "id" | "username" | "name" | "role">;
type Session = { userId: string; expiresAt: number };
type LegacyProduct = { nombre: string; categoria: string; precio: string; inventario: string };
type Sale = { referencia: string; cliente: string; fecha: string; total: string; vendedor?: string; detalles?: SaleItem[] };
type Store = { users: User[]; sessions: Map<string, Session>; products: (LegacyProduct | SaleProduct)[]; categories: string[]; sales: Sale[] };

declare global {
  var salesStore: Store | undefined;
}

function createUser(id: string, username: string, name: string, role: Role, password: string): User {
  const salt = randomBytes(16);
  return { id, username, name, role, salt, passwordHash: scryptSync(password, salt, 64) };
}

export function isConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.SELLER_PASSWORD);
}

function getStore(): Store {
  if (!globalThis.salesStore) {
    const adminPassword = process.env.ADMIN_PASSWORD;
    const sellerPassword = process.env.SELLER_PASSWORD;
    if (!adminPassword || !sellerPassword) {
      throw new Error("ADMIN_PASSWORD y SELLER_PASSWORD deben estar configuradas.");
    }
    globalThis.salesStore = {
      users: [
        createUser("1", "admin", "Administración", "administrador", adminPassword),
        createUser("2", "vendedor", "Vendedor", "vendedor", sellerPassword),
      ],
      sessions: new Map(),
      products: [
        { nombre: "Café de origen", categoria: "Bebidas", precio: "$ 18.000", inventario: "24 unidades" },
        { nombre: "Chocolate artesanal", categoria: "Alimentos", precio: "$ 12.000", inventario: "18 unidades" },
        { nombre: "Taza de cerámica", categoria: "Accesorios", precio: "$ 25.000", inventario: "12 unidades" },
      ],
      categories: ["Bebidas", "Alimentos", "Accesorios"],
      sales: [
        { referencia: "V-001", cliente: "Cliente general", fecha: "Ejemplo", total: "$ 30.000" },
        { referencia: "V-002", cliente: "Cliente general", fecha: "Ejemplo", total: "$ 25.000" },
      ],
    };
  }
  if (!globalThis.salesStore.categories) {
    globalThis.salesStore.categories = Array.from(new Set(globalThis.salesStore.products.map((product) => product.categoria)));
  }
  return globalThis.salesStore;
}

function publicUser(user: User): PublicUser {
  return { id: user.id, username: user.username, name: user.name, role: user.role };
}

const SESSION_DURATION = 8 * 60 * 60 * 1000;

export function authenticate(username: string, password: string): string | null {
  const store = getStore();
  const user = store.users.find((item) => item.username === username);
  if (!user || !timingSafeEqual(scryptSync(password, user.salt, 64), user.passwordHash)) return null;
  const token = randomBytes(32).toString("hex");
  store.sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_DURATION });
  return token;
}

export function getSessionUser(token: string | undefined): PublicUser | null {
  if (!token || !isConfigured()) return null;
  const store = getStore();
  const session = store.sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    store.sessions.delete(token);
    return null;
  }
  const user = store.users.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}

export function deleteSession(token: string | undefined) {
  if (token && isConfigured()) getStore().sessions.delete(token);
}

export function canAccess(user: PublicUser, module: Module) {
  return rolePermissions[user.role].includes(module);
}

export function canCreateProduct(user: PublicUser) {
  return user.role === "administrador" && canAccess(user, "productos");
}

export function canCreateCategory(user: PublicUser) {
  return user.role === "administrador" && canAccess(user, "categorias");
}

export function canCreateSale(user: PublicUser) {
  return user.role === "vendedor" && canAccess(user, "ventas");
}

export function getCategories() {
  return [...getStore().categories];
}

export function createCategory(name: string) {
  const categories = getStore().categories;
  if (categories.some((category) => category.toLocaleLowerCase("es-CO") === name.toLocaleLowerCase("es-CO"))) return false;
  categories.push(name);
  return true;
}

export function createProduct(product: ProductInput) {
  getStore().products.push({
    id: randomUUID(),
    nombre: product.nombre,
    categoria: product.categoria,
    precioCentavos: Math.round(product.precio * 100),
    inventario: product.inventario,
  });
}

function getProducts(): SaleProduct[] {
  const store = getStore();
  const products = store.products.map((product): SaleProduct => {
    if ("precioCentavos" in product) return product;
    const price = /^\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/.exec(product.precio);
    const stock = /^(\d+) unidades$/.exec(product.inventario);
    if (!price || !stock) throw new Error(`No se puede migrar el producto en memoria: ${product.nombre}`);
    const centavos = Number(price[1].replaceAll(".", "")) * 100 + Number((price[2] ?? "").padEnd(2, "0"));
    const inventario = Number(stock[1]);
    if (!Number.isSafeInteger(centavos) || !Number.isSafeInteger(inventario)) throw new Error(`Datos inválidos en el producto: ${product.nombre}`);
    return { id: randomUUID(), nombre: product.nombre, categoria: product.categoria, precioCentavos: centavos, inventario };
  });
  store.products = products;
  return products;
}

export function getProductsForSale() {
  return getProducts().map((product) => ({ ...product }));
}

export function registerSale(user: PublicUser, productIds: FormDataEntryValue[], quantities: FormDataEntryValue[]) {
  const products = getProducts();
  const result = prepareSale(products, productIds, quantities);
  if (!result.ok) return result;

  const sale: Sale = {
    referencia: `V-${randomUUID()}`,
    cliente: "Cliente general",
    fecha: new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" }).format(new Date()),
    total: formatCOP(result.totalCentavos),
    vendedor: user.name,
    detalles: result.items,
  };
  for (const item of result.items) {
    const product = products.find((entry) => entry.id === item.productId)!;
    product.inventario -= item.cantidad;
  }
  getStore().sales.push(sale);
  return { ok: true as const, referencia: sale.referencia };
}

export function getMenu(user: PublicUser) {
  return modules.filter((module) => canAccess(user, module.id));
}

export function getModuleData(module: Module) {
  switch (module) {
    case "inicio":
      return [];
    case "productos":
      return getProducts().map((product) => ({
        nombre: product.nombre, categoria: product.categoria, precio: formatCOP(product.precioCentavos), inventario: `${product.inventario} unidades`,
      }));
    case "categorias":
      return getCategories().map((nombre) => ({ nombre }));
    case "ventas":
      return getStore().sales.map((sale) => ({
        referencia: sale.referencia,
        cliente: sale.cliente,
        fecha: sale.fecha,
        productos: sale.detalles ? sale.detalles.map((item) => `${item.nombre} × ${item.cantidad}`).join(", ") : "Ejemplo",
        vendedor: sale.vendedor ?? "Ejemplo",
        total: sale.total,
      }));
    case "usuarios":
      return getStore().users.map((user) => {
        const { username, name, role } = publicUser(user);
        return { usuario: username, nombre: name, rol: role };
      });
    case "permisos":
      return (Object.keys(rolePermissions) as Role[]).map((role) => ({
        rol: role,
        modulos: rolePermissions[role].map((id) => modules.find((item) => item.id === id)?.title).join(", "),
      }));
  }
}
