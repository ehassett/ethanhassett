describe("contact form", () => {
  beforeEach(() => {
    cy.intercept("https://challenges.cloudflare.com/**", {
      statusCode: 200,
      body: "window.turnstile = window.turnstile || { render() {} };",
      headers: { "content-type": "application/javascript" },
    });
    cy.visit("/contact", {
      onBeforeLoad(win) {
        win.turnstile = { render: cy.stub().as("renderTurnstile") };
      },
    });
  });

  it("shows and clears validation errors without submitting invalid data", () => {
    cy.intercept("POST", "/contact").as("submitContact");
    cy.get("#submit").click();

    cy.get("#name-error").should("have.text", "Please enter your name.");
    cy.get("#email-error").should("have.text", "Please enter a valid email.");
    cy.get("#message-error").should("have.text", "Please enter a message.");
    cy.get("@submitContact.all").should("have.length", 0);

    cy.get("#name").type("Test User").blur();
    cy.get("#name-error").should("be.empty");
    cy.get("#email").type("invalid").blur();
    cy.get("#email-error").should("have.text", "Please enter a valid email.");
    cy.get("#email").clear().type("test@example.com").blur();
    cy.get("#email-error").should("be.empty");
    cy.get("#message").type("Hello!").blur();
    cy.get("#message-error").should("be.empty");
  });

  it("reinitializes Turnstile when navigating back to contact", () => {
    cy.get("@renderTurnstile").should(
      "have.been.calledOnceWith",
      "#cf-turnstile",
    );
    cy.window().then((win) => {
      win.testClientNavigation = true;
    });

    cy.get('nav a[href="/"]').click();
    cy.location("pathname").should("eq", "/");
    cy.get('nav a[href="/contact"]').click();
    cy.location("pathname").should("eq", "/contact");
    cy.window().its("testClientNavigation").should("eq", true);
    cy.get("@renderTurnstile").should("have.been.calledTwice");
    cy.get("@renderTurnstile")
      .its("secondCall.args")
      .should("deep.equal", ["#cf-turnstile"]);
  });
});

describe("theme", () => {
  it("persists across client navigation and reload", () => {
    cy.visit("/", {
      onBeforeLoad(win) {
        win.localStorage.setItem("theme", "light");
      },
    });
    cy.get("html").should("not.have.class", "dark");
    cy.get("#themeToggle").click();
    cy.get("html").should("have.class", "dark");
    cy.window().its("localStorage.theme").should("eq", "dark");

    cy.window().then((win) => {
      win.testClientNavigation = true;
    });
    cy.get('nav a[href="/resume"]').click();
    cy.location("pathname").should("eq", "/resume");
    cy.window().its("testClientNavigation").should("eq", true);
    cy.get("html").should("have.class", "dark");
    cy.get("#themeToggle").click();
    cy.get("html").should("not.have.class", "dark");
    cy.window().its("localStorage.theme").should("eq", "light");

    cy.reload();
    cy.get("html").should("not.have.class", "dark");
    cy.get("#themeToggle").click();
    cy.get("html").should("have.class", "dark");
    cy.reload();
    cy.get("html").should("have.class", "dark");
  });
});
