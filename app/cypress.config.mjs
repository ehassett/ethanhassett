import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "http://127.0.0.1:4321",
    specPattern: "cypress/*.cy.{js,jsx,ts,tsx}",
    supportFile: false,
  },
});
