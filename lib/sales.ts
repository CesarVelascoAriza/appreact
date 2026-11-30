export type SaleProduct = {
  id: string;
  nombre: string;
  categoria: string;
  precioCentavos: number;
  inventario: number;
};

export type SaleItem = { productId: string; nombre: string; precioCentavos: number; cantidad: number };

export function formatCOP(centavos: number) {
  const pesos = new Intl.NumberFormat("es-CO").format(Math.floor(centavos / 100));
  const fraction = centavos % 100;
  return `$ ${pesos}${fraction ? `,${String(fraction).padStart(2, "0").replace(/0$/, "")}` : ""}`;
}

export function prepareSale(products: readonly SaleProduct[], productIds: FormDataEntryValue[], quantities: FormDataEntryValue[]):
  | { ok: true; items: SaleItem[]; totalCentavos: number }
  | { ok: false; message: string } {
  if (!productIds.length || productIds.length > 100 || productIds.length !== quantities.length) {
    return { ok: false, message: "Agrega entre 1 y 100 productos a la venta." };
  }

  const requested = new Map<string, number>();
  for (let i = 0; i < productIds.length; i++) {
    const id = productIds[i];
    const quantity = quantities[i];
    if (typeof id !== "string" || !id || typeof quantity !== "string" || !/^[1-9]\d*$/.test(quantity)) {
      return { ok: false, message: "Selecciona un producto y una cantidad entera mayor que cero en cada línea." };
    }
    const count = Number(quantity);
    const combined = (requested.get(id) ?? 0) + count;
    if (!Number.isSafeInteger(combined) || combined > 1_000_000) {
      return { ok: false, message: "La cantidad solicitada no es válida." };
    }
    requested.set(id, combined);
  }

  const items: SaleItem[] = [];
  let totalCentavos = 0;
  for (const [id, quantity] of requested) {
    const product = products.find((item) => item.id === id);
    if (!product) return { ok: false, message: "Uno de los productos ya no está disponible. Actualiza la página." };
    if (product.inventario < quantity) return { ok: false, message: `Inventario insuficiente para ${product.nombre}. Disponible: ${product.inventario}.` };
    const subtotal = product.precioCentavos * quantity;
    if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(totalCentavos + subtotal)) {
      return { ok: false, message: "El total de la venta es demasiado grande." };
    }
    totalCentavos += subtotal;
    items.push({ productId: product.id, nombre: product.nombre, precioCentavos: product.precioCentavos, cantidad: quantity });
  }
  return { ok: true, items, totalCentavos };
}
