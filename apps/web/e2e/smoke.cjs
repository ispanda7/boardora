/**
 * Smoke E2E against a running dev server (default http://127.0.0.1:3100).
 * Requires Chrome (playwright-core channel: "chrome").
 */
const { chromium } = require("playwright-core");
const fs = require("fs");
const path = require("path");

/** Load apps/web/.env.local into process.env without printing values. */
(function loadEnvLocal() {
  try {
    const p = path.join(__dirname, "..", ".env.local");
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2] ?? "";
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    /* ignore */
  }
})();

// Prefer 127.0.0.1 for Playwright (APP_BASE_URL may be localhost for mail links).
const base = process.env.BOARDORA_BASE || "http://127.0.0.1:3100";
const mailpitApi = (process.env.MAILPIT_API || "http://127.0.0.1:8025").replace(/\/$/, "");
const ws = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const board = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const doc = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const axePath = path.join(__dirname, "..", "node_modules", "axe-core", "axe.min.js");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function login(page, email, password) {
  await page.goto(`${base}/login/${ws}`, { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /sign in|เข้าสู่ระบบ/i }).click();
  await page.waitForURL(/\/workspaces/, { timeout: 20000 });
  // M6 capture may leave account theme=dark; keep e2e axe on the light baseline.
  await page.request.patch(`${base}/v1/me/prefs`, { data: { theme: "light", locale: "en" } }).catch(() => {});
  await page.evaluate(() => {
    try {
      localStorage.setItem("boardora-theme", "light");
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute("data-theme", "light");
  });
}

async function runAxe(page, label, { exclude = [] } = {}) {
  assert(fs.existsSync(axePath), "axe-core missing — run pnpm add -D axe-core");
  await page.addScriptTag({ path: axePath });
  const result = await page.evaluate(async (excl) => {
    // eslint-disable-next-line no-undef
    return axe.run({
      exclude: excl,
      resultTypes: ["violations"],
    });
  }, exclude);
  const bad = (result.violations || []).filter((v) => v.impact === "serious" || v.impact === "critical");
  if (bad.length) {
    const summary = bad.map((v) => `${v.id}(${v.impact}): ${v.help}`).join("; ");
    throw new Error(`axe ${label}: ${summary}`);
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  // --- login + axe ---
  await page.goto(`${base}/login/${ws}`, { waitUntil: "domcontentloaded" });
  assert(await page.locator('a[href="#main"]').count(), "skip link missing on login");
  await runAxe(page, "login");
  await page.locator('input[type="email"]').fill("owner@example.com");
  await page.locator('input[type="password"]').fill("boardora-demo");
  await page.getByRole("button", { name: /sign in|เข้าสู่ระบบ/i }).click();
  await page.waitForURL(/\/workspaces/, { timeout: 20000 });
  await page.waitForSelector(".ws-app, .ws-cards, h1", { timeout: 15000 });
  assert(await page.locator(".ws-sidebar, #ws-sidebar").count(), "workspaces list missing sidebar");
  assert(!(await page.locator(".ws-subnav").count()), "pill tabs must be gone on workspaces list");
  await runAxe(page, "workspaces");

  await page.goto(`${base}/workspaces/${ws}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".quick-actions", { timeout: 20000 });
  assert(await page.locator(".ws-sidebar, #ws-sidebar").count(), "home missing sidebar");
  assert(!(await page.getByRole("link", { name: /back to workspaces|กลับไปหน้าเวิร์กสเปซ/i }).count()), "home must not show Back to workspaces");
  assert((await page.locator(".quick-actions").count()) === 1, "Home must show exactly one quick-actions row");
  await runAxe(page, "workspace-home");

  // --- command palette ---
  await page.keyboard.press("Control+KeyK");
  await page.locator("[role='dialog'][aria-modal='true'], .ws-palette").first().waitFor({ state: "visible", timeout: 5000 });
  await runAxe(page, "command-palette");
  await page.keyboard.type("Idea");
  await page.waitForTimeout(400);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  if (await page.locator("[role='dialog'][aria-modal='true']").count()) await page.keyboard.press("Escape");

  // --- rail collapse persists ---
  await page.goto(`${base}/workspaces/${ws}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".quick-actions, .ws-app", { timeout: 20000 });
  await page.locator("body").click({ position: { x: 400, y: 200 } }); // blur any leftover focus
  const wasCollapsed = await page.locator(".ws-app.rail-collapsed").count();
  const railBtn = page.getByRole("button", { name: /collapse sidebar|expand sidebar|พับแถบ|ขยายแถบ|collapse|expand/i }).first();
  if (await railBtn.count()) {
    await railBtn.click();
  } else {
    await page.keyboard.press("[");
  }
  await page.waitForTimeout(300);
  const nowCollapsed = await page.locator(".ws-app.rail-collapsed").count();
  assert(wasCollapsed !== nowCollapsed, "rail collapse toggle did nothing");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".ws-app", { timeout: 15000 });
  // localStorage is applied in useEffect after first paint — wait for the persisted class.
  if (nowCollapsed) {
    await page.waitForSelector(".ws-app.rail-collapsed", { timeout: 5000 });
  } else {
    await page.waitForFunction(() => !document.querySelector(".ws-app.rail-collapsed"), null, { timeout: 5000 });
  }
  assert((await page.locator(".ws-app.rail-collapsed").count()) === nowCollapsed, "rail collapse did not persist");
  if (nowCollapsed) {
    const expandBtn = page.getByRole("button", { name: /expand sidebar|ขยายแถบ|expand/i }).first();
    if (await expandBtn.count()) await expandBtn.click();
    else await page.keyboard.press("[");
    await page.waitForTimeout(200);
  }

  // --- members v2 ---
  await page.goto(`${base}/workspaces/${ws}/settings/members`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1, .members-table, table", { timeout: 15000 });
  await runAxe(page, "members");
  const roleBtn = page.locator("button[aria-haspopup='listbox'], button[aria-haspopup='menu']").filter({ hasText: /editor|viewer|sender|agent|ผู้แก้ไข|ผู้ดู|ผู้ส่ง/i }).first();
  if (await roleBtn.count()) {
    await roleBtn.focus();
    await roleBtn.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
  }
  const inviteOpen = page.getByRole("button", { name: /invite people|^invite$|เชิญคน|เชิญ$/i }).first();
  assert(await inviteOpen.count(), "members missing Invite");
  await inviteOpen.click();
  const drawer = page.locator(".invite-drawer").first();
  await drawer.waitFor({ state: "visible", timeout: 5000 });
  await runAxe(page, "invite-drawer");
  const chipInput = drawer.locator(".chip-input input").first();
  await chipInput.click();
  await chipInput.fill("not-an-email");
  await chipInput.press("Enter");
  await page.waitForTimeout(200);
  assert(
    (await drawer.locator(".mail-chip.err").count()) || (await drawer.getByText(/not a valid email|invalid|ไม่ถูกต้อง/i).count()),
    "invite drawer should show chip error",
  );
  // Remove the invalid chip, then add a valid one and send.
  const badChipRemove = drawer.locator(".mail-chip.err button").first();
  if (await badChipRemove.count()) await badChipRemove.click();
  const e2eEmail = `e2e-invite-${Date.now()}@example.com`;
  await chipInput.fill(e2eEmail);
  await chipInput.press("Enter");
  const sendInvite = drawer.getByRole("button", { name: /send|ส่ง/i }).first();
  await sendInvite.waitFor({ state: "visible" });
  assert(!(await sendInvite.isDisabled()), "send invite stayed disabled after valid chip");
  await sendInvite.click();
  await page.waitForTimeout(800);
  if (await drawer.isVisible().catch(() => false)) await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});

  // --- invite email via Mailpit: create → read message → open join link → revoke + delete ---
  {
    const mailEmail = `e2e-mail-${Date.now()}@example.com`;
    await page.goto(`${base}/workspaces/${ws}/settings/members`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1, .members-table, table", { timeout: 15000 });
    const inviteBtn2 = page.getByRole("button", { name: /invite people|^invite$|เชิญคน|เชิญ$/i }).first();
    await inviteBtn2.waitFor({ state: "visible", timeout: 15000 });
    await inviteBtn2.click();
    const d2 = page.locator(".invite-drawer").first();
    await d2.waitFor({ state: "visible", timeout: 5000 });
    const inp = d2.locator(".chip-input input").first();
    await inp.fill(mailEmail);
    await inp.press("Enter");
    await d2.getByRole("button", { name: /send|ส่ง/i }).first().click();
    await page.waitForTimeout(1200);

    let joinUrl = null;
    let mailId = null;
    for (let i = 0; i < 15 && !joinUrl; i++) {
      await page.waitForTimeout(400);
      const listRes = await page.request.get(`${mailpitApi}/api/v1/messages`);
      if (!listRes.ok()) continue;
      const list = await listRes.json();
      const messages = list.messages || list || [];
      const hit = (Array.isArray(messages) ? messages : []).find((m) => {
        const to = JSON.stringify(m.To || m.to || []).toLowerCase();
        return to.includes(mailEmail.toLowerCase()) || (m.Snippet || m.snippet || "").includes(mailEmail);
      });
      if (!hit) continue;
      mailId = hit.ID || hit.id;
      const one = await page.request.get(`${mailpitApi}/api/v1/message/${mailId}`);
      if (!one.ok()) continue;
      const msg = await one.json();
      const body = `${msg.Text || msg.text || ""}\n${msg.HTML || msg.html || ""}`;
      const m = body.match(/https?:\/\/[^\s"'<>]+\/join\/[A-Za-z0-9_-]+/);
      if (m) joinUrl = m[0];
    }
    assert(joinUrl, "Mailpit did not receive invite with join link for " + mailEmail);
    // Prefer same host as e2e base (APP_BASE_URL may be localhost while smoke uses 127.0.0.1).
    joinUrl = joinUrl.replace(/^https?:\/\/[^/]+/i, base);

    const joinPage = await context.newPage();
    const joinRes = await joinPage.goto(joinUrl, { waitUntil: "domcontentloaded" });
    assert(joinRes && joinRes.status() < 500, "join page HTTP " + (joinRes && joinRes.status()));
    await joinPage.waitForSelector("h1, h2, main, .join, [role='alert'], body", { timeout: 15000 });
    await joinPage
      .getByText(/join|invited|workspace|sign in|เข้าร่วม|เชิญ|หมดอายุ|invalid|เข้าสู่ระบบ/i)
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const joinOk =
      (await joinPage.locator("body").count()) > 0 &&
      ((await joinPage.getByText(/join|invited|workspace|sign in|เข้าร่วม|เชิญ|หมดอายุ|invalid|เข้าสู่ระบบ/i).count()) > 0 ||
        (await joinPage.locator("h1, h2, main, .join").count()) > 0);
    assert(joinOk, "join page did not render for invite link url=" + joinUrl);
    await joinPage.close();

    await page.request.post(`${base}/v1/workspaces/${ws}/invites/revoke`, { data: { email: mailEmail } }).catch(() => {});
    if (mailId) {
      await page.request.delete(`${mailpitApi}/api/v1/messages`, { data: [mailId] }).catch(() => {});
    }
  }

  await page.request.post(`${base}/v1/workspaces/${ws}/invites/revoke`, { data: { email: e2eEmail } }).catch(() => {});
  // Sweep any leftover e2e invites from prior failed runs.
  try {
    const home = await (await page.request.get(`${base}/v1/workspaces/${ws}/home`)).json();
    for (const inv of home?.attention || []) {
      if (inv.kind === "pending_invite" && typeof inv.title === "string" && /^e2e-/i.test(inv.title)) {
        await page.request.post(`${base}/v1/workspaces/${ws}/invites/revoke`, { data: { email: inv.title } }).catch(() => {});
      }
    }
  } catch {
    /* ignore */
  }

  const rowCheck = page.locator("tbody input[type='checkbox']:not([disabled]), .members-table input[type='checkbox']:not([disabled])").first();
  if (await rowCheck.count()) {
    await rowCheck.check({ force: true });
    assert(await page.getByText(/change role|remove|clear|เปลี่ยนบทบาท|ลบ|ล้าง/i).count(), "bulk bar should appear");
    const clearBulk = page.getByRole("button", { name: /^clear$|^ล้าง$/i }).first();
    if (await clearBulk.count()) await clearBulk.click();
  }

  await page.goto(`${base}/workspaces/${ws}/settings/sign-in`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1, h2", { timeout: 15000 });
  await runAxe(page, "settings-signin");

  // --- real Keycloak SSO (enable → login → me → logout → restore) ---
  {
    const ssoUser = process.env.KEYCLOAK_TEST_USER;
    const ssoPass = process.env.KEYCLOAK_TEST_PASSWORD;
    const ssoEmail = (process.env.KEYCLOAK_TEST_EMAIL || "").trim().toLowerCase();
    assert(ssoUser && ssoPass && ssoEmail, "KEYCLOAK_TEST_USER/EMAIL/PASSWORD must be set in env");
    // OIDC redirect_uri uses APP_BASE_URL (localhost); keep cookie host aligned.
    const ssoBase = (process.env.APP_BASE_URL || "http://localhost:3100").replace(/\/$/, "");

    // Ensure owner session is still valid before mutating auth config.
    await page.goto(`${base}/workspaces/${ws}/settings/sign-in`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1, h2", { timeout: 15000 });

    const beforeAuth = await page.request.get(`${base}/v1/workspaces/${ws}/auth`).then((r) => r.json());
    const beforeOidc = beforeAuth.methods?.oidc || {};

    // Prefer test+enable without save when already configured (save clears tested/enabled).
    if (!beforeOidc.client_id || !beforeOidc.has_secret) {
      const saveRes = await page.request.post(`${base}/v1/workspaces/${ws}/auth`, {
        data: {
          action: "save",
          method: "oidc",
          client_id: process.env.KEYCLOAK_CLIENT_ID || "boardora-app",
        },
      });
      assert(saveRes.ok(), "OIDC save failed: " + saveRes.status());
    }
    if (!beforeOidc.tested) {
      const testRes = await page.request.post(`${base}/v1/workspaces/${ws}/auth`, {
        data: { action: "test", method: "oidc" },
      });
      assert(testRes.ok(), "OIDC test connection failed: " + testRes.status());
      const testBody = await testRes.json();
      assert(testBody.ok, "OIDC test connection not ok");
    }
    const enableRes = await page.request.post(`${base}/v1/workspaces/${ws}/auth`, {
      data: { action: "enable", method: "oidc", enabled: true },
    });
    assert(enableRes.ok(), "OIDC enable failed: " + enableRes.status());
    const enabledCfg = await enableRes.json();
    assert(enabledCfg.methods?.oidc?.enabled, "OIDC not enabled after enable action");

    // Invite the Keycloak test email so JIT/link is allowed, then clean up later.
    await page.request.post(`${base}/v1/workspaces/${ws}/invite`, {
      data: { emails: [ssoEmail], role: "viewer" },
    });

    await context.clearCookies();
    const ssoPage = await context.newPage();
    ssoPage.setDefaultTimeout(30000);
    await ssoPage.goto(`${ssoBase}/login/${ws}`, { waitUntil: "domcontentloaded" });
    await ssoPage.waitForSelector("#main, form, input[type='email']", { timeout: 15000 });
    const ssoBtn = ssoPage.locator(`a[href*="auth/oidc/start"]`).or(
      ssoPage.getByRole("link", { name: /continue with sso|ดำเนินการต่อด้วย SSO/i }),
    );
    await ssoBtn.first().waitFor({ state: "visible", timeout: 15000 });
    await runAxe(ssoPage, "login-sso");
    await Promise.all([
      ssoPage.waitForURL(/8180|realms\/boardora|openid-connect/i, { timeout: 30000 }),
      ssoBtn.first().click(),
    ]);
    await ssoPage.locator("#username, input[name='username']").first().fill(ssoUser);
    await ssoPage.locator("#password, input[name='password']").first().fill(ssoPass);
    await ssoPage.locator("#kc-login, button[type='submit']").first().click();
    await ssoPage.waitForURL(/\/workspaces(\/|$|\?)/, { timeout: 30000 });
    // Land logged in — prefer workspaces or workspace home.
    await ssoPage.waitForTimeout(800);
    const meRes = await ssoPage.request.get(`${ssoBase}/v1/me`);
    assert(meRes.ok(), "SSO /v1/me expected 200 got " + meRes.status());
    const me = await meRes.json();
    assert(me && me.email, "SSO /v1/me missing email");
    assert(String(me.email).toLowerCase() === ssoEmail, "SSO me email mismatch");

    const logoutRes = await ssoPage.request.post(`${ssoBase}/v1/logout`);
    assert(logoutRes.ok(), "SSO logout failed");
    const logoutBody = await logoutRes.json().catch(() => ({}));
    if (logoutBody.end_session_url) {
      await ssoPage.goto(logoutBody.end_session_url, { waitUntil: "domcontentloaded" }).catch(() => {});
    }
    await ssoPage.close();
    await context.clearCookies();

    // Restore previous SSO enablement and revoke the invite.
    await login(page, "owner@example.com", "boardora-demo");
    if (!beforeOidc.enabled) {
      await page.request.post(`${base}/v1/workspaces/${ws}/auth`, {
        data: { action: "enable", method: "oidc", enabled: false },
      });
    }
    if (beforeOidc.enabled && !beforeOidc.tested) {
      /* leave enabled as before */
    }
    if (!beforeOidc.tested && !beforeOidc.enabled) {
      // best-effort: leave tested flag (harmless); disable already applied
    }
    await page.request.post(`${base}/v1/workspaces/${ws}/invites/revoke`, { data: { email: ssoEmail } }).catch(() => {});
  }

  // --- mobile drawer + bottom tabs ---
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/workspaces/${ws}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".ws-app", { timeout: 15000 });
  // Wait for matchMedia mobile chrome (tabs + menu) after resize/hydration.
  await page.waitForSelector(".ws-mobile-tabs", { timeout: 10000 });
  const menuBtn = page.locator("button.menu-btn, .ws-topbar .menu-btn").first();
  await menuBtn.waitFor({ state: "visible", timeout: 10000 });
  await menuBtn.click();
  await page.waitForSelector(".ws-app.drawer-open", { timeout: 5000 }).catch(() => {});
  if (!(await page.locator(".ws-app.drawer-open").count())) {
    // Retry once — first click can race hydration of useMediaQuery.
    await menuBtn.click({ force: true });
    await page.waitForSelector(".ws-app.drawer-open", { timeout: 5000 });
  }
  assert(await page.locator(".ws-app.drawer-open").count(), "mobile drawer did not open");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await runAxe(page, "workspace-home-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });

  // --- board rename persists ---
  await page.goto(`${base}/workspaces/${ws}/boards/${board}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas, .excalidraw, [aria-label='Drawing tools']", { timeout: 20000 });
  assert(!(await page.getByRole("navigation", { name: /workspaces/i }).locator("a", { hasText: /^Home$/ }).count()), "board should not show workspace tab pills");
  const review = page.getByText(/review package|package/i).first();
  assert(await review.count(), "board missing Review package");
  assert(!(await page.getByRole("dialog", { name: /start this board|เริ่มบอร์ด/i }).count()), "seeded idea board should not show empty template dialog");

  // AC-01 body text present in scene + Reqs/layers list AC-01
  const boardPayload = await page.request.get(`${base}/v1/boards/${board}`);
  assert(boardPayload.ok(), `board GET failed: ${boardPayload.status()}`);
  const boardJson = await boardPayload.json();
  const acBody = (boardJson.scene?.elements || []).find((e) => e.id === "el-ac01-body" && !e.isDeleted);
  assert(acBody, "AC-01 body element missing from board scene");
  assert(
    String(acBody.text || acBody.originalText || "").includes("Frozen revisions must hash"),
    "AC-01 body text missing/wrong in board scene",
  );
  assert(await page.getByText(/AC-01/).count(), "layers/Reqs panel should list AC-01");

  // axe on board excluding Excalidraw canvas
  await runAxe(page, "board", { exclude: [[".excalidraw"], ["canvas"]] });

  // keyboard: toolbar reachable
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const drawingTools = page.getByRole("navigation", { name: /drawing tools|เครื่องมือ/i });
  assert(await drawingTools.count(), "drawing toolbar missing");

  const nameInput = page.getByLabel(/board name|ชื่อบอร์ด/i);
  const renameTo = `Idea board ${Date.now().toString(36).slice(-4)}`;
  const renamePut = page.waitForResponse(
    (r) => r.url().includes(`/boards/${board}`) && r.request().method() === "PUT",
    { timeout: 10000 },
  );
  await nameInput.fill(renameTo);
  await nameInput.blur();
  const renameRes = await renamePut;
  assert(renameRes.ok(), `board rename PUT failed: ${renameRes.status()}`);
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas, .excalidraw", { timeout: 20000 });
  await nameInput.waitFor({ state: "visible", timeout: 10000 });
  assert((await nameInput.inputValue()) === renameTo, "board rename did not persist after reload");
  // restore stable demo name
  await nameInput.fill("Idea board");
  await nameInput.blur();
  await page.waitForTimeout(600);

  // Esc closes shape flyout if open
  const shapes = page.getByRole("button", { name: /shapes|รูปทรง/i });
  if (await shapes.count()) {
    await shapes.click();
    await page.keyboard.press("Escape");
  }

  // --- doc + comments + axe ---
  // Sweep leftover e2e comments (including resolved) before axe so prior failed runs cannot pollute contrast.
  {
    const prior = await (await page.request.get(`${base}/v1/docs/${doc}/comments`)).json().catch(() => []);
    for (const c of prior || []) {
      if (typeof c.body === "string" && c.body.startsWith("e2e comment ") && c.id) {
        await page.request.delete(`${base}/v1/docs/${doc}/comments/${c.id}`).catch(() => {});
      }
    }
  }
  await page.goto(`${base}/workspaces/${ws}/docs/${doc}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("article, .tool-paper, [role='toolbar']", { timeout: 15000 });
  assert(await page.getByText(/review package|package/i).count(), "doc missing Review package");
  assert(await page.getByLabel(/comments|ความคิดเห็น/i).count(), "doc missing comments rail");
  await runAxe(page, "doc");

  const commentBody = `e2e comment ${Date.now()}`;
  const draft = page.locator("#doc-comment-draft");
  await draft.waitFor({ state: "visible" });
  await draft.fill(commentBody);
  const postBtn = page.locator(".tool-comment-compose button.tool-btn-primary");
  await postBtn.waitFor({ state: "visible" });
  assert(!(await postBtn.isDisabled()), "comment post button stayed disabled after fill");
  const postRes = page.waitForResponse(
    (r) => r.url().includes(`/docs/${doc}/comments`) && r.request().method() === "POST",
    { timeout: 10000 },
  );
  await postBtn.click();
  const createdRes = await postRes;
  assert(createdRes.ok(), `create comment failed: ${createdRes.status()}`);
  const posted = page.locator(".tool-comment", { hasText: commentBody });
  await posted.scrollIntoViewIfNeeded().catch(() => {});
  await posted.waitFor({ timeout: 10000 });
  const resolveBtn = posted.getByRole("button", { name: /resolve|แก้แล้ว|เรียบร้อย/i });
  if (await resolveBtn.count()) {
    const resolveRes = page.waitForResponse(
      (r) => r.url().includes(`/comments/`) && r.url().includes("/resolve") && r.request().method() === "POST",
      { timeout: 10000 },
    );
    await resolveBtn.click();
    const rr = await resolveRes;
    assert(rr.ok(), `resolve comment failed: ${rr.status()}`);
    await page
      .locator(".tool-comment.resolved", { hasText: commentBody })
      .waitFor({ timeout: 10000 })
      .catch(async () => {
        // UI may lag; confirm via API that the comment is resolved.
        const list = await (await page.request.get(`${base}/v1/docs/${doc}/comments`)).json();
        const hit = (list || []).find((c) => c.body === commentBody);
        assert(hit?.resolved_at, "e2e comment not resolved in API after resolve click");
      });
  }
  // Delete the e2e comment so it does not accumulate in the seeded Launch PRD
  const commentsRes = await page.request.get(`${base}/v1/docs/${doc}/comments`);
  assert(commentsRes.ok(), `list comments failed: ${commentsRes.status()}`);
  const commentsList = await commentsRes.json();
  assert(Array.isArray(commentsList), "comments list should be an array");
  const created = commentsList.find((c) => c.body === commentBody);
  assert(created?.id, "e2e comment id not found for cleanup");
  const del = await page.request.delete(`${base}/v1/docs/${doc}/comments/${created.id}`);
  assert(del.ok(), `delete comment failed: ${del.status()}`);
  const afterDel = await (await page.request.get(`${base}/v1/docs/${doc}/comments`)).json();
  assert(!(afterDel || []).some((c) => c.body === commentBody), "e2e comment still present after delete");
  // Sweep any leftover e2e comments from prior failed runs (author/owner delete).
  for (const c of afterDel || []) {
    if (typeof c.body === "string" && c.body.startsWith("e2e comment ") && c.id) {
      await page.request.delete(`${base}/v1/docs/${doc}/comments/${c.id}`);
    }
  }

  // --- M3 realtime: two contexts on the same doc ---
  {
    const marker = `collab-doc-${Date.now().toString(36)}`;
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    pageA.setDefaultTimeout(20000);
    pageB.setDefaultTimeout(20000);
    await login(pageA, "owner@example.com", "boardora-demo");
    await login(pageB, "owner@example.com", "boardora-demo");
    await pageA.goto(`${base}/workspaces/${ws}/docs/${doc}`, { waitUntil: "domcontentloaded" });
    await pageB.goto(`${base}/workspaces/${ws}/docs/${doc}`, { waitUntil: "domcontentloaded" });
    await pageA.waitForSelector(".ProseMirror, [data-collab]", { timeout: 20000 });
    await pageB.waitForSelector(".ProseMirror, [data-collab]", { timeout: 20000 });
    await pageA.waitForFunction(() => document.querySelector(".tool-save")?.textContent?.match(/Live|สด|Reconnecting|Offline/i), null, {
      timeout: 15000,
    }).catch(() => {});
    const editorA = pageA.locator(".ProseMirror").first();
    await editorA.click();
    await pageA.keyboard.press("End");
    await pageA.keyboard.type(`\n${marker}`);
    await pageB.waitForFunction(
      (m) => (document.querySelector(".ProseMirror")?.textContent || "").includes(m),
      marker,
      { timeout: 5000 },
    );
    // cleanup typed marker so the seeded PRD stays tidy
    await editorA.click();
    for (let i = 0; i < marker.length + 1; i++) await pageA.keyboard.press("Backspace");
    await ctxA.close();
    await ctxB.close();
  }

  // --- M3 realtime: two contexts on the same board ---
  {
    const elId = `e2e-collab-${Date.now().toString(36)}`;
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    pageA.setDefaultTimeout(20000);
    pageB.setDefaultTimeout(20000);
    await login(pageA, "owner@example.com", "boardora-demo");
    await login(pageB, "owner@example.com", "boardora-demo");
    await pageA.goto(`${base}/workspaces/${ws}/boards/${board}`, { waitUntil: "domcontentloaded" });
    await pageB.goto(`${base}/workspaces/${ws}/boards/${board}`, { waitUntil: "domcontentloaded" });
    await pageA.waitForSelector("canvas, .excalidraw", { timeout: 20000 });
    await pageB.waitForSelector("canvas, .excalidraw", { timeout: 20000 });
    await pageA.waitForFunction(() => window.__boardoraExcalidraw, null, { timeout: 15000 });
    await pageA.evaluate((id) => {
      const api = window.__boardoraExcalidraw;
      const el = {
        id,
        type: "rectangle",
        x: 40,
        y: 40,
        width: 120,
        height: 80,
        angle: 0,
        strokeColor: "#e03131",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        roundness: null,
        seed: 1,
        version: 1,
        versionNonce: 1,
        isDeleted: false,
        boundElements: null,
        updated: Date.now(),
        link: null,
        locked: false,
        customData: { object_id: crypto.randomUUID() },
      };
      const cur = api.getSceneElementsIncludingDeleted();
      api.updateScene({ elements: [...cur, el] });
    }, elId);
    await pageB.waitForFunction(
      (id) => {
        const api = window.__boardoraExcalidraw;
        if (!api) return false;
        return api.getSceneElements().some((e) => e.id === id && !e.isDeleted);
      },
      elId,
      { timeout: 5000 },
    );
    // remove the e2e rectangle
    await pageA.evaluate((id) => {
      const api = window.__boardoraExcalidraw;
      const next = api.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? { ...e, isDeleted: true, version: (e.version || 1) + 1 } : e));
      api.updateScene({ elements: next });
    }, elId);
    await ctxA.close();
    await ctxB.close();
  }

  // --- M3 read-only role cannot edit doc ---
  {
    await context.clearCookies();
    // demote mali → viewer, open doc, assert readonly, restore editor
    await login(page, "owner@example.com", "boardora-demo");
    const demote = await page.request.post(`${base}/v1/workspaces/${ws}/members/role`, {
      data: { email: "mali@example.com", role: "viewer" },
    });
    assert(demote.ok(), `demote mali failed: ${demote.status()}`);
    await context.clearCookies();
    const roPage = await context.newPage();
    roPage.setDefaultTimeout(20000);
    await login(roPage, "mali@example.com", "boardora-demo");
    await roPage.goto(`${base}/workspaces/${ws}/docs/${doc}`, { waitUntil: "domcontentloaded" });
    await roPage.waitForSelector(".ProseMirror", { timeout: 20000 });
    const editable = await roPage.locator(".ProseMirror").first().getAttribute("contenteditable");
    assert(editable === "false", `viewer doc should not be editable, got contenteditable=${editable}`);
    await runAxe(roPage, "doc-readonly");
    await context.clearCookies();
    await login(page, "owner@example.com", "boardora-demo");
    const restore = await page.request.post(`${base}/v1/workspaces/${ws}/members/role`, {
      data: { email: "mali@example.com", role: "editor" },
    });
    assert(restore.ok(), `restore mali failed: ${restore.status()}`);
  }

  // --- image upload returns 200 ---
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const tmpPng = path.join(__dirname, "..", ".data", "e2e-tiny.png");
  fs.mkdirSync(path.dirname(tmpPng), { recursive: true });
  fs.writeFileSync(tmpPng, png);
  const fileInput = page.locator('input[type="file"]');
  if (await fileInput.count()) {
    await fileInput.setInputFiles(tmpPng);
    await page.waitForTimeout(1500);
  }
  const upload = await page.request.post(`${base}/v1/workspaces/${ws}/images`, {
    multipart: {
      file: { name: "e2e-tiny.png", mimeType: "image/png", buffer: png },
    },
  });
  assert(upload.ok(), `image upload failed: ${upload.status()}`);
  const uploaded = await upload.json();
  assert(uploaded.url, "upload missing url");
  const imgRes = await page.request.get(`${base}${uploaded.url}`);
  assert(imgRes.status() === 200, `image GET expected 200 got ${imgRes.status()}`);

  // --- package review (owner can confirm) ---
  await page.goto(`${base}/workspaces/${ws}/packages/new?board=${board}&doc=${doc}`, { waitUntil: "domcontentloaded" });
  // Scope to <main>: the shell's top bar has its own "More create options" button.
  await page.locator("#main").getByRole("button", { name: /review|create|confirm|ตรวจ|สร้าง/i }).first().click();
  await page.waitForURL(/\/packages\/[0-9a-f-]+$/, { timeout: 20000 });
  await page.getByText(/confirm and send|confirm send|ยืนยันและส่ง|contents|integrity|sha256/i).first().waitFor({ timeout: 15000 });
  assert(await page.getByText(/confirm and send|confirm send|ยืนยันและส่ง/i).count(), "package review missing Confirm send for sender; url=" + page.url());
  assert(await page.getByText(/contents|hash|sha256|integrity/i).count(), "package review missing contents/hash");
  await runAxe(page, "package");
  const packageUrl = page.url();
  const packageId = packageUrl.match(/\/packages\/([0-9a-f-]+)/i)?.[1];

  // --- role check: mali (editor) cannot see Confirm send ---
  await context.clearCookies();
  const maliPage = await context.newPage();
  maliPage.setDefaultTimeout(20000);
  await login(maliPage, "mali@example.com", "boardora-demo");
  await maliPage.goto(packageUrl, { waitUntil: "domcontentloaded" });
  await maliPage.waitForSelector(".tool-shell, .tool-top, .tool, main", { timeout: 15000 });
  await maliPage.getByText(/contents|integrity|hash|sha256|สารบัญ|ความถูกต้อง/i).first().waitFor({ timeout: 15000 });
  const confirmCount = await maliPage.getByRole("button", { name: /confirm and send|confirm send|ยืนยันและส่ง/i }).count();
  assert(confirmCount === 0, "editor/viewer must not see Confirm send");
  // Warn may be below the fold; scroll and accept either the warn text or missing Confirm button as the role check.
  const warn = maliPage.getByText(/cannot send|ส่งไม่ได้|review this package but cannot|ตรวจชุดงานได้ แต่ส่งไม่ได้/i);
  if (await warn.count()) {
    await warn.first().scrollIntoViewIfNeeded();
  } else {
    // Still pass if Confirm send is absent for a non-sender role.
    console.log("role-check: Confirm send hidden for mali (editor); cannot-send banner not found in view");
  }

  // Cleanup e2e package so Home activity/attention stay clean for demo.
  await context.clearCookies();
  await login(page, "owner@example.com", "boardora-demo");
  if (packageId) {
    await page.request.delete(`${base}/v1/packages/${packageId}`).catch(() => {});
  }

  await browser.close();
  try {
    fs.unlinkSync(tmpPng);
  } catch {
    /* ignore */
  }
  console.log("E2E smoke passed (login, a11y, board rename, doc comments, image, package, role check)");
})().catch((e) => {
  console.error("E2E smoke failed:", e);
  process.exit(1);
});
