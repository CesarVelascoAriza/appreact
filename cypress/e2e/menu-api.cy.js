/* global cy, describe, it */

import { login } from "./helpers";

describe("API del menú y permisos", () => {
  it("rechaza las consultas sin sesión", () => {
    cy.request({ url: "/api/menu", failOnStatusCode: false })
      .its("status").should("eq", 401);
    cy.request({ url: "/api/productos", failOnStatusCode: false })
      .its("status").should("eq", 401);
  });

  it("muestra al vendedor solo los módulos permitidos y protege los demás", () => {
    login("vendedor");

    cy.request("/api/menu").then(({ body }) => {
      expect(body.map((item) => item.id)).to.deep.equal(["inicio", "productos", "categorias", "ventas"]);
    });
    cy.request("/api/productos").its("status").should("eq", 200);
    cy.request({ url: "/api/usuarios", failOnStatusCode: false })
      .its("status").should("eq", 403);
    cy.request({ url: "/api/permisos", failOnStatusCode: false })
      .its("status").should("eq", 403);
  });

  it("permite al administrador consultar todos los módulos", () => {
    login("admin");

    cy.request("/api/menu").then(({ body }) => {
      expect(body.map((item) => item.id)).to.deep.equal(["inicio", "productos", "categorias", "ventas", "usuarios", "permisos"]);
    });
    cy.request("/api/usuarios").then(({ body }) => {
      expect(body).to.have.length(2);
      body.forEach((user) => {
        expect(user).to.have.all.keys("usuario", "nombre", "rol");
      });
    });
    cy.request("/api/permisos").its("status").should("eq", 200);
    cy.request({ url: "/api/inexistente", failOnStatusCode: false })
      .its("status").should("eq", 404);
  });
});
