import { Hono } from "hono";
import { cors } from "hono/cors";
import { getCookie } from "hono/cookie";

type LogLevel = "debug" | "info" | "warn" | "error";
const LEVEL_WEIGHT: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function getMinLogLevel(value?: string): number {
  const key = (value || "info").toLowerCase() as LogLevel;
  return LEVEL_WEIGHT[key] ?? LEVEL_WEIGHT.info;
}

function createLogger(env: { LOG_LEVEL?: string } | undefined) {
  const min = getMinLogLevel(env?.LOG_LEVEL);
  return {
    info: (event: string, context: Record<string, unknown> = {}) => {
      if (min <= LEVEL_WEIGHT.info) console.info(event, context);
    },
    warn: (event: string, context: Record<string, unknown> = {}) => {
      if (min <= LEVEL_WEIGHT.warn) console.warn(event, context);
    },
    error: (event: string, context: Record<string, unknown> = {}) => {
      if (min <= LEVEL_WEIGHT.error) console.error(event, context);
    },
  };
}

const app = new Hono<{
  Bindings: CloudflareBindings;
  Variables: {
    deviceId: string;
    isNewDevice: boolean;
    examApiVersion: "v1" | "v2";
  };
}>();

const EXAM_DOWNLOAD_PATH = /^\/api\/(v1|v2)\/pdaotao\/exams\/[^/]+\/download\/?$/;

function resolveExamApiVersion(pathname: string): "v1" | "v2" {
  return pathname.startsWith("/api/v2/") ? "v2" : "v1";
}

app.use("*", async (c, next) => {
  const allowedOrigin = c.env.CORS_ORIGIN || "https://tidtu.pages.dev";
  const corsMiddlewareHandler = cors({
    origin: c.env.NODE_ENV === "dev" ? (origin) => origin || allowedOrigin : allowedOrigin,
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    exposeHeaders: [
      "Content-Length",
      "Content-Type",
      "Content-Disposition",
      "X-Gateway-Handled-By",
      "X-API-Version",
    ],
  });
  return corsMiddlewareHandler(c, next);
});

app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") return next();

  const url = new URL(c.req.url);
  if (EXAM_DOWNLOAD_PATH.test(url.pathname)) {
    const referer = c.req.header("Referer") || "";
    const origin = c.req.header("Origin") || "";
    const allowedOrigin = c.env.CORS_ORIGIN || "https://tidtu.pages.dev";

    const isDev = c.env.NODE_ENV === "dev";
    const isValidSource =
      referer.startsWith(allowedOrigin) ||
      origin === allowedOrigin ||
      (isDev && (referer.includes("localhost") || origin.includes("localhost")));

    if (!isValidSource && !isDev) {
      return c.json(
        {
          error: "Forbidden",
          message: "Chá»‰ Ä‘Æ°á»£c phÃ©p xem vÃ  táº£i xuá»‘ng tá»« trang web chÃ­nh thá»©c.",
        },
        403,
      );
    }
  }

  await next();
});

app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") {
    return next();
  }

  const allGetCookie = getCookie(c);
  let deviceId = allGetCookie.deviceId;
  let isNewDevice = false;
  let limitKey = "";

  if (deviceId) {
    limitKey = deviceId;
  } else {
    deviceId = crypto.randomUUID();
    isNewDevice = true;

    const clientIP = c.req.header("CF-Connecting-IP") || "anonymous";
    const userAgent = c.req.header("User-Agent") || "";
    limitKey = `anon:${clientIP}:${userAgent}`;
  }

  c.set("deviceId", deviceId);
  c.set("isNewDevice", isNewDevice);

  const { success } = await c.env.MY_RATE_LIMITER.limit({ key: limitKey });
  if (!success) {
    return c.json({ error: "Too Many Requests", message: "Rate limit exceeded" }, 429);
  }

  await next();
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// POST /api/v1/feedback
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
app.post("/api/v1/feedback", async (c) => {
  const contentType = c.req.header("Content-Type") || "";
  const isMultipart = contentType.includes("multipart/form-data");

  let type: "feedback" | "bug" = "feedback";
  let title: string | undefined;
  let content: string;
  let turnstileToken: string;
  let quick: boolean = false;
  const images: { file: File; name: string }[] = [];

  if (isMultipart) {
    const formData = await c.req.formData();
    type = (formData.get("type") as "feedback" | "bug") || "feedback";
    title = (formData.get("title") as string) || undefined;
    content = (formData.get("content") as string) || "";
    turnstileToken = (formData.get("turnstileToken") as string) || "";
    quick = formData.get("quick") === "true";

    {
      const file = formData.get("image0") as File | null;
      if (file && file.size > 0 && file.type.startsWith("image/")) {
        const ext = (file.name?.split(".").pop() || "png").toLowerCase();
        images.push({ file, name: `feedback_img.${ext}` });
      }
    }
  } else {
    try {
      const body = await c.req.json<any>();
      type = body.type || "feedback";
      title = body.title || undefined;
      content = body.content;
      turnstileToken = body.turnstileToken;
      quick = body.quick === true;
    } catch {
      return c.json({ error: "Invalid JSON body" }, 400);
    }
  }

  if (!content?.trim()) {
    return c.json({ error: "Ná»™i dung khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng" }, 400);
  }

  // Quick auto-reports skip Turnstile (rate limiter still applies)
  if (!quick) {
    if (!turnstileToken) {
      return c.json({ error: "Thiáº¿u mÃ£ xÃ¡c thá»±c Turnstile" }, 400);
    }

    const turnstileForm = new FormData();
    turnstileForm.append("secret", c.env.TURNSTILE_SECRET_KEY);
    turnstileForm.append("response", turnstileToken);
    const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: turnstileForm,
    });
    const { success: tokenValid } = await verifyRes.json<{ success: boolean }>();
    if (!tokenValid) {
      return c.json({ error: "XÃ¡c thá»±c báº£o máº­t tháº¥t báº¡i" }, 400);
    }
  }

  // 2. Forward to Discord webhook
  const isBug = type === "bug";
  const embeds: Record<string, any>[] = [
    {
      title: title?.trim()
        ? isBug
          ? `ðŸ› ${title.trim()}`
          : `ðŸ’¬ ${title.trim()}`
        : isBug
          ? "ðŸ› BÃ¡o cÃ¡o lá»—i má»›i"
          : "ðŸ’¬ GÃ³p Ã½ má»›i",
      description: content.trim(),
      color: isBug ? 0xff4444 : 0x5865f2,
      footer: { text: quick ? "TIDTU Há»‡ thá»‘ng" : "TIDTU Feedback" },
      timestamp: new Date().toISOString(),
    },
  ];

  if (images.length > 0) {
    embeds.push({
      image: { url: `attachment://${images[0].name}` },
      color: isBug ? 0xff4444 : 0x5865f2,
    });
  }

  const discordForm = new FormData();
  discordForm.append("payload_json", JSON.stringify({ embeds }));
  for (const img of images) {
    const buffer = await img.file.arrayBuffer();
    const blob = new Blob([buffer], { type: img.file.type });
    discordForm.append("file", blob, img.name);
  }

  const webhookRes = await fetch(c.env.DISCORD_WEBHOOK_URL, {
    method: "POST",
    body: discordForm,
  });

  if (!webhookRes.ok) {
    const log = createLogger(c.env as { LOG_LEVEL?: string });
    log.error("gateway.feedback.discord_failed", {
      status: webhookRes.status,
      body: await webhookRes.text(),
    });
    return c.json({ error: "KhÃ´ng thá»ƒ gá»­i feedback, vui lÃ²ng thá»­ láº¡i" }, 502);
  }

  return c.json({ success: true }, 200);
});

app.all("*", async (c) => {
  const log = createLogger(c.env as { LOG_LEVEL?: string });
  const clones = [c.env.CLONE_1, c.env.CLONE_2, c.env.CLONE_3].filter(
    (clone): clone is Fetcher => clone !== undefined,
  );

  if (clones.length === 0) {
    return c.json({ error: "No worker clones configured or bound to Gateway" }, 500);
  }

  const url = new URL(c.req.url);
  const resolvedVersion = resolveExamApiVersion(url.pathname);
  c.set("examApiVersion", resolvedVersion);
  c.header("X-API-Version", resolvedVersion);

  // Load balancing: pick a random starting index
  const startIndex = Math.floor(Math.random() * clones.length);
  const requestId = c.req.header("cf-ray") || crypto.randomUUID();
  let lastError: any = null;

  log.info("gateway.request.start", {
    requestId,
    method: c.req.method,
    path: url.pathname,
    version: resolvedVersion,
    cloneCount: clones.length,
    startIndex,
  });

  for (let i = 0; i < clones.length; i++) {
    const currentIndex = (startIndex + i) % clones.length;
    const clone = clones[currentIndex];
    const cloneName = `CLONE_${currentIndex + 1}`;

    try {
      log.info("gateway.request.forward", { requestId, cloneName, attempt: i + 1 });
      // Clone the request for this attempt to allow retries
      const reqClone = new Request(c.req.url, c.req.raw.clone());
      const response = await clone.fetch(reqClone);

      // If response is successful or a normal client error (not 5xx), return it immediately
      if (response.status < 500) {
        log.info("gateway.request.done", { requestId, cloneName, status: response.status });
        // Set custom tracking header on the context response
        c.header("X-Gateway-Handled-By", cloneName);
        c.header("X-API-Version", resolvedVersion);

        // Strip clone's CORS headers to avoid duplicates with Hono's cors middleware
        const headers = new Headers(response.headers);
        headers.delete("Access-Control-Allow-Origin");
        headers.delete("Access-Control-Allow-Credentials");
        headers.delete("Access-Control-Allow-Methods");
        headers.delete("Access-Control-Allow-Headers");
        headers.delete("Access-Control-Max-Age");

        const responseHeaders: Record<string, string> = {};
        headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });

        if (c.var.isNewDevice) {
          responseHeaders["Set-Cookie"] =
            `deviceId=${c.var.deviceId}; Path=/; Secure; HttpOnly; SameSite=Lax`;
        }

        // Return using c.body so Hono's middleware executes on the response
        return c.body(response.body as any, response.status as any, responseHeaders as any);
      }

      lastError = new Error(`Clone ${cloneName} returned status ${response.status}`);
      log.warn("gateway.request.clone_5xx", { requestId, cloneName, status: response.status });
    } catch (err: any) {
      log.error("gateway.request.clone_error", {
        requestId,
        cloneName,
        error: err?.message || String(err),
      });
      lastError = err;
    }
  }

  log.error("gateway.request.failed", {
    requestId,
    path: url.pathname,
    error: lastError?.message || String(lastError),
  });

  return c.json(
    {
      error: "All worker clones failed to respond",
      details: lastError?.message || String(lastError),
    },
    502,
  );
});

export default app;
