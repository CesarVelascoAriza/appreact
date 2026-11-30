/* global cy, describe, it */

import { createProduct, getActionFields, login, logout, submitAction, uniqueName } from "./helpers";

describe("HU-04 a HU-06 y HU-09: catálogo y permisos", () => {
  it("actualiza el total de productos para administradores y vendedores", () => {
    login("admin");
    cy.request("/api/productos").its("body.length").then((initialCount) => {
      cy.visit("/productos");
      cy.contains("Productos en el catálogo:").should("contain", `Productos en el catálogo: ${initialCount}.`);
      createProduct(uniqueName("Producto contado"), 1000, 1);
      cy.contains("Productos en el catálogo:").should("contain", `Productos en el catálogo: ${initialCount + 1}.`);
      logout();
      login("vendedor");
      cy.visit("/productos");
      cy.contains("Productos en el catálogo:").should("contain", `Productos en el catálogo: ${initialCount + 1}.`);
    });
  });

  it("crea una categoría y un producto y los muestra al vendedor", () => {
    const category = uniqueName("Categoría prueba");
    const product = uniqueName("Producto prueba");
    login("admin");
    cy.visit("/categorias");
    cy.get('input[name="nombre"]').type(category);
    cy.contains("button", "Crear categoría").click();
    cy.contains("Categoría creada correctamente.").should("be.visible");
    cy.contains("td", category).should("be.visible");

    cy.get('input[name="nombre"]').type(category.toUpperCase());
    cy.contains("button", "Crear categoría").click();
    cy.contains("Ya existe una categoría con ese nombre.").should("be.visible");

    cy.visit("/productos");
    cy.get('select[name="categoria"]').select(category);
    cy.get('input[name="nombre"]').type(product);
    cy.get('input[name="precio"]').type("12500.50");
    cy.get('input[name="inventario"]').type("7");
    cy.contains("button", "Crear producto").click();
    cy.contains("Producto creado correctamente.").should("be.visible");
    cy.contains("td", product).parent().should("contain", category).and("contain", "7 unidades");

    logout();
    login("vendedor");
    cy.visit("/categorias");
    cy.contains("td", category).should("be.visible");
    cy.contains("button", "Crear categoría").should("not.exist");
    cy.visit("/productos");
    cy.contains("td", product).parent().should("contain", category).and("contain", "7 unidades");
    cy.contains("button", "Crear producto").should("not.exist");
    cy.visit("/usuarios");
    cy.contains("h1", "Acceso denegado").should("be.visible");
    cy.visit("/permisos");
    cy.contains("h1", "Acceso denegado").should("be.visible");
  });

  it("permite al administrador consultar usuarios y permisos", () => {
    login("admin");
    cy.visit("/usuarios");
    cy.contains("td", "admin").parent().should("contain", "administrador");
    cy.contains("td", "vendedor").parent().should("contain", "vendedor");
    cy.visit("/permisos");
    cy.contains("td", "vendedor").parent().should("contain", "Ventas").and("not.contain", "Usuarios");
  });

  it("rechaza en el servidor las acciones de creación enviadas por un vendedor", () => {
    const category = uniqueName("No autorizada");
    const product = uniqueName("No autorizado");
    login("admin");
    getActionFields("/categorias", "form.category-form").as("categoryFields");
    getActionFields("/productos", "form.product-form").as("productFields");
    logout();
    login("vendedor");
    cy.get("@categoryFields").then((fields) => {
      submitAction("/categorias", fields, { nombre: category }).should("contain", "No tienes permiso para crear categorías.");
    });
    cy.get("@productFields").then((fields) => {
      submitAction("/productos", fields, { nombre: product, categoria: "Bebidas", precio: "100", inventario: "1" })
        .should("contain", "No tienes permiso para crear productos.");
    });
    cy.request("/api/categorias").then(({ body }) => {
      expect(body.some((item) => item.nombre === category)).to.equal(false);
    });
    cy.request("/api/productos").then(({ body }) => {
      expect(body.some((item) => item.nombre === product)).to.equal(false);
    });
  });
});
