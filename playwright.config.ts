import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 45000,
  expect: { timeout: 15000 },
  webServer: {
    command:
      "npm run preview -- --host 127.0.0.1 --port 4184 --strictPort --base /pdf-redline/",
    url: "http://127.0.0.1:4184/pdf-redline/",
  },
  use: {
    baseURL: "http://127.0.0.1:4184/pdf-redline/",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
});
