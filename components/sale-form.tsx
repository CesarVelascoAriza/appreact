"use client";

import { useActionState, useState } from "react";
import { createSaleAction, type FormActionState } from "@/app/actions";
import { formatCOP, type SaleProduct } from "@/lib/sales";

type Line = { key: number; productId: string; quantity: string };
const initialState: FormActionState = { status: "idle", message: "" };

export function SaleForm({ products }: { products: SaleProduct[] }) {
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", quantity: "1" }]);
  const [nextKey, setNextKey] = useState(1);
  const [state, action, pending] = useActionState(async (previous: FormActionState, data: FormData) => {
    const result = await createSaleAction(previous, data);
    if (result.status === "success") setLines([{ key: 0, productId: "", quantity: "1" }]);
    return result;
  }, initialState);

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  const total = lines.reduce((sum, line) => {
    const product = products.find((item) => item.id === line.productId);
    const quantity = /^[1-9]\d*$/.test(line.quantity) ? Number(line.quantity) : 0;
    return sum + (product ? product.precioCentavos * quantity : 0);
  }, 0);

  return (
    <section className="panel product-form-panel">
      <div className="panel-header"><h2>Registrar venta</h2><p>Selecciona los productos y las cantidades. El inventario se descontará al confirmar.</p></div>
      <form className="sale-form product-form" action={action}>
        {lines.map((line, index) => {
          const product = products.find((item) => item.id === line.productId);
          return (
            <div className="sale-line" key={line.key}>
              <label>Producto {index + 1}
                <select name="producto" value={line.productId} onChange={(event) => updateLine(line.key, { productId: event.target.value })} required>
                  <option value="">Selecciona un producto</option>
                  {products.map((item) => <option key={item.id} value={item.id} disabled={item.inventario === 0}>{item.nombre} · {formatCOP(item.precioCentavos)} · {item.inventario} disponibles</option>)}
                </select>
              </label>
              <label>Cantidad {index + 1}
                <input name="cantidad" type="number" min="1" max={product?.inventario ?? 1000000} step="1" value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} required />
              </label>
              {lines.length > 1 && <button className="secondary-button" type="button" disabled={pending} onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))}>Quitar</button>}
            </div>
          );
        })}
        <button className="secondary-button" type="button" disabled={pending || lines.length >= 100} onClick={() => {
          setLines((current) => [...current, { key: nextKey, productId: "", quantity: "1" }]);
          setNextKey((current) => current + 1);
        }}>+ Agregar producto</button>
        <p className="sale-total">Total estimado: {Number.isSafeInteger(total) ? formatCOP(total) : "importe demasiado grande"}</p>
        {state.message && <p className={state.status === "error" ? "error form-message" : "success form-message"} role="status">{state.message}</p>}
        <button className="primary-button" disabled={pending || !products.some((product) => product.inventario > 0)} type="submit">{pending ? "Registrando..." : "Confirmar venta"}</button>
        {!products.some((product) => product.inventario > 0) && <p className="sale-help">No hay productos con inventario disponible.</p>}
      </form>
    </section>
  );
}
