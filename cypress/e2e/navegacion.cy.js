/* global cy, describe, it */

import { login } from "./helpers";

describe("HU-10: menú y formularios adaptables", () => {
  it("abre, cierra y navega desde el menú móvil", () => {
    cy.viewport(390, 844);
    login("vendedor");
    cy.get(".menu-toggle").should("be.visible").and("have.attr", "aria-expanded", "false").click();
    cy.get(".sidebar nav").should("be.visible");
    cy.get(".menu-close").click();
    cy.get(".menu-toggle").should("have.attr", "aria-expanded", "false").click();
    cy.get("body").type("{esc}");
    cy.get(".menu-toggle").should("have.attr", "aria-expanded", "false").and("be.focused").click();
    cy.get(".sidebar nav").contains("Ventas").click();
    cy.contains("h1", "Ventas").should("be.visible");
    cy.get(".menu-toggle").should("have.attr", "aria-expanded", "false");
    cy.get(".sale-form").should(($form) => {
      expect($form[0].scrollWidth).to.be.at.most($form[0].clientWidth);
    });
  });

  it("usa el menú desplegable en tabletas y la barra lateral en escritorio", () => {
    cy.viewport(1024, 768);
    login("admin");
    cy.get(".menu-toggle").should("be.visible").click();
    cy.get(".sidebar nav").contains("Productos").click();
    cy.contains("h2", "Crear producto").should("be.visible");
    cy.get(".product-form").should(($form) => {
      expect($form[0].scrollWidth).to.be.at.most($form[0].clientWidth);
    });
    cy.viewport(1025, 768);
    cy.get(".menu-toggle").should("not.be.visible");
    cy.get(".sidebar nav").should("be.visible");
  });
});
