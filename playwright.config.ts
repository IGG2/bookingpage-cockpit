import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  fullyParallel: false,
  use: { baseURL: "http://localhost:3100", actionTimeout: 10_000 },
  expect: { timeout: 10_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "env -u GITHUB_TOKEN -u VERCEL_TOKEN -u VERCEL_TEAM_ID COCKPIT_DEMO=1 NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=demo npx next dev -p 3100",
    url: "http://localhost:3100/vandaag",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
