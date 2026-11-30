"use client";

import { useActionState } from "react";
import { createProductAction, type FormActionState } from "@/app/actions";

const initialState: FormActionState = { status: "idle", message: "" };

export function ProductForm({ categories }: { categories: string[] }) {
  const [state, action, pending] = useActionState(createProductAction, initialState);

  return (
    <section className="panel product-form-panel">
      <div className="panel-header"><h2>Crear producto</h2><p>Agrega un producto al catálogo temporal.</p></div>
      <form className="product-form" action={action}>
        <label>Nombre<input name="nombre" required maxLength={100} /></label>
        <label>Categoría<select name="categoria" defaultValue="" required>
          <option value="" disabled>Selecciona una categoría</option>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </select></label>
        <label>Precio (COP)<input name="precio" type="number" min="0" max="999999999" step="0.01" required /></label>
        <label>Inventario (unidades)<input name="inventario" type="number" min="0" max="1000000" step="1" required /></label>
        {state.message && <p className={state.status === "error" ? "error form-message" : "success form-message"} role="status">{state.message}</p>}
        <button className="primary-button" disabled={pending} type="submit">{pending ? "Guardando..." : "Crear producto"}</button>
      </form>
    </section>
  );
}
