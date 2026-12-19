import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
const port = 3197,
  origin = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  NODE_ENV: "production",
  POMAR_ENVIRONMENT: "production",
  POMAR_BILLING_ENABLED: "false",
  POMAR_MEDIA_ENABLED: "false",
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
  POMAR_OWNER_USER_ID: "",
  NEXT_PUBLIC_APP_URL: "",
};
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);
let logs = "";
child.stdout.on("data", (chunk) => (logs += chunk));
child.stderr.on("data", (chunk) => (logs += chunk));
try {
  const ready = new Promise((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(new Error("Servidor não iniciou.")),
      15000,
    );
    const check = (chunk) => {
      if (String(chunk).includes("Ready")) {
        clearTimeout(deadline);
        resolve();
      }
    };
    child.stdout.on("data", check);
    child.on("exit", () => {
      clearTimeout(deadline);
      reject(new Error(logs));
    });
  });
  await ready;
  const root = await fetch(origin);
  assert.equal(root.status, 200);
  assert.ok((await root.text()).includes("Acesso em configuração."));
  const local = await fetch(`${origin}/local`);
  assert.equal(local.status, 404);
  const get = await fetch(`${origin}/api/workspace`);
  assert.equal(get.status, 503);
  assert.equal((await get.json()).workspace, undefined);
  const post = await fetch(`${origin}/api/commands`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: "{}",
  });
  assert.equal(post.status, 503);
  for (const path of [
    "/api/billing/charges",
    "/api/billing/reconcile",
    "/api/session",
    "/api/goals",
    "/api/profile",
    "/api/notifications/read",
    "/api/notifications/device",
    "/api/notifications/test",
    "/api/notifications/dispatch",
    "/api/webhooks/mercadopago",
    "/api/envio-vip",
    "/api/media/project",
  ]) {
    const response = await fetch(origin + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: "{}",
    });
    assert.equal(response.status, 503, path);
  }
  for (const path of ["/api/billing/status", "/api/billing/provider-status"]) {
    const status = await fetch(origin + path);
    assert.equal(status.status, 503);
    // Readiness details remain behind the owner/session/MFA check.
    assert.equal((await status.json()).code, undefined);
  }
  const goals = await fetch(origin + "/api/goals?year=2027");
  assert.equal(goals.status, 503);
  assert.ok(goals.headers.get("cache-control")?.includes("no-store"));
  assert.equal((await goals.json()).plan, undefined);
  const notices = await fetch(origin + "/api/notifications");
  assert.equal(notices.status, 503);
  const vip = await fetch(origin + "/envio-vip");
  assert.equal(vip.status, 200);
  assert.equal(vip.headers.get("referrer-policy"), "no-referrer");
  assert.ok(vip.headers.get("cache-control")?.includes("no-store"));
  const vipHtml = await vip.text();
  assert.match(
    vipHtml,
    /id="media-title"[^>]*>Envie suas<br\s*\/?><span>fotos e vídeos\.<\/span>/,
  );
  const vipDownload = await fetch(origin + "/api/media/download");
  assert.equal(vipDownload.status, 503);
  const worker = await fetch(origin + "/sw.js");
  assert.equal(worker.status, 200);
  assert.ok(worker.headers.get("cache-control").includes("no-store"));
  const manifest = await fetch(origin + "/manifest.webmanifest");
  assert.equal(manifest.status, 200);
  assert.equal((await manifest.json()).display, "standalone");
  const privateProfile = await fetch(origin + "/api/profile?path=brand");
  assert.equal(privateProfile.status, 503);
  for (const asset of ["grupo-pomar-claro.png", "grupo-pomar-escuro.png"]) {
    const response = await fetch(origin + "/brand/" + asset);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("content-type").includes("image/png"));
  }
  const callback = await fetch(
    origin + "/pagamento/retorno?status=approved&payment_id=123",
  );
  assert.equal(callback.status, 200);
  assert.ok((await callback.text()).includes("não altera o estado financeiro"));
  const preview = await fetch(origin + "/pagamento/visualizar");
  assert.equal(preview.status, 200);
  const previewHtml = await preview.text();
  assert.ok(previewHtml.includes("PRÉVIA VISUAL"));
  assert.ok(previewHtml.includes('aria-label="Forma de pagamento"'));
  assert.ok(previewHtml.includes('loading="eager"'));
  assert.ok(previewHtml.includes('fetchPriority="high"'));
  assert.ok(preview.headers.get("cache-control").includes("no-store"));
  assert.ok(
    preview.headers.get("content-security-policy").includes("'strict-dynamic'"),
  );
  const checkoutToken = "A".repeat(43);
  for (const path of [
    `/pagar/${checkoutToken}`,
    `/pagar/cliente-exemplo/${checkoutToken}`,
  ]) {
    const checkout = await fetch(origin + path + "?status=approved");
    assert.equal(checkout.status, 200);
    const checkoutHtml = await checkout.text();
    assert.ok(checkoutHtml.includes("Estamos abrindo seu pagamento."));
    assert.ok(checkoutHtml.includes("Este link não está disponível."));
    assert.ok(!checkoutHtml.includes("Pagamento confirmado!"));
    assert.equal(checkout.headers.get("referrer-policy"), "no-referrer");
  }
  for (const method of ["GET", "POST"]) {
    const response = await fetch(origin + "/api/checkout/" + checkoutToken, {
      method,
      ...(method === "POST"
        ? {
            headers: { "Content-Type": "application/json", Origin: origin },
            body: JSON.stringify({ action: "generate", amountCents: 1 }),
          }
        : {}),
    });
    assert.equal(response.status, 404);
    assert.ok(response.headers.get("cache-control").includes("no-store"));
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal((await response.json()).checkout, undefined);
  }
  const csp = root.headers.get("content-security-policy");
  assert.ok(csp.includes("'strict-dynamic'"));
  assert.ok(!csp.includes("unsafe-eval"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(root.headers.get("cache-control").includes("no-store"));
  assert.equal(root.headers.get("x-frame-options"), "DENY");
  const next = await fetch(origin);
  assert.notEqual(
    csp.match(/nonce-([^']+)/)[1],
    next.headers.get("content-security-policy").match(/nonce-([^']+)/)[1],
  );
  console.log(
    "Produção sem configuração: /local=404; APIs, cobrança e webhook sem credenciais=503; retorno não confirma pagamento; CSP com nonce único e cache privado.",
  );
} finally {
  child.kill("SIGTERM");
  await once(child, "exit").catch(() => {});
}
await import("./test-webhook-production.mjs");
