import assert from "node:assert/strict";
import test from "node:test";
import { validateProduct } from "../lib/product-validation.ts";

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

test("validates and normalizes product input", () => {
  assert.deepEqual(validateProduct(form({ nombre: " Café ", categoria: " Bebidas ", precio: "12500.50", inventario: "0" }), ["Bebidas"]), {
    nombre: "Café", categoria: "Bebidas", precio: 12500.5, inventario: 0,
  });
});

test("rejects invalid names, prices, and stock", () => {
  const valid = { nombre: "Café", categoria: "Bebidas", precio: "100", inventario: "2" };
  for (const change of [
    { nombre: "  " }, { categoria: "" }, { precio: "-1" }, { precio: "1.999" },
    { precio: "1000000000" }, { inventario: "-1" }, { inventario: "1.5" }, { inventario: "1000001" },
  ]) {
    assert.equal(validateProduct(form({ ...valid, ...change }), ["Bebidas"]), null);
  }
});

test("rejects a product with a category that does not exist", () => {
  const data = form({ nombre: "Café", categoria: "Inexistente", precio: "100", inventario: "2" });
  assert.equal(validateProduct(data, ["Bebidas"]), null);
});

test("accepts exact product limits and rejects values outside them", () => {
  const valid = { nombre: "A".repeat(100), categoria: "Bebidas", precio: "999999999", inventario: "1000000" };
  assert.notEqual(validateProduct(form(valid), ["Bebidas"]), null);
  assert.equal(validateProduct(form({ ...valid, nombre: "A".repeat(101) }), ["Bebidas"]), null);
  assert.equal(validateProduct(form({ ...valid, precio: "999999999.01" }), ["Bebidas"]), null);
});
