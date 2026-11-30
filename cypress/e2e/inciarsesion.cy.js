/* global cy, describe, it */

import { login, logout } from "./helpers";

describe("HU-01 y HU-02: inicio y cierre de sesión", () => {
  it("rechaza credenciales incorrectas sin crear una sesión", () => {
    cy.visit("/");
    cy.get('input[name="username"]').type("usuario_inexistente");
    cy.get('input[name="password"]').type("incorrecta", { log: false });
    cy.contains("button", "Iniciar sesión").click();
    cy.get('[role="alert"]').should("contain", "Usuario o contraseña incorrectos.");
    cy.request({ url: "/api/menu", failOnStatusCode: false }).its("status").should("eq", 401);
  });

  it("inicia sesión y la invalida al cerrar", () => {
    login("vendedor");
    cy.request("/api/menu").its("status").should("eq", 200);
    logout();
    cy.request({ url: "/api/menu", failOnStatusCode: false }).its("status").should("eq", 401);
  });
});