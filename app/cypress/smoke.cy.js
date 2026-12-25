describe("site", () => {
  it("loads the home page", () => {
    cy.visit("/");
    cy.contains("h1, p", "Ethan Hassett").should("be.visible");
  });

  it("loads the contact form", () => {
    cy.intercept("https://challenges.cloudflare.com/**", {
      statusCode: 200,
      body: "window.turnstile = { render() {} };",
      headers: { "content-type": "application/javascript" },
    });
    cy.visit("/contact");
    cy.get("form#contact").should("be.visible");
  });

  it("loads the resume", () => {
    cy.visit("/resume");
    cy.contains("Experience").should("be.visible");
    cy.contains("Education").should("be.visible");
  });

  it("shows the not-found page for an unknown route", () => {
    cy.request({ url: "/not-a-real-page", failOnStatusCode: false })
      .its("status")
      .should("eq", 404);
    cy.visit("/not-a-real-page", { failOnStatusCode: false });
    cy.contains("404: Not Found").should("be.visible");
  });
});
