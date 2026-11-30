export type ProductInput = {
  nombre: string;
  categoria: string;
  precio: number;
  inventario: number;
};

export function validateProduct(formData: FormData, categories: readonly string[]): ProductInput | null {
  const nombre = formData.get("nombre");
  const categoria = formData.get("categoria");
  const precio = formData.get("precio");
  const inventario = formData.get("inventario");

  if (typeof nombre !== "string" || typeof categoria !== "string" ||
      typeof precio !== "string" || typeof inventario !== "string") return null;

  const cleanName = nombre.trim();
  const cleanCategory = categoria.trim();
  if (!cleanName || cleanName.length > 100 || !categories.includes(cleanCategory) ||
      !/^\d+(?:\.\d{1,2})?$/.test(precio) || !/^\d+$/.test(inventario)) return null;

  const price = Number(precio);
  const stock = Number(inventario);
  if (!Number.isFinite(price) || price > 999_999_999 || !Number.isSafeInteger(stock) || stock > 1_000_000) return null;
  return { nombre: cleanName, categoria: cleanCategory, precio: price, inventario: stock };
}
