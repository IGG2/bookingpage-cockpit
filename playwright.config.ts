import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: "http://localhost:3100", actionTimeout: 10_000,
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : undefined,
  },
  expect: { timeout: 10_000 },
  projects: [
    { name: "chromium", testIgnore: /mobile\.spec\.ts$/, use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", testMatch: /mobile\.spec\.ts$/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "env -u GITHUB_TOKEN -u VERCEL_TOKEN -u VERCEL_TEAM_ID -u OPENAI_API_KEY -u OPENAI_WORKSPACE_ID -u OUTREACH_WORKSPACE_ID -u WHATSAPP_ACCESS_TOKEN -u WHATSAPP_APP_SECRET -u WHATSAPP_VERIFY_TOKEN -u CRON_SECRET -u INFRA_SNAPSHOT_JSON COCKPIT_DEMO=1 NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=demo npx next dev -p 3100",
    url: "http://localhost:3100/vandaag",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
