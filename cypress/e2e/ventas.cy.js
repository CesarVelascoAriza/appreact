/* global cy, describe, it */

import { createProduct, login, logout, uniqueName } from "./helpers";

function chooseProduct(index, name, quantity) {
  cy.get('select[name="producto"]').eq(index).find("option").contains(name).then(($option) => {
    cy.get('select[name="producto"]').eq(index).select($option.val());
  });
  cy.get('input[name="cantidad"]').eq(index).clear().type(String(quantity));
}

describe("HU-07 y HU-08: ventas e inventario", () => {
  it("registra una venta de varios productos y descuenta las cantidades", () => {
    const first = uniqueName("Venta A");
    const second = uniqueName("Venta B");
    login("admin");
    createProduct(first, 12500.5, 5);
    createProduct(second, 2000, 4);
    cy.visit("/ventas");
    cy.contains("button", "Confirmar venta").should("not.exist");
    logout();

    login("vendedor");
    cy.visit("/ventas");
    chooseProduct(0, first, 2);
    cy.contains("button", "Agregar producto").click();
    chooseProduct(1, second, 3);
    cy.get(".sale-total").should("contain", "31.001");
    cy.contains("button", "Confirmar venta").click();
    cy.contains("Venta registrada:").should("be.visible");
    cy.contains("td", `${first} × 2`).parent()
      .should("contain", `${second} × 3`)
      .and("contain", "Vendedor")
      .and("contain", "31.001");
    cy.request("/api/productos").then(({ body }) => {
      expect(body.find((item) => item.nombre === first).inventario).to.equal("3 unidades");
      expect(body.find((item) => item.nombre === second).inventario).to.equal("1 unidades");
    });
  });

  it("rechaza una venta completa cuando un producto repetido supera el inventario", () => {
    const first = uniqueName("Inventario A");
    const second = uniqueName("Inventario B");
    login("admin");
    createProduct(first, 1000, 5);
    createProduct(second, 2000, 5);
    logout();
    login("vendedor");
    cy.request("/api/ventas").then(({ body }) => {
      const initialSales = body.length;
      cy.visit("/ventas");
      chooseProduct(0, second, 1);
      cy.contains("button", "Agregar producto").click();
      chooseProduct(1, first, 3);
      cy.contains("button", "Agregar producto").click();
      chooseProduct(2, first, 3);
      cy.contains("button", "Confirmar venta").click();
      cy.contains(`Inventario insuficiente para ${first}. Disponible: 5.`).should("be.visible");
      cy.request("/api/ventas").its("body.length").should("eq", initialSales);
      cy.request("/api/productos").then(({ body: products }) => {
        expect(products.find((item) => item.nombre === first).inventario).to.equal("5 unidades");
        expect(products.find((item) => item.nombre === second).inventario).to.equal("5 unidades");
      });

    });
  });

  it("rechaza en el servidor una venta enviada por el administrador", () => {
    const product = uniqueName("Permiso venta");
    let captured;
    login("admin");
    createProduct(product, 1000, 2);
    logout();
    login("vendedor");
    cy.visit("/ventas");
    chooseProduct(0, product, 1);
    cy.window().then((window) => {
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, options) => {
        if (!captured && options?.headers && new window.Headers(options.headers).has("next-action")) {
          captured = { headers: options.headers, body: options.body };
        }
        return originalFetch(input, options);
      };
    });
    cy.contains("button", "Confirmar venta").click();
    cy.contains("Venta registrada:").should("be.visible");
    logout();
    login("admin");
    cy.request("/api/ventas").then(({ body }) => {
      const initialSales = body.length;
      cy.window().then((window) => {
        if (!captured) throw new Error("No se capturó la acción de venta.");
        return window.fetch("/ventas", { method: "POST", headers: captured.headers, body: captured.body })
          .then((response) => response.text());
      }).should("contain", "No tienes permiso para registrar ventas.");
      cy.request("/api/productos").then(({ body: products }) => {
        expect(products.find((item) => item.nombre === product).inventario).to.equal("1 unidades");
      });
      cy.request("/api/ventas").its("body.length").should("eq", initialSales);
    });
  });
});
