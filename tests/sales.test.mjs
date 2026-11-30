import assert from "node:assert/strict";
import test from "node:test";
import { formatCOP, prepareSale } from "../lib/sales.ts";

const products = [
  { id: "a", nombre: "Café", categoria: "Bebidas", precioCentavos: 125055, inventario: 5 },
  { id: "b", nombre: "Taza", categoria: "Accesorios", precioCentavos: 250000, inventario: 2 },
];

test("calculates a multi-product sale with server prices and combines duplicate lines", () => {
  const sale = prepareSale(products, ["a", "b", "a"], ["1", "2", "2"]);
  assert.equal(sale.ok, true);
  assert.equal(sale.totalCentavos, 875165);
  assert.deepEqual(sale.items.map(({ productId, cantidad }) => ({ productId, cantidad })), [
    { productId: "a", cantidad: 3 }, { productId: "b", cantidad: 2 },
  ]);
  assert.equal(formatCOP(sale.totalCentavos), "$ 8.751,65");
  assert.equal(products[0].inventario, 5);
});

test("rejects invalid quantities, missing products and insufficient combined stock", () => {
  for (const [ids, quantities] of [
    [[], []], [["a"], ["0"]], [["a"], ["1.5"]], [["a"], ["-1"]],
    [["missing"], ["1"]], [["a", "a"], ["3", "3"]], [["a", "b"], ["1", "3"]],
    [["a"], []],
  ]) {
    assert.equal(prepareSale(products, ids, quantities).ok, false);
  }
  assert.equal(products[0].inventario, 5);
  assert.equal(products[1].inventario, 2);
});

test("rejects totals outside safe integer precision", () => {
  const expensive = [{ ...products[0], precioCentavos: 99_999_999_900, inventario: 1_000_000 }];
  assert.equal(prepareSale(expensive, ["a"], ["1000000"]).ok, false);
});

test("enforces sale line and combined quantity limits", () => {
  const bulk = [{ ...products[0], inventario: 1_000_000, precioCentavos: 1 }];
  assert.equal(prepareSale(bulk, ["a", "a"], ["500000", "500000"]).ok, true);
  assert.equal(prepareSale(bulk, ["a", "a"], ["500000", "500001"]).ok, false);
  assert.equal(prepareSale(bulk, Array(100).fill("a"), Array(100).fill("1")).ok, true);
  assert.equal(prepareSale(bulk, Array(101).fill("a"), Array(101).fill("1")).ok, false);
});
