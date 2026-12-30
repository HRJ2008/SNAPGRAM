import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";

test("Android keeps Google sign-in, retry and restored chats in the app", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.androidBridge = {};
    window.androidCalls = [];
    window.Capacitor = {
      PluginHeaders: [
        {
          name: "SnapgramAndroid",
          methods: [{ name: "signIn", rtype: "promise" }],
        },
        { name: "Browser", methods: [{ name: "open", rtype: "promise" }] },
      ],
      async nativePromise(name, method, options) {
        window.androidCalls.push({ name, method, options });
        if (window.androidCalls.length === 1) throw new Error("No account");
        return { token: "test-google-token" };
      },
    };
  });
  await page.route("**/src/lib/supabase-config.js*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'export const publicConfig = () => ({url:"https://snapgram.test",key:"test-only"});',
    }),
  );
  const user = {
    id: "test-user",
    email: "test@example.test",
    user_metadata: {},
  };
  let payload;
  await page.routeWebSocket("wss://snapgram.test/**", () => {});
  await page.route("https://snapgram.test/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/auth/v1/settings")
      return route.fulfill({ json: { external: { google: true } } });
    if (
      url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "id_token"
    ) {
      payload = route.request().postDataJSON();
      return route.fulfill({
        json: {
          access_token: "test-access",
          refresh_token: "test-refresh",
          token_type: "bearer",
          expires_in: 3600,
          user,
        },
      });
    }
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: user });
    if (url.pathname === "/rest/v1/profiles")
      return route.fulfill({
        json: { id: user.id, display_name: "Tester", snapgram_id: "test_user" },
      });
    if (url.pathname === "/rest/v1/chat_members")
      return route.fulfill({ json: [] });
    return route.abort();
  });

  await page.goto("/");
  const home = page.url();
  await page.locator(".start").click();
  await expect(page.locator('a[href="/downloads"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Contact support" }).click();
  await expect(page.getByText("harshrajjha2008@gmail.com")).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator(".google-button").click();
  await expect(page.getByText(/use an email code below/)).toBeVisible();
  await page.locator(".google-button").click();
  await expect(page.locator(".welcome-chat")).toBeVisible();
  const calls = await page.evaluate(() => window.androidCalls);
  expect(calls.map((c) => [c.name, c.method])).toEqual([
    ["SnapgramAndroid", "signIn"],
    ["SnapgramAndroid", "signIn"],
  ]);
  expect(payload).toMatchObject({
    provider: "google",
    id_token: "test-google-token",
  });
  expect(calls[1].options.nonce).toBe(
    createHash("sha256").update(payload.nonce).digest("hex"),
  );
  expect(calls[1].options.nonce).not.toBe(calls[0].options.nonce);
  await page.reload();
  await expect(page.locator(".welcome-chat")).toBeVisible();
  expect(page.url()).toBe(home);
  expect(page.context().pages()).toHaveLength(1);
});
