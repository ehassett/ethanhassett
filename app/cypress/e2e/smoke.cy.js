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
});
