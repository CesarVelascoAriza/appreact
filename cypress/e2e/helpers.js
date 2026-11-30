/* global cy */

export function login(username) {
  const passwordKey = username === "admin" ? "adminPassword" : "sellerPassword";
  cy.env([passwordKey], { log: false }).then((credentials) => {
    const password = credentials[passwordKey];
    if (!password) throw new Error(`Falta configurar la contraseña para ${username} en el entorno de Cypress.`);

    cy.visit("/");
    cy.get('input[name="username"]').type(username);
    cy.get('input[name="password"]').type(password, { log: false, parseSpecialCharSequences: false });
    cy.contains("button", "Iniciar sesión").click();
    cy.contains("h1", "Hola,").should("be.visible");
  });
}

export function logout() {
  cy.contains("button", "Cerrar sesión").click();
  cy.contains("h1", "Bienvenido de nuevo").should("be.visible");
}

export function createProduct(name, price, stock) {
  cy.visit("/productos");
  cy.get('input[name="nombre"]').type(name);
  cy.get('select[name="categoria"]').select("Bebidas");
  cy.get('input[name="precio"]').type(String(price));
  cy.get('input[name="inventario"]').type(String(stock));
  cy.contains("button", "Crear producto").click();
  cy.contains("Producto creado correctamente.").should("be.visible");
  cy.contains("td", name).should("be.visible");
}

export function uniqueName(prefix) {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getActionFields(path, selector) {
  return cy.window().then((window) => window.fetch(path).then((response) => response.text()).then((html) => {
    const form = new window.DOMParser().parseFromString(html, "text/html").querySelector(selector);
    if (!form) throw new Error(`No se encontró el formulario ${selector}.`);
    const fields = Array.from(form.querySelectorAll('input[type="hidden"]'), (input) => [input.name, input.value]);
    if (!fields.some(([name]) => name.startsWith("$ACTION_"))) throw new Error("No se encontró la acción del formulario.");
    return fields;
  }));
}

export function submitAction(path, fields, values) {
  return cy.window().then((window) => {
    const data = new window.FormData();
    for (const [name, value] of fields) data.append(name, value);
    for (const [name, value] of Object.entries(values)) data.append(name, value);
    return window.fetch(path, { method: "POST", body: data }).then((response) => response.text());
  });
}
