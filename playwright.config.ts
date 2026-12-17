import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 25000,
  use: {
    baseURL: "http://localhost:8787",
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: {
    command: "npx wrangler dev --port 8787",
    url: "http://localhost:8787",
    reuseExistingServer: !process.env.CI,
  },
});
