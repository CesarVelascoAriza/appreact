"use client";

import { useActionState } from "react";
import { createCategoryAction, type FormActionState } from "@/app/actions";

const initialState: FormActionState = { status: "idle", message: "" };

export function CategoryForm() {
  const [state, action, pending] = useActionState(createCategoryAction, initialState);

  return (
    <section className="panel product-form-panel">
      <div className="panel-header"><h2>Crear categoría</h2><p>Agrega una categoría para tus productos.</p></div>
      <form className="product-form category-form" action={action}>
        <label>Nombre de la categoría<input name="nombre" required maxLength={60} /></label>
        {state.message && <p className={state.status === "error" ? "error form-message" : "success form-message"} role="status">{state.message}</p>}
        <button className="primary-button" disabled={pending} type="submit">{pending ? "Guardando..." : "Crear categoría"}</button>
      </form>
    </section>
  );
}
