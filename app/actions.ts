"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser, SESSION_COOKIE } from "@/lib/auth";
import { validateProduct } from "@/lib/product-validation";
import { authenticate, canCreateCategory, canCreateProduct, canCreateSale, createCategory, createProduct, deleteSession, getCategories, isConfigured, registerSale } from "@/lib/store";

export type FormActionState = { status: "idle" | "error" | "success"; message: string };

export async function login(formData: FormData) {
  if (!isConfigured()) redirect("/?error=config");
  const username = formData.get("username");
  const password = formData.get("password");
  if (typeof username !== "string" || typeof password !== "string" || !username || !password || password.length > 1024) {
    redirect("/?error=credentials");
  }
  const token = authenticate(username.trim(), password);
  if (!token) redirect("/?error=credentials");
  const cookieStore = await cookies();
  deleteSession(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  redirect("/");
}

export async function logout() {
  const cookieStore = await cookies();
  deleteSession(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.delete(SESSION_COOKIE);
  redirect("/");
}

export async function createProductAction(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const user = await currentUser();
  if (!user) return { status: "error", message: "Tu sesión ha terminado. Inicia sesión de nuevo." };
  if (!canCreateProduct(user)) return { status: "error", message: "No tienes permiso para crear productos." };

  const product = validateProduct(formData, getCategories());
  if (!product) {
    return { status: "error", message: "Revisa los datos: selecciona una categoría existente; el nombre es obligatorio, el precio debe ser válido y el inventario un número entero no negativo." };
  }

  createProduct(product);
  revalidatePath("/productos");
  return { status: "success", message: "Producto creado correctamente." };
}

export async function createCategoryAction(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const user = await currentUser();
  if (!user) return { status: "error", message: "Tu sesión ha terminado. Inicia sesión de nuevo." };
  if (!canCreateCategory(user)) return { status: "error", message: "No tienes permiso para crear categorías." };

  const name = formData.get("nombre");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
    return { status: "error", message: "El nombre de la categoría es obligatorio y debe tener máximo 60 caracteres." };
  }
  if (!createCategory(name.trim())) return { status: "error", message: "Ya existe una categoría con ese nombre." };
  revalidatePath("/categorias");
  revalidatePath("/productos");
  return { status: "success", message: "Categoría creada correctamente." };
}

export async function createSaleAction(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const user = await currentUser();
  if (!user) return { status: "error", message: "Tu sesión ha terminado. Inicia sesión de nuevo." };
  if (!canCreateSale(user)) return { status: "error", message: "No tienes permiso para registrar ventas." };

  const result = registerSale(user, formData.getAll("producto"), formData.getAll("cantidad"));
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath("/ventas");
  revalidatePath("/productos");
  return { status: "success", message: `Venta registrada: ${result.referencia}.` };
}
