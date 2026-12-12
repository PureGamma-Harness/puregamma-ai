import { expect, test } from "@playwright/test";

test.describe("Account deep links", () => {
  test.beforeEach(async ({ page }) => {
    // Keep the client offline, including the navigation's session and plugin probes.
    await page.route("**/__dev-api/**", (route) =>
      route.fulfill({ status: 503, json: { detail: "Unavailable in fixture" } }),
    );
  });

  for (const [locale, section] of [
    ["zh", "gateway#keys"],
    ["en", "gateway#wallet"],
    ["zh", "gateway#usage"],
    ["en", "account#imessage-bind"],
  ] as const) {
    test(`signed-out /${locale}/${section} keeps its destination across account forms`, async ({ page }) => {
      await page.route("**/__dev-api/me", (route) => route.fulfill({ status: 401, json: { detail: "Signed out" } }));
      const destination = `/${locale}/${section}`;
      const [path, fragment] = destination.split("#");
      // The suite disables the middleware guard. Reproduce its redirect URL:
      // the browser retains the fragment outside the encoded returnTo query.
      await page.goto(`/${locale}/login?returnTo=${encodeURIComponent(path)}#${fragment}`);
      const main = page.getByRole("main");
      const expected = (form: string) => `/${locale}/${form}?returnTo=${encodeURIComponent(destination)}`;
      const signup = main.locator('a[href*="/signup"]');
      await expect(signup).toHaveAttribute("href", expected("signup"));
      await expect(main.locator('a[href*="/forgot-password"]')).toHaveAttribute("href", expected("forgot-password"));
      await signup.click();
      await expect(main.locator('a[href*="/login"]')).toHaveAttribute("href", expected("login"));
    });
  }

  for (const locale of ["zh", "en"] as const) {
    test(`/${locale}/account#imessage-bind stays usable when quota fails`, async ({ page, isMobile }) => {
      if (isMobile) await page.setViewportSize({ width: 320, height: 846 });
      await page.route("**/__dev-api/me", (route) => route.fulfill({ json: { user: {
        id: "account-fixture", email: "account@example.invalid", name: "Account", role: "user",
        plan: "Pro", credit_balance: 1300, auth_provider: "email", has_password: true,
      } } }));
      await page.route("**/__dev-api/api/agent/quota", (route) =>
        route.fulfill({ status: 503, json: { detail: "Quota temporarily unavailable" } }),
      );
      await page.route("**/__dev-api/notifications/imessage/config", (route) =>
        route.fulfill({ json: { official_number: "+15550100199", recipient: null, recipient_verified_at: null } }),
      );
      await page.goto(`/${locale}/account#imessage-bind`);
      const main = page.getByRole("main");
      const zh = locale === "zh";
      await expect(main.getByRole("status")).toHaveText(zh ? "暂时无法获取今日用量。" : "Daily usage is temporarily unavailable.");
      await expect(main.locator("#current-password")).toBeEditable();
      await expect(main.locator("#new-password")).toBeEditable();
      await expect(main.getByRole("button", { name: zh ? "退出登录" : "Sign out" })).toBeEnabled();
      await expect(main.locator(`a[href="/${locale}/gateway#usage"]`)).toBeVisible();
      const binding = main.locator("#imessage-bind");
      await expect(binding).toContainText("+1 (555) 010-0199");
      const recipient = binding.getByRole("textbox", { name: zh ? "iMessage 手机号或邮箱" : "iMessage phone number or email" });
      await expect(recipient).toBeEditable();
      // Content above the form grows after /me resolves. The deep link must
      // still show the actual input without any test action scrolling to it.
      await expect(recipient).toBeInViewport({ ratio: 1 });
      await expect(binding.getByRole("button", { name: zh ? "发送验证码" : "Send code" })).toBeEnabled();
    });
  }
});
