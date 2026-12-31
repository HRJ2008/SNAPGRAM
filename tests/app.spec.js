import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function openChatFixture(page) {
  await page.route("**/src/features/auth/AuthProvider.jsx*", async (route) => {
    const response = await route.fetch({
      url: new URL("/tests/chat-session.jsx", page.url()).href,
    });
    await route.fulfill({ response });
  });
  await page.reload();
}
async function checkLayout(page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
}
async function audit(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((v) => [
      v.id,
      v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "Agree and continue")).toBeVisible();
});

test("Downloads follows Accessibility and opens the download page", async ({
  page,
}) => {
  const downloads = page.getByRole("link", { name: "Downloads" });
  await button(page, "Accessibility").focus();
  await page.keyboard.press("Tab");
  await expect(downloads).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/downloads$/);
  await expect(
    page.getByRole("heading", { name: "Download Snapgram" }),
  ).toBeVisible();
});

test("keyboard, accessibility settings, language and persistence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page).toHaveTitle("Snapgram");
  await expect(page.locator(".mast .brand")).toHaveText("Snapgram");
  await expect(page.locator(".intro h1")).toHaveText("Welcome to Snapgram");
  await checkLayout(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBeTruthy();
  await audit(page);
  await page.keyboard.press("Tab");
  await expect(button(page, "Accessibility")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("switch").click();
  await button(page, "Animations").click();
  await page.getByRole("switch", { name: "Emoji" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(button(page, "Accessibility")).toBeFocused();
  await button(page, "English").click();
  await page.getByRole("button", { name: /हिन्दी/ }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator(".intro h1")).toHaveText("Snapgram में आपका स्वागत है");
  await expect(page.locator("html")).toHaveClass("contrast");
  await button(page, "ऐक्सेसिबिलिटी").click();
  await button(page, "एनिमेशन").click();
  await expect(page.getByRole("switch", { name: "इमोजी" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole("link", { name: "डाउनलोड" })).toBeVisible();
  await checkLayout(page);
  await openChatFixture(page);
  await expect(page.locator(".chat-list")).toBeVisible();
  await expect(page.locator(".tools .brand")).toHaveText("Snapgram");
  await checkLayout(page);
});

test("privacy and terms are readable before sign-in and in Settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const dialog = page.getByRole("dialog");
  for (const [title, sections] of [
    [
      "Privacy Policy",
      [
        "Personal Information",
        "Profile Visibility",
        "Messages and Security",
        "Shared files and location",
        "Voice and Video Calls",
        "Local Preferences",
      ],
    ],
    [
      "Terms of Service",
      [
        "Responsible Use",
        "Prohibited Activities",
        "Content Responsibility",
        "Data Backup",
      ],
    ],
  ]) {
    await button(page, title).click();
    await expect(dialog.getByRole("heading", { level: 3 })).toHaveText(
      sections,
    );
    if (title === "Privacy Policy") {
      const header = dialog.locator(".panel-head");
      const top = (await header.boundingBox()).y;
      await page.keyboard.press("End");
      await expect
        .poll(() =>
          dialog.locator(".panel-body").evaluate((el) => el.scrollTop),
        )
        .toBeGreaterThan(0);
      expect((await header.boundingBox()).y).toBe(top);
      expect(await dialog.evaluate((el) => el.scrollTop)).toBe(0);
    }
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
  }
  await openChatFixture(page);
  await button(page, "Settings").click();
  for (const title of [
    "Privacy Policy",
    "Terms of Service",
    "Contact support",
  ]) {
    await button(page, title).click();
    await expect(dialog).toHaveAccessibleName(title);
    await button(page, "Back").click();
  }
  await expect(button(page, "Help center")).toHaveCount(0);
});

test("contact support directly and download a local draft with screenshot", async ({
  page,
}) => {
  await button(page, "Contact support").click();
  const email = "harshrajjha2008@gmail.com";
  const mailto = `mailto:${email}?subject=Snapgram%20support`;
  await expect(page.getByRole("link", { name: email })).toHaveAttribute(
    "href",
    mailto,
  );
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(button(page, "Next")).toBeDisabled();
  const issue = "Draft only & #1";
  await page.locator("textarea").fill(issue);
  const png = await page.screenshot();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "example.png", mimeType: "image/png", buffer: png });
  await button(page, "Next").click();
  await expect(
    page.getByRole("link", { name: "Open email app" }),
  ).toHaveAttribute("href", `${mailto}&body=${encodeURIComponent(issue)}`);
  const downloading = page.waitForEvent("download");
  await button(page, "Download draft (.zip)").click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("snapgram-support.zip");
  const zip = unzipSync(await readFile(await download.path()));
  expect(new TextDecoder().decode(zip["issue.txt"])).toBe(issue);
  expect(Buffer.compare(zip["screenshot-1.png"], png)).toBe(0);
});
test("chat creation, composer, search, profile and reset", async ({ page }) => {
  await openChatFixture(page);
  await expect(page.locator(".chat")).toBeVisible();
  await audit(page);
  await button(page, "Unread").click();
  await expect(page.locator(".entry")).toHaveCount(2);
  await button(page, "All").click();
  await page.getByRole("searchbox").fill("book");
  await expect(page.locator(".entry")).toHaveCount(1);
  await page.locator(".entry").click();
  await page.getByRole("searchbox").clear();
  await button(page, "New chat").click();
  await page.getByLabel("Conversation name").fill("Local notes");
  await button(page, "Start chat").click();
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill("   ");
  await expect(button(page, "Send")).toBeDisabled();
  await input.fill("Line one");
  await input.press("Shift+Enter");
  await input.pressSequentially("Line two");
  await input.press("Enter");
  await expect(page.locator(".bubble")).toHaveCount(1);
  await button(page, "Emoji").click();
  await button(page, "😊").click();
  await button(page, "Send").click();
  await button(page, "Search messages").click();
  await page.getByPlaceholder("Search loaded messages").fill("two");
  await expect(page.locator(".bubble")).toHaveCount(1);
  await button(page, "Profile").click();
  await page.getByLabel("Display name").fill("New name");
  await button(page, "Save changes").click();
  await page.reload();
  await expect(page.locator(".bubble")).toHaveCount(2);
  await expect(page.locator(".me")).toHaveText("N");
  await button(page, "Settings").click();
  await button(page, "Reset chats").click();
  await button(page.getByRole("dialog"), "Reset chats").click();
  await expect(page.locator(".entry")).toHaveCount(5);
  await button(page, "Settings").click();
  await button(page, "Exit").click();
  await expect(page.locator(".start")).toBeVisible();
});
test("desktop inbox separates navigation, conversations and chat", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openChatFixture(page);
  await expect(page.locator(".chat")).toBeVisible();
  const bounds = await page.evaluate(() => {
    const rect = (selector) => {
      const { left, right, width } = document
        .querySelector(selector)
        .getBoundingClientRect();
      return { left, right, width };
    };
    return {
      rail: rect(".rail-head"),
      conversations: rect(".conversation-pane"),
      chat: rect(".chat"),
    };
  });
  expect(bounds.rail.width).toBeLessThan(bounds.conversations.width);
  expect(bounds.conversations.left).toBeGreaterThanOrEqual(
    bounds.rail.right - 1,
  );
  expect(bounds.chat.left).toBeGreaterThanOrEqual(
    bounds.conversations.right - 1,
  );
  expect(bounds.chat.width).toBeGreaterThan(bounds.conversations.width);
});
test("settings replace the conversation and preserve the draft", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openChatFixture(page);
  const chat = page.locator(".chat");
  const menu = page.getByRole("navigation", { name: "Settings" });
  const detail = page.getByRole("dialog");
  await chat.locator("textarea").fill("Keep this draft");
  await button(page, "Settings").click();
  await expect(chat).toBeVisible();
  await expect(menu).toBeVisible();
  const bounds = await chat.boundingBox();
  await button(menu, "Appearance Night").click();
  await expect(detail).toHaveAccessibleName("Appearance");
  await expect(chat).toBeHidden();
  expect(await detail.boundingBox()).toEqual(bounds);
  await button(detail, "Light mode").click();
  await menu.getByText("View profile").click();
  await expect(detail).toHaveAccessibleName("Profile");
  await expect(detail.getByLabel("Display name")).toBeVisible();
  await audit(page);
  await button(menu, "Accessibility").click();
  await button(detail, "Animations").click();
  await button(detail, "Back").click();
  await expect(detail).toHaveAccessibleName("Accessibility");
  await page.keyboard.press("Escape");
  await expect(chat).toBeVisible();
  await page.setViewportSize({ width: 360, height: 680 });
  await expect(chat).toBeHidden();
  await menu.getByText("View profile").click();
  await expect(menu).toBeHidden();
  await expect(detail).toHaveAccessibleName("Profile");
  await checkLayout(page);
  await button(detail, "Back").click();
  await button(menu, "Close settings").click();
  await expect(chat.locator("textarea")).toHaveValue("Keep this draft");
});

test("bottom controls, chat menus and saved appearance", async ({ page }) => {
  await openChatFixture(page);
  const chat = page.locator(".chat");
  await expect(chat).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(chat).toHaveCSS("background-image", /radial-gradient/);
  const controls = await page
    .locator(".rail-head button")
    .evaluateAll((buttons) =>
      buttons.map((b) => [b.ariaLabel, b.getBoundingClientRect().top]),
    );
  expect(controls.map(([name]) => name)).toEqual([
    "Calls",
    "Settings",
    "Profile",
  ]);
  expect(controls[0][1]).toBeGreaterThan(page.viewportSize().height / 2);
  expect(controls[1][1]).toBeGreaterThan(controls[0][1]);
  expect(controls[2][1]).toBeGreaterThan(controls[1][1]);
  expect((await button(page, "New chat").boundingBox()).y).toBeGreaterThan(
    page.viewportSize().height - 100,
  );
  await button(page, "Settings").click();
  await button(page, "Appearance Night").click();
  await button(page, "Light mode").click();
  await button(page, "Close").click();
  await page.reload();
  await expect(chat).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await audit(page);
  await button(page, "Chat options").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "Contact info")).toHaveCount(0);
  await button(page, "Settings").click();
  await button(page, "Appearance Light").click();
  await expect(button(page, "Light mode")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Night mode").click();
  await expect(chat).toHaveCSS("background-color", "rgb(0, 0, 0)");
});
test("small screen, separate panes and per-chat drafts", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 680 });
  await openChatFixture(page);
  await page.locator(".entry").first().click();
  await checkLayout(page);
  await expect(page.locator("aside")).toBeHidden();
  await page.locator("textarea").fill("unsent");
  await button(page, "Back to chats").click();
  await page.locator(".entry").nth(1).click();
  await expect(page.locator("textarea")).toBeEmpty();
  await button(page, "Back to chats").click();
  await page.locator(".entry").first().click();
  await expect(page.locator("textarea")).toHaveValue("unsent");
  await page.locator("textarea").fill("x".repeat(4000));
  await button(page, "Send").click();
  await checkLayout(page);
});
test("Android Back unwinds mobile tabs, dialogs, menus and the composer in order", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    window.androidBridge = {};
    window.Capacitor = {
      PluginHeaders: [
        {
          name: "App",
          methods: [
            { name: "addListener", rtype: "callback" },
            { name: "minimizeApp", rtype: "promise" },
          ],
        },
      ],
      nativeCallback(name, method, options, callback) {
        if (options.eventName === "backButton") window.pressBack = callback;
        return "1";
      },
      async nativePromise(name, method) {
        if (method === "minimizeApp") window.minimized = true;
      },
    };
  });
  await openChatFixture(page);
  const back = () =>
    page.evaluate(() => window.pressBack({ canGoBack: false }));
  await expect(button(page, "Chats")).toHaveAttribute("aria-current", "page");
  await button(page, "Calls").click();
  await expect(page.getByLabel("Search calls")).toBeVisible();
  await back();
  await button(page, "Settings").click();
  await button(page, "Appearance Night").click();
  await back();
  await expect(button(page, "Close settings")).toBeVisible();
  await back();
  await button(page, "New chat").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await back();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".entry").first().click();
  await button(page, "Chat options").click();
  await back();
  await expect(page.locator(".action-list")).toHaveCount(0);
  await button(page, "Emoji").click();
  await back();
  await expect(page.locator(".picker")).toHaveCount(0);
  await page.locator(".composer textarea").fill("keep me");
  await page.setViewportSize({ width: 320, height: 350 });
  await expect(button(page, "Send")).toBeInViewport({ ratio: 1 });
  await checkLayout(page);
  await back();
  await expect(page.locator(".chat-list")).toBeVisible();
  await back();
  await expect.poll(() => page.evaluate(() => window.minimized)).toBe(true);
});

test("both sign-in methods require a provider and ignore old local sessions", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem("snapgram:demoActive", "true"),
  );
  await page.reload();
  await page.locator(".start").click();
  await page.locator(".google-button").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.locator("input[type=email]").fill("otp@example.test");
  await button(page, "Send OTP").click();
  await expect(page.getByRole("alert")).toContainText("No code was sent");
  await expect(page.locator(".otp-boxes")).toHaveCount(0);
  await expect(page.locator(".messenger")).toHaveCount(0);
});

test("Google OAuth returns to this origin and restores the session", async ({
  page,
}) => {
  let redirectTo;
  let restoredUser = false;
  await page.route("**/src/lib/supabase-config.js*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'export const publicConfig = () => ({url:"https://snapgram.test",key:"test-only"});',
    }),
  );
  await page.routeWebSocket("wss://snapgram.test/**", () => {});
  await page.route("https://snapgram.test/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/auth/v1/settings")
      return route.fulfill({ json: { external: { google: true } } });
    if (url.pathname === "/auth/v1/authorize") {
      redirectTo = url.searchParams.get("redirect_to");
      const callback = new URL("/", page.url());
      callback.hash =
        "access_token=mock-access-token&expires_in=3600&refresh_token=mock-refresh-token&token_type=bearer";
      return route.fulfill({
        status: 302,
        headers: { location: callback.toString() },
      });
    }
    if (url.pathname === "/auth/v1/user") {
      restoredUser = true;
      return route.fulfill({
        json: {
          id: "google-user",
          email: "google@example.test",
          app_metadata: { provider: "google", providers: ["google"] },
          user_metadata: { full_name: "Google User" },
        },
      });
    }
    if (url.pathname === "/rest/v1/profiles")
      return route.fulfill({
        json: {
          id: "google-user",
          display_name: "Snapgram",
          snapgram_id: null,
        },
      });
    if (url.pathname === "/rest/v1/rpc/claim_username") {
      expect(request.postDataJSON()).toEqual({
        chosen_name: "Google User",
        chosen_id: "google_1",
      });
      return route.fulfill({
        json: {
          id: "google-user",
          display_name: "Google User",
          snapgram_id: "google_1",
        },
      });
    }
    if (url.pathname === "/rest/v1/chat_members")
      return route.fulfill({ json: [] });
    return route.abort();
  });

  await page.reload();
  await page.locator(".start").click();
  await page.locator(".google-button").click();
  await expect(page.getByLabel("Display name")).toHaveValue("Google User");
  await page.getByLabel("Username").fill("google_1");
  await button(page, "Continue to chats").click();
  await expect(page.locator(".welcome-chat")).toBeVisible();
  expect(redirectTo).toBe(new URL(page.url()).origin);
  expect(restoredUser).toBe(true);
  expect(new URL(page.url()).hash).toBe("");
});

// Use the real Auth client with a synthetic project. No hosted email is sent.
async function openOtpForm(
  page,
  { rateLimited = false, firstLogin = false, legacy = false } = {},
) {
  const requests = [];
  let profile = {
    id: "test-user",
    display_name: "Tester",
    snapgram_id: "Riya_001",
  };
  if (legacy) profile.snapgram_id = "00123456";
  if (firstLogin)
    profile = { ...profile, display_name: "Snapgram", snapgram_id: null };
  const peer = { display_name: "Asha", snapgram_id: "Asha_2026" };
  const chats = [];
  await page.route("**/src/lib/supabase-config.js*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'export const publicConfig = () => ({url:"https://snapgram.test",key:"test-only"});',
    }),
  );
  await page.routeWebSocket("wss://snapgram.test/**", () => {});
  await page.route("https://snapgram.test/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/auth/v1/otp") {
      const { email, create_user } = req.postDataJSON();
      requests.push({ email, create_user });
      return rateLimited
        ? route.fulfill({ status: 429, json: { message: "rate limited" } })
        : route.fulfill({ json: {} });
    }
    if (path === "/auth/v1/verify") {
      const { email, token, type } = req.postDataJSON();
      if (
        email !== "otp@example.test" ||
        type !== "email" ||
        token !== "012345"
      )
        return route.fulfill({
          status: 403,
          json: { error_code: "otp_expired", message: "Invalid code" },
        });
      return route.fulfill({
        json: {
          user: { id: "test-user", email },
          access_token: "test-session",
          refresh_token: "test-refresh",
          token_type: "bearer",
          expires_in: 3600,
        },
      });
    }
    if (path === "/rest/v1/profiles") return route.fulfill({ json: [profile] });
    if (path === "/rest/v1/rpc/claim_username") {
      const { chosen_name, chosen_id } = req.postDataJSON();
      if (chosen_id.toLowerCase() === peer.snapgram_id.toLowerCase())
        return route.fulfill({
          status: 409,
          json: { code: "23505", message: "Duplicate ID" },
        });
      profile = {
        ...profile,
        display_name: chosen_name,
        snapgram_id: chosen_id,
      };
      return route.fulfill({ json: profile });
    }
    if (path === "/rest/v1/rpc/find_user")
      return route.fulfill({
        json:
          req.postDataJSON().target_id.toLowerCase() ===
          peer.snapgram_id.toLowerCase()
            ? [peer]
            : [],
      });
    if (path === "/rest/v1/rpc/start_chat_by_id") {
      expect(req.postDataJSON()).toEqual({ target_id: peer.snapgram_id });
      chats.push({
        chat_id: "chat-one",
        peer,
        last: null,
        activity: 1,
        unread: false,
      });
      return route.fulfill({ json: "chat-one" });
    }
    if (path === "/rest/v1/messages") return route.fulfill({ json: [] });
    if (path === "/rest/v1/chat_members") return route.fulfill({ json: chats });
    return route.abort();
  });
  await page.reload();
  await page.locator(".start").click();
  await page.locator("input[type=email]").fill("otp@example.test");
  await button(page, "Send OTP").click();
  return requests;
}

test("IndexedDB restores a retried message with the same nonce after a reload", async ({
  page,
}) => {
  await openOtpForm(page);
  const peer = { display_name: "Asha", snapgram_id: "Asha_001" };
  const attempts = [];
  await page.route("**/rest/v1/chat_members**", (r) =>
    r.fulfill({ json: [{ chat_id: "first", activity: 1, peer, last: null }] }),
  );
  await page.route("**/rest/v1/rpc/**", (r) => {
    const req = r.request();
    if (!req.url().endsWith("/send_message")) return r.fulfill({ json: {} });
    const body = req.postDataJSON();
    attempts.push(body.nonce);
    if (attempts.length === 1)
      return r.fulfill({
        status: 429,
        json: { code: "PT429", message: "Wait" },
      });
    return r.fulfill({
      json: {
        chat_id: "first",
        client_id: body.nonce,
        id: 3,
        body: body.content,
        sender_id: "test-user",
        created_at: new Date().toISOString(),
      },
    });
  });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await page.locator(".entry").first().click();
  await page.locator(".composer textarea").fill("retry after reload");
  await button(page, "Send").click();
  await expect(button(page, "Discard pending message")).toBeVisible();
  await page.reload();
  await page.locator(".entry").first().click();
  await expect.poll(() => attempts.length, { timeout: 12000 }).toBe(2);
  expect(attempts[0]).toBe(attempts[1]);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { records } =
          await import("/src/features/messages/deviceStore.js");
        return (await records("test-user")).length;
      }),
    )
    .toBe(0);
});

test("remote sign-out clears pending items for this account", async ({
  page,
}) => {
  await openOtpForm(page);
  await page.route("**/rest/v1/rpc/my_sessions", (r) =>
    r.fulfill({ json: [] }),
  );
  await page.route("**/auth/v1/logout**", (r) =>
    r.fulfill({ status: 204, body: "" }),
  );
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await expect(page.locator(".messenger")).toBeVisible();
  await page.evaluate(async () => {
    const { deviceDB } = await import("/src/features/messages/deviceStore.js");
    await (
      await deviceDB()
    ).add("outbox", {
      sender_id: "test-user",
      client_id: "pending",
      chat_id: "first",
      created_at: new Date().toISOString(),
      next: Date.now() + 60000,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".welcome")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { records } =
          await import("/src/features/messages/deviceStore.js");
        return (await records("test-user")).length;
      }),
    )
    .toBe(0);
});

test("responsive virtual history keeps pagination and refreshed revisions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await openOtpForm(page);
  const rows = Array.from({ length: 119 }, (_, i) => ({
    id: i + 1,
    revision: 0,
    chat_id: "first",
    sender_id: "peer",
    body: "Text " + (i + 1),
    created_at: new Date().toISOString(),
  }));
  const peer = { display_name: "Asha", snapgram_id: "Asha_001" };
  await page.route("**/rest/v1/chat_members**", (r) =>
    r.fulfill({
      json: [{ chat_id: "first", activity: 121, peer, last: rows.at(-1) }],
    }),
  );
  await page.route("**/rest/v1/messages**", (r) => {
    const url = new URL(r.request().url());
    const before = Number(url.searchParams.get("id")?.split(".")[1] || 121);
    return r.fulfill({
      json: rows
        .filter((m) => m.id < before)
        .slice(-60)
        .reverse(),
    });
  });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await page.locator(".entry").first().click();
  await button(page, "Load earlier messages").click();
  await expect(button(page, "Load earlier messages")).toHaveCount(0);
  await page.locator(".messages").evaluate((el) => (el.scrollTop = 0));
  await expect(page.locator(".bubble").first()).toContainText("Text 1");
  expect(await page.locator(".bubble").count()).toBeLessThan(80);
  rows[0].body = "Older revision restored";
  rows[0].revision = 1;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".bubble").first()).toContainText(
    "Older revision restored",
  );
  await page
    .locator(".messages")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(page.locator(".bubble").last()).toContainText("Text 119");
  await checkLayout(page);
});

test("message actions and offline delivery recover once after reconnect", async ({
  page,
  context,
}) => {
  await openOtpForm(page);
  const peer = { display_name: "Asha", snapgram_id: "Asha_001" };
  const rows = [
    {
      id: 1,
      body: "Original",
      sender_id: "peer",
      chat_id: "first",
      created_at: new Date().toISOString(),
    },
  ];
  const sent = [];
  await page.route("**/rest/v1/chat_members**", (route) =>
    route.fulfill({
      json: [{ chat_id: "first", activity: 1, peer, last: rows[0] }],
    }),
  );
  await page.route("**/rest/v1/messages**", (route) =>
    route.fulfill({ json: [...rows].reverse() }),
  );
  await page.route("**/rest/v1/rpc/**", (route) => {
    const req = route.request(),
      p = req.postDataJSON();
    if (req.url().endsWith("/send_message")) {
      sent.push(p);
      const m = {
        id: rows.length + 1,
        client_id: p.nonce,
        chat_id: p.target,
        sender_id: "test-user",
        reply_to: p.parent,
        body: p.content,
        forwarded: p.forwarded,
        created_at: new Date().toISOString(),
      };
      rows.push(m);
      return route.fulfill({ json: m });
    }
    if (req.url().endsWith("/change_message")) {
      const m = rows.find((r) => r.id === p.target);
      m.revision = (m.revision || 0) + 1;
      if (p.action === "edit") m.body = p.content;
      if (p.action === "react") m.reactions = { "test-user": p.content };
      if (p.action === "delete") m.deleted_at = new Date().toISOString();
      return route.fulfill({ json: m });
    }
    return route.fulfill({ json: {} });
  });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await page.locator(".entry").first().click();
  const actions = async (i, name) => {
    await page.locator(".bubble").nth(i).locator(".message-more").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name, exact: true })
      .click();
  };
  await actions(0, "❤️");
  await expect(page.locator(".reaction-counts")).toContainText("❤️");
  await actions(0, "Reply");
  await context.setOffline(true);
  await page.locator(".composer textarea").fill("Queued response");
  await button(page, "Send").click();
  await expect(page.getByRole("img", { name: "Sending" })).toBeVisible();
  expect(sent.length).toBe(0);
  await context.setOffline(false);
  await expect(
    page.getByRole("img", { name: "Sent", exact: true }),
  ).toBeVisible();
  expect(sent.length).toBe(1);
  expect(sent[0].parent).toBe(1);
  await actions(1, "Edit");
  await page.locator(".composer textarea").fill("Updated");
  await button(page, "Save edit").click();
  await expect(page.locator(".bubble").nth(1)).toContainText("Updated");
  await actions(1, "Forward");
  await page.getByRole("dialog").getByText("Asha").click();
  await expect(page.locator(".forwarded")).toHaveCount(1);
  await actions(1, "Delete for everyone");
  await button(page, "Delete for everyone").click();
  await expect(page.locator(".bubble").nth(1)).toContainText("Message deleted");
  await page.setViewportSize({ width: 360, height: 720 });
  await checkLayout(page);
});

test("chat tools share media, manage history and schedule on a small screen", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await openOtpForm(page);
  const peer = { display_name: "Asha", snapgram_id: "Asha_001" };
  const first = {
    id: 42,
    body: "Latest",
    sender_id: "peer",
    chat_id: "first",
    created_at: new Date().toISOString(),
  };
  const prefs = [],
    extra = [],
    pending = [];
  await page.route("**/rest/v1/chat_members**", (r) =>
    r.fulfill({ json: [{ chat_id: "first", activity: 1, peer, last: first }] }),
  );
  await page.route("**/rest/v1/messages**", (r) => {
    const url = new URL(r.request().url());
    const data =
      url.searchParams.has("order") &&
      url.searchParams.get("order").startsWith("id.asc")
        ? [{ ...first, id: 1, body: "Export me" }, first]
        : [first];
    return r.fulfill({ json: data });
  });
  await page.route("**/storage/v1/object/chat-media/**", (r) =>
    r.fulfill({ json: { Key: "media" } }),
  );
  await page.route("**/rest/v1/scheduled_messages**", (r) => {
    if (r.request().method() === "DELETE")
      return r.fulfill({ json: pending.pop() });
    return r.fulfill({ json: pending });
  });
  await page.route("**/rest/v1/rpc/**", (r) => {
    const req = r.request(),
      p = req.postDataJSON();
    if (req.url().endsWith("chat_preference")) prefs.push(p);
    if (req.url().endsWith("schedule_text"))
      pending.push({ id: p.nonce, body: p.content, due_at: p.scheduled_for });
    if (req.url().endsWith("search_history"))
      return r.fulfill({
        json: [{ ...first, id: 1, body: "Earlier matching text" }],
      });
    if (req.url().endsWith("send_extra")) {
      extra.push(p);
      return r.fulfill({
        json: {
          ...first,
          sender_id: "test-user",
          id: 42 + extra.length,
          attachment: p.extra,
          body: p.extra.kind,
        },
      });
    }
    return r.fulfill({ json: {} });
  });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await button(page, "Groups").click();
  await expect(page.getByText("No groups on this page")).toBeVisible();
  await button(page, "All").click();
  await page.locator(".entry").first().click();
  const option = async (name) => {
    await button(page, "Chat options").click();
    await button(page, name).click();
  };
  const share = async (name) => {
    await button(page, "Attach").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name, exact: true })
      .click();
  };
  await button(page, "Voice message").click();
  await expect(button(page, "Record voice")).toBeVisible();
  await button(page, "Close").click();
  await page.locator(".composer textarea").fill("A draft");
  await expect(button(page, "Send")).toBeVisible();
  await expect(button(page, "Voice message")).toHaveCount(0);
  await page.locator(".composer textarea").fill("");
  await button(page, "Message actions").click();
  await button(page, "Pin for me").click();
  await expect(page.locator(".chat-strip")).toContainText("Latest");
  await button(page, "Unpin").click();
  await option("Chat wallpaper");
  await button(page, "Lagoon").click();
  await expect(page.locator(".chat")).toHaveAttribute("data-wall", "lagoon");
  await button(page, "Search messages").click();
  await page.getByLabel("Search entire chat").fill("Earlier");
  await expect(page.locator(".bubble")).toContainText("Earlier matching text");
  await button(page, "Search messages").click();
  await option("Export chat");
  const saved = page.waitForEvent("download");
  await button(page, "Download transcript").click();
  expect(await readFile(await (await saved).path(), "utf8")).toContain(
    "Export me",
  );
  await option("Schedule message");
  await page.getByLabel("Scheduled text").fill("Future reminder");
  const date = new Date(Date.now() + 86400000);
  await page
    .locator("input[type=datetime-local]")
    .fill(date.toISOString().slice(0, 16));
  await button(page, "Schedule").click();
  await expect(page.getByRole("dialog")).toContainText("Future reminder");
  await button(page, "Cancel scheduled message").click();
  await expect(page.getByRole("dialog")).not.toContainText("Future reminder");
  await button(page, "Close").click();
  await option("Disappearing messages");
  await button(page, "1 hour").click();
  await share("Stickers");
  await button(page, "🥳").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(extra[0].lifetime).toBe(3600);
  await button(page, "Turn off timer").click();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.91, longitude: 77.55 });
  await share("Location");
  await button(page, "Get current location").click();
  await button(page, "Send this location").click();
  await share("Contact");
  await page.getByRole("dialog").getByText(/Asha/).click();
  for (const [kind, name, mimeType] of [
    ["Photo", "one.png", "image/png"],
    ["Video", "one.mp4", "video/mp4"],
    ["Document", "one.pdf", "application/pdf"],
    ["GIF", "one.gif", "image/gif"],
  ]) {
    await share(kind);
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name, mimeType, buffer: Buffer.from("fixture") });
    if (kind === "Photo") await page.getByLabel("View once").check();
    await button(page, "Send file").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  expect(extra.map((row) => row.extra.kind)).toEqual([
    "sticker",
    "location",
    "contact",
    "photo",
    "video",
    "document",
    "gif",
  ]);
  expect(extra[3].extra.once).toBe(true);
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    window.qaTracks = [];
    navigator.mediaDevices.getUserMedia = async ({ video }) => {
      let stream;
      if (video) {
        stream = canvas.captureStream(12);
        context.fillRect(0, 0, 320, 200);
      } else {
        const audio = new AudioContext();
        const dest = audio.createMediaStreamDestination();
        const silence = audio.createConstantSource();
        silence.offset.value = 0;
        silence.connect(dest);
        silence.start();
        await audio.resume();
        stream = dest.stream;
      }
      window.qaTracks.push(...stream.getTracks());
      return stream;
    };
  });
  await share("Camera");
  await button(page, "Open camera").click();
  await button(page, "Take photo").click();
  await button(page, "Send file").click();
  await share("Voice message");
  await button(page, "Record voice").click();
  await page.getByRole("button", { name: /Stop recording.*1s/ }).click();
  await button(page, "Send file").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(extra.slice(-2).map((row) => row.extra.kind)).toEqual([
    "photo",
    "voice",
  ]);
  expect(
    await page.evaluate(() =>
      window.qaTracks.every((track) => track.readyState === "ended"),
    ),
  ).toBe(true);
  await checkLayout(page);
  await option("Archive chat");
  await expect(page.locator(".entry")).toHaveCount(0);
  await button(page, "Archived").click();
  await page.locator(".entry").first().click();
  await option("Unarchive chat");
  await button(page, "All").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  expect(prefs.map((p) => p.setting)).toEqual([
    "pin",
    "pin",
    "wallpaper",
    "archive",
    "archive",
  ]);
});

test("app lock covers chats on reload and validates the PIN", async ({
  page,
}) => {
  await openChatFixture(page);
  await button(page, "Chats menu").click();
  await button(page, "App lock").click();
  await page.getByLabel("6-digit PIN").fill("128432");
  await page.getByLabel("Confirm PIN").fill("128432");
  await button(page, "Set PIN and lock").click();
  await expect(page.locator(".lock-screen")).toBeVisible();
  await page.reload();
  await expect(page.locator(".chat")).toHaveCount(0);
  await page.getByLabel("6-digit PIN").fill("111111");
  await button(page, "Unlock").click();
  await expect(page.getByRole("alert")).toContainText("Incorrect PIN");
  await page.getByLabel("6-digit PIN").fill("128432");
  await button(page, "Unlock").click();
  await expect(page.locator(".chat")).toBeVisible();
  await button(page, "Chats menu").click();
  await button(page, "Log out").click();
  await expect(page.locator(".start")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("snapgram:lock:local")),
  ).toBeNull();
});

test("parallel startup, cached chats, menus, groups, stars and moderation", async ({
  page,
}) => {
  await openOtpForm(page);
  const message = {
    id: 27,
    body: "Hello Riya",
    sender_id: "peer",
    created_at: new Date().toISOString(),
    chat_id: "one",
  };
  const rows = ["one", "two"].map((chat_id, i) => ({
    chat_id,
    activity: 2 - i,
    peer: {
      display_name: i ? "Tina" : "Asha",
      snapgram_id: i ? "Tina_001" : "Asha_001",
    },
    last: i ? null : message,
  }));
  let historyLoads = 0;
  const actions = [];
  let starred = [];
  let release;
  const pause = new Promise((resolve) => (release = resolve));
  let requested = false;
  await page.route(
    "https://snapgram.test/rest/v1/profiles**",
    async (route) => {
      await pause;
      await route.fulfill({
        json: [
          { id: "test-user", display_name: "Riya", snapgram_id: "Riya_001" },
        ],
      });
    },
  );
  await page.route("https://snapgram.test/rest/v1/chat_members**", (route) => {
    requested = true;
    const id = new URL(route.request().url()).searchParams.get("chat_id");
    return route.fulfill({
      json: id ? rows.filter((r) => id === "eq." + r.chat_id) : rows,
    });
  });
  await page.route("https://snapgram.test/rest/v1/messages**", (route) => {
    historyLoads++;
    return route.fulfill({ json: [message] });
  });
  await page.route("https://snapgram.test/rest/v1/message_stars**", (route) => {
    const req = route.request();
    if (req.method() === "POST")
      starred = req.postDataJSON().map((row) => ({ ...row, message }));
    if (req.method() === "DELETE") starred = [];
    return route.fulfill({ json: starred });
  });
  await page.route("https://snapgram.test/rest/v1/rpc/**", (route) => {
    const req = route.request(),
      body = req.postDataJSON();
    if (req.url().endsWith("/create_chat_group")) {
      rows.unshift({ chat_id: "group", group_name: body.title, activity: 4 });
      return route.fulfill({ json: "group" });
    }
    if (req.url().endsWith("/group_contacts"))
      return route.fulfill({ json: [] });
    if (body.action || body.reason) actions.push(body.action ?? body.reason);
    return route.fulfill({ json: {} });
  });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await expect.poll(() => requested).toBeTruthy();
  await expect(page.locator(".splash img")).toBeVisible();
  await expect(page.locator("body")).toHaveText("");
  release();
  await expect(page.locator(".entry")).toHaveCount(2);
  const menu = async (name) => {
    await button(page, "Chats menu").click();
    await button(page, name).click();
  };
  const option = async (name) => {
    await button(page, "Chat options").click();
    await button(page, name).click();
  };
  await menu("Mark all as read");
  await menu("Select chats");
  await page.locator(".entry").first().click();
  await button(page, "Mark as read").click();
  await page.locator(".entry").first().click();
  await expect(page.locator(".bubble")).toContainText("Hello Riya");
  await option("Close chat");
  await page.locator(".entry").first().click();
  await expect(page.locator(".bubble")).toBeVisible();
  expect(historyLoads).toBe(1);
  await option("Select messages");
  await page.locator(".bubble").click();
  await button(page, "Star messages").click();
  await expect(page.getByText("Messages starred")).toBeVisible();
  await menu("Starred messages");
  await expect(page.getByRole("dialog")).toContainText("Hello Riya");
  await button(page, "Remove star").click();
  await expect(button(page, "Remove star")).toHaveCount(0);
  await button(page, "Close").click();
  await option("Mute notifications");
  await option("Unmute notifications");
  await option("Report");
  await page.getByLabel("Reason").fill("Spam");
  await button(page, "Send report").click();
  await expect(page.getByRole("dialog")).toContainText("submitted");
  await button(page, "Close").click();
  await option("Block");
  await button(page, "Block").click();
  await button(page, "Unblock contact").click();
  await menu("New group");
  await page.getByLabel("Group name").fill("Weekend");
  await page.getByRole("dialog").getByText("Asha", { exact: true }).click();
  await page.getByRole("dialog").getByText("Tina", { exact: true }).click();
  await button(page, "Create group (2)").click();
  await expect(page.locator(".person")).toContainText("Weekend");
  await option("Delete chat");
  await button(page, "Delete chat").click();
  await expect(page.locator(".entry")).toHaveCount(2);
  expect(actions).toEqual([
    "read_all",
    "read",
    "mute",
    "unmute",
    "Spam",
    "block",
    "unblock",
    "delete",
  ]);
});

test("first OTP login claims a username once and finds people by full username", async ({
  page,
}) => {
  const otherId = "Asha_2026";
  await openOtpForm(page, { firstLogin: true });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await page.setViewportSize({ width: 320, height: 640 });
  const id = page.getByLabel("Username", { exact: true });
  const submit = button(page, "Continue to chats");
  await expect(page.getByLabel("Display name")).toBeEmpty();
  await checkLayout(page);
  await page.getByLabel("Display name").fill("  Riya  ");
  for (const value of [
    "Abc_123",
    "12345678",
    "9Abc_123",
    "_Abc_123",
    "Abcd.123",
    "Abc 1234",
    "a".repeat(33),
  ]) {
    await id.fill(value);
    await expect(submit).toBeDisabled();
  }
  await id.fill(otherId.toLowerCase());
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("taken");
  await id.fill("Riya_001");
  await submit.click();
  await expect(page.locator(".me")).toHaveText("R");
  await page.reload();
  await button(page, "Profile").click();
  await expect(page.locator(".id-line code")).toHaveText("@Riya_001");
  await expect(page.getByLabel("Display name")).toHaveValue("Riya");
  await button(page, "Close").click();
  await button(page, "New chat").click();
  await id.fill("@riya_001");
  await expect(page.getByText("This is your username.")).toBeVisible();
  await id.fill("unknown_1");
  await button(page, "Search by username").click();
  await expect(page.getByRole("dialog")).toContainText("No one found");
  await id.fill("@" + otherId.toUpperCase());
  await button(page, "Search by username").click();
  await expect(page.getByRole("dialog")).toContainText("Asha");
  await expect(page.locator(".entry")).toHaveCount(0);
  await button(page, "Close").click();
  await page.getByLabel("Search chats").fill("@" + otherId.toLowerCase());
  await button(page, "Search by username").click();
  await expect(page.locator(".chat-list")).toContainText("Asha");
  await button(page, "Start chat").click();
  await expect(page.locator(".chat-head")).toContainText("Asha");
  await button(page, "Chat options").click();
  await button(page, "Contact info").click();
  await expect(page.getByRole("dialog")).toContainText(otherId);
  await checkLayout(page);
});

test("an existing numeric profile keeps its name and chooses a username once", async ({
  page,
}) => {
  await openOtpForm(page, { legacy: true });
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await expect(
    page.getByRole("heading", { name: "Choose a username" }),
  ).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("Tester");
  await page.getByLabel("Username", { exact: true }).fill("Test_123");
  await button(page, "Continue to chats").click();
  await expect(page.locator(".messenger")).toBeVisible();
  await page.reload();
  await expect(page.locator(".messenger")).toBeVisible();
});

test("OTP sends a signup-capable request, rejects wrong codes and verifies leading zeroes", async ({
  page,
}) => {
  const requests = await openOtpForm(page);
  const boxes = page.locator(".otp-boxes input");
  await expect(boxes).toHaveCount(6);
  const form = page.locator(".signin form");
  await expect(form.getByRole("heading")).toHaveText("Enter the code");
  await expect(form).not.toContainText("otp@example.test");
  await expect(form).not.toContainText("10 minutes");
  expect(requests).toEqual([{ email: "otp@example.test", create_user: true }]);
  await expect(boxes.first()).toBeFocused();
  await page.keyboard.type("01");
  await page.keyboard.press("Backspace");
  await expect(boxes.nth(1)).toBeFocused();
  await expect(button(page, "Verify OTP")).toBeDisabled();
  await boxes.first().fill("999999");
  await button(page, "Verify OTP").click();
  await expect(page.getByRole("alert")).toContainText("Invalid or expired");
  await expect(page.locator(".messenger")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Resend OTP/ })).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 640 });
  await checkLayout(page);
  await boxes.first().evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", "012 345");
    input.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(boxes.last()).toHaveValue("5");
  await button(page, "Verify OTP").click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".messenger")).toBeVisible();
  await expect(page.locator(".welcome-chat h2")).toHaveText(
    "Your conversations",
  );
  await expect(
    page.locator(".welcome-chat").getByRole("button", { name: "New chat" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".messenger")).toBeVisible();
  await expect(page.locator(".welcome-chat")).toBeVisible();
});

test("a deleted account with a cached session goes back to sign-in", async ({
  page,
}) => {
  await openOtpForm(page);
  await page.locator(".otp-boxes input").first().fill("012345");
  await button(page, "Verify OTP").click();
  await expect(page.locator(".messenger")).toBeVisible();
  await page.route("https://snapgram.test/rest/v1/profiles**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("https://snapgram.test/auth/v1/logout**", (route) =>
    route.fulfill({ status: 403, json: { message: "Session missing" } }),
  );
  await page.reload();
  await expect(page.locator(".start")).toBeVisible();
  await expect(page.locator(".messenger")).toHaveCount(0);
});

test("OTP resend resets digits and users can change email", async ({
  page,
}) => {
  await page.clock.install();
  const requests = await openOtpForm(page);
  const first = page.locator(".otp-boxes input").first();
  await first.fill("123456");
  await page.clock.fastForward(61000);
  await page.getByRole("button", { name: /Resend OTP/ }).click();
  await expect(first).toHaveValue("");
  expect(requests).toHaveLength(2);
  await button(page, "Change email").click();
  await expect(page.locator("input[type=email]")).toHaveValue(
    "otp@example.test",
  );
});

test("rate-limited OTP stays on the email step", async ({ page }) => {
  await openOtpForm(page, { rateLimited: true });
  await expect(page.getByRole("alert")).toContainText("Too many attempts");
  await expect(page.locator(".otp-boxes")).toHaveCount(0);
});

test.describe("Android chat", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 780 },
  });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.androidBridge = {};
      window.Capacitor = { PluginHeaders: [] };
    });
    await openOtpForm(page);
    const messages = ["See you soon!", "Meet at the gate?"].map((body, i) => ({
      id: 3 - i,
      sender_id: i ? "friend" : "test-user",
      chat_id: "chat0",
      body,
      created_at: new Date(Date.now() - i * 60000).toISOString(),
    }));
    messages.push({
      id: 1,
      sender_id: "friend",
      chat_id: "chat0",
      body: "Voice note",
      created_at: new Date(Date.now() - 120000).toISOString(),
      attachment: { kind: "voice", mime: "audio/webm", size: 4 },
    });
    await page.route("**/rest/v1/chat_members**", (route) =>
      route.fulfill({
        json: ["Arun", "Maya"].map((display_name, i) => ({
          chat_id: "chat" + i,
          activity: 10 - i,
          peer: { display_name, snapgram_id: display_name + "_001" },
          last: { ...messages[0], chat_id: "chat" + i },
        })),
      }),
    );
    await page.route("**/rest/v1/messages**", (route) =>
      route.fulfill({ json: messages }),
    );
    await page.route("**/rest/v1/rpc/**", (route) =>
      route.fulfill({ json: {} }),
    );
    await page.locator(".otp-boxes input").first().fill("012345");
    await button(page, "Verify OTP").click();
    await expect(page.locator(".entry")).toHaveCount(2);
  });

  test("pin and favourite survive reload and fit the narrow inbox", async ({
    page,
  }) => {
    const chats = page.locator(".entry");
    const session = await page.context().newCDPSession(page);
    const box = await chats.last().boundingBox();
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + 80, y: box.y + 30 }],
    });
    await expect(button(page, "Pin chat")).toBeVisible();
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await button(page, "Pin chat").click();
    await expect(chats.first()).toContainText("Maya");
    await chats.first().click({ button: "right" });
    await button(page, "Add to favourites").click();
    await page.reload();
    await expect(chats.first()).toContainText("Maya");
    for (const width of [320, 360, 375, 412]) {
      await page.setViewportSize({ width, height: 610 });
      await expect(button(page, "Archived")).toBeInViewport({ ratio: 1 });
    }
    await button(page, "Favourites").click();
    await expect(chats).toHaveCount(1);
    await chats.first().click({ button: "right" });
    await button(page, "Remove from favourites").click();
    await expect(chats).toHaveCount(0);
    await button(page, "All").click();
    await chats.first().click({ button: "right" });
    await button(page, "Unpin chat").click();
    await expect(chats.first()).toContainText("Arun");
  });

  test("quick replies are editable, saved locally and inserted as drafts", async ({
    page,
  }) => {
    const sends = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/send_message")) sends.push(req);
    });
    const open = async () => page.locator(".entry").first().click();
    await open();
    await button(page, "Quick replies").click();
    await button(page, "New quick reply").click();
    await page.getByLabel("Shortcut", { exact: true }).fill("/hours");
    await page.getByLabel("Reply text").fill("Open at 9");
    await button(page, "Save reply").click();
    await button(page, "Edit /hours").click();
    await page.getByLabel("Reply text").fill("Open at 10");
    await button(page, "Save reply").click();
    await expect(page.locator(".shortcut").first()).toContainText("Open at 10");
    await page.reload();
    await open();
    const input = page.locator(".composer textarea");
    await input.fill("/hour");
    await button(page, "Quick replies /hour").click();
    await expect(page.locator(".shortcut")).toHaveCount(1);
    await page.locator(".shortcut").click();
    await expect(input).toHaveValue("Open at 10");
    await input.press("End");
    await input.press("Enter");
    await expect(input).toHaveValue("Open at 10\n");
    await button(page, "Back to chats").click();
    await expect(page.locator(".entry").first()).toContainText(
      "Draft · Open at 10",
    );
    await open();
    await input.fill("");
    await button(page, "Quick replies").click();
    await button(page, "Delete /hours").click();
    await button(page, "Delete reply").click();
    await expect(button(page, "Edit /hours")).toHaveCount(0);
    expect(sends).toHaveLength(0);
  });

  test("voice note speeds control the audio element", async ({ page }) => {
    await page.route("**/functions/v1/snapgram-media", (route) =>
      route.fulfill({
        contentType: "application/octet-stream",
        body: Buffer.alloc(4),
      }),
    );
    await page.locator(".entry").first().click();
    await button(page, "Voice note").click();
    for (const rate of [1.5, 2, 1]) {
      await button(page, rate + "×").click();
      await expect(page.locator("audio")).toHaveJSProperty(
        "playbackRate",
        rate,
      );
    }
  });

  test("jump to latest and rotate without losing a draft", async ({ page }) => {
    await page.route("**/rest/v1/messages**", (route) =>
      route.fulfill({
        json: Array.from({ length: 25 }, (_, i) => ({
          id: 25 - i,
          chat_id: "chat1",
          body: "Message " + (25 - i),
          sender_id: "friend",
          created_at: new Date(Date.now() - i * 1000).toISOString(),
        })),
      }),
    );
    await page.locator(".entry").last().click();
    const latest = page.getByText("Message 25", { exact: true });
    await expect(latest).toBeInViewport();
    await page.locator(".messages").evaluate((el) => (el.scrollTop = 0));
    await button(page, "Jump to latest").click();
    await expect(latest).toBeInViewport();
    const input = page.locator(".composer textarea");
    await input.fill("Draft while rotating");
    for (const [width, height] of [
      [825, 375],
      [768, 1024],
      [320, 350],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(input).toHaveValue("Draft while rotating");
      await expect(button(page, "Send")).toBeInViewport({ ratio: 1 });
      await expect(latest).toBeInViewport();
    }
  });

  test("touch swipe quotes a message and info shows unconfirmed receipts", async ({
    page,
  }) => {
    await page.locator(".entry").first().click();
    await expect(button(page, "Camera")).toBeVisible();
    const bubble = page
      .locator(".bubble")
      .filter({ hasText: "Meet at the gate?" });
    await expect(bubble).toBeVisible();
    const box = await bubble.boundingBox();
    const session = await page.context().newCDPSession(page);
    async function swipe(distance) {
      const point = { x: box.x + 18, y: box.y + 14 };
      for (const [type, touchPoints] of [
        ["touchStart", [point]],
        ["touchMove", [{ ...point, x: point.x + distance }]],
        ["touchEnd", []],
      ]) {
        await session.send("Input.dispatchTouchEvent", { type, touchPoints });
      }
    }
    await swipe(32);
    await expect(page.locator(".replying")).toHaveCount(0);
    await swipe(74);
    await expect(page.locator(".replying")).toContainText("Meet at the gate?");
    await button(page, "Cancel").click();
    await page.locator(".bubble.mine").click({ button: "right" });
    await button(page, "Message info").click();
    await expect(page.locator(".receipts")).toContainText("Unconfirmed");
  });
});
