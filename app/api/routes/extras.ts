import type { Context, Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { z } from "zod";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../queries/connection";
import {
  apiKeys,
  blogPosts,
  cmsPages,
  customers,
  integrationLogs,
  orders,
  paymentTransactions,
  faqs,
} from "@db/schema";
import { ensureDatabase } from "../lib-local/bootstrap";
import { checkRateLimit, normalizeIranPhone, sha256 } from "../lib-local/security";
import { verifyPaymentServerSide } from "../lib-local/payments";
import { PUBLIC_SOLUTION_SLUGS, getSolutionPage, TEMPLATE_LIST } from "@contracts/templates";

type App = Hono<{ Bindings: HttpBindings }>;

function originOf(headers: Headers): string {
  const host = headers.get("host") || "localhost:3000";
  const proto = headers.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

async function authenticateApiKey(headers: Headers, requiredScope: string) {
  const auth = headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || !token.startsWith("pk_live_")) {
    return { error: { status: 401 as const, body: { error: { code: "invalid_api_key", message: "Authorization: Bearer pk_live_... هدر معتبر ارسال نشد." } } } };
  }
  const keyHash = sha256(token);
  const row = (await getDb().select().from(apiKeys).where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt))).limit(1))[0];
  if (!row) {
    return { error: { status: 401 as const, body: { error: { code: "invalid_api_key", message: "کلید API نامعتبر یا باطل شده است." } } } };
  }
  if (!(row.scopes ?? []).includes(requiredScope)) {
    return { error: { status: 403 as const, body: { error: { code: "insufficient_scope", message: `این کلید فاقد دسترسی ${requiredScope} است.` } } } };
  }
  const rl = checkRateLimit(`rest-key:${row.id}`, 60, 60_000);
  if (!rl.ok) {
    return { error: { status: 429 as const, body: { error: { code: "rate_limited", message: "محدودیت ۶۰ درخواست در دقیقه برای هر کلید API اعمال می‌شود." } } } };
  }
  await getDb().update(apiKeys).set({ lastUsedAt: new Date() }).where(and(eq(apiKeys.id, row.id), eq(apiKeys.orgId, row.orgId)));
  return { key: row };
}

async function logRestCall(orgId: number, action: string, summary: string) {
  await getDb().insert(integrationLogs).values({
    orgId,
    provider: "rest_api",
    action,
    status: "ok",
    requestSummary: summary.slice(0, 300),
    responseSummary: "200/201 OK",
  });
}

export function registerExtraRoutes(app: App) {
  // Security headers on every response
  app.use("*", async (c, next) => {
    await next();
    c.res.headers.set("X-Content-Type-Options", "nosniff");
    c.res.headers.set("X-Frame-Options", "SAMEORIGIN");
    c.res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    c.res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    const p = c.req.path;
    if (/^\/(app|admin|onboarding|billing|pay|invite|auth|login|register|forgot-password|reset-password|verify)(\/|$)/.test(p)) {
      c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    const proto = c.req.header("x-forwarded-proto") || "";
    if (proto === "https") {
      c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

  app.get("/api/health", async (c) => {
    try {
      await ensureDatabase();
      return c.json({ ok: true, db: "up", ts: Date.now() });
    } catch (e) {
      return c.json({ ok: false, db: "error", message: e instanceof Error ? e.message : "db error" }, 503);
    }
  });

  // REST API v1 — hashed scoped keys, strict org isolation
  app.get("/api/v1/customers", async (c) => {
    await ensureDatabase();
    const auth = await authenticateApiKey(c.req.raw.headers, "customers:read");
    if (auth.error) return c.json(auth.error.body, auth.error.status);
    const k = auth.key!;
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 50) || 50));
    const offset = Math.max(0, Number(c.req.query("offset") || 0) || 0);
    const q = (c.req.query("q") || "").trim();
    const conds = [eq(customers.orgId, k.orgId), isNull(customers.deletedAt)];
    if (q) conds.push(sql`(${customers.name} LIKE ${"%" + q + "%"} OR ${customers.phone} LIKE ${"%" + q + "%"})`);
    const rows = await getDb()
      .select({ id: customers.id, code: customers.code, name: customers.name, phone: customers.phone, email: customers.email, company: customers.company, city: customers.city, segment: customers.segment, totalSpend: customers.totalSpend, visitCount: customers.visitCount, createdAt: customers.createdAt })
      .from(customers)
      .where(and(...conds))
      .orderBy(desc(customers.id))
      .limit(limit)
      .offset(offset);
    await logRestCall(k.orgId, "GET /api/v1/customers", `limit=${limit}&offset=${offset}`);
    return c.json({ data: rows, meta: { limit, offset, count: rows.length } });
  });

  app.post("/api/v1/customers", async (c) => {
    await ensureDatabase();
    const auth = await authenticateApiKey(c.req.raw.headers, "customers:write");
    if (auth.error) return c.json(auth.error.body, auth.error.status);
    const k = auth.key!;
    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      name: z.string().min(2).max(160),
      phone: z.string().min(8).max(30),
      email: z.string().email().optional(),
      company: z.string().max(160).optional(),
      city: z.string().max(80).optional(),
      notes: z.string().max(1000).optional(),
      segment: z.enum(["vip", "loyal", "new", "at_risk", "lead"]).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) return c.json({ error: { code: "validation_error", message: "داده‌های ورودی معتبر نیست.", details: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) } }, 400);
    const phone = normalizeIranPhone(parsed.data.phone);
    if (!phone) return c.json({ error: { code: "invalid_phone", message: "شماره موبایل ایرانی معتبر وارد کنید." } }, 400);
    const dup = (await getDb().select({ id: customers.id }).from(customers).where(and(eq(customers.orgId, k.orgId), eq(customers.phone, phone), isNull(customers.deletedAt))).limit(1))[0];
    if (dup) return c.json({ error: { code: "duplicate_customer", message: "مشتری با این شماره قبلاً ثبت شده است.", customerId: dup.id } }, 409);
    const code = `C-API-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const ins = await getDb().insert(customers).values({
      orgId: k.orgId,
      code,
      name: parsed.data.name.trim(),
      phone,
      email: parsed.data.email || null,
      company: parsed.data.company || null,
      city: parsed.data.city || null,
      notes: parsed.data.notes || null,
      segment: parsed.data.segment || "new",
      source: "REST API",
      tags: ["API"],
    });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    await logRestCall(k.orgId, "POST /api/v1/customers", `created customer #${id}`);
    return c.json({ data: { id, code, name: parsed.data.name.trim(), phone } }, 201);
  });

  app.get("/api/v1/orders", async (c) => {
    await ensureDatabase();
    const auth = await authenticateApiKey(c.req.raw.headers, "orders:read");
    if (auth.error) return c.json(auth.error.body, auth.error.status);
    const k = auth.key!;
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 30) || 30));
    const rows = await getDb()
      .select({ id: orders.id, orderNumber: orders.orderNumber, status: orders.status, total: orders.total, customerName: orders.customerName, createdAt: orders.createdAt })
      .from(orders)
      .where(eq(orders.orgId, k.orgId))
      .orderBy(desc(orders.id))
      .limit(limit);
    await logRestCall(k.orgId, "GET /api/v1/orders", `limit=${limit}`);
    return c.json({ data: rows, meta: { limit, count: rows.length } });
  });

  app.post("/api/v1/orders", async (c) => {
    await ensureDatabase();
    const auth = await authenticateApiKey(c.req.raw.headers, "orders:write");
    if (auth.error) return c.json(auth.error.body, auth.error.status);
    const k = auth.key!;
    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      customerId: z.number().int().positive().optional(),
      customerName: z.string().max(160).optional(),
      items: z.array(z.object({ catalogItemId: z.number().int().positive(), qty: z.number().int().min(1).max(100) })).min(1),
      discount: z.number().int().min(0).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) return c.json({ error: { code: "validation_error", message: "ساختار سفارش معتبر نیست." } }, 400);
    const { catalogItems } = await import("@db/schema");
    const lines: { catalogItemId: number; name: string; qty: number; unitPrice: number }[] = [];
    for (const it of parsed.data.items) {
      const cat = (await getDb().select().from(catalogItems).where(and(eq(catalogItems.id, it.catalogItemId), eq(catalogItems.orgId, k.orgId))).limit(1))[0];
      if (!cat) return c.json({ error: { code: "item_not_found", message: `کالای ${it.catalogItemId} در این فضای کاری یافت نشد.` } }, 400);
      lines.push({ catalogItemId: cat.id, name: cat.name, qty: it.qty, unitPrice: cat.price });
    }
    let customerName = parsed.data.customerName || "مشتری API";
    if (parsed.data.customerId) {
      const cu = (await getDb().select({ name: customers.name }).from(customers).where(and(eq(customers.id, parsed.data.customerId), eq(customers.orgId, k.orgId))).limit(1))[0];
      if (!cu) return c.json({ error: { code: "customer_not_found", message: "مشتری مشخص‌شده در این فضای کاری وجود ندارد." } }, 400);
      customerName = cu.name;
    }
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const discount = parsed.data.discount ?? 0;
    if (discount >= subtotal) return c.json({ error: { code: "invalid_discount", message: "تخفیف بیشتر از جمع سفارش است." } }, 400);
    const orderNumber = `API-${Date.now().toString().slice(-7)}`;
    const ins = await getDb().insert(orders).values({
      orgId: k.orgId,
      orderNumber,
      kind: "takeaway",
      status: "pending",
      paymentStatus: "unpaid",
      customerId: parsed.data.customerId ?? null,
      customerName,
      subtotal,
      discount,
      total: subtotal - discount,
      items: lines,
      source: "api",
    });
    const id = Number((ins as unknown as [{ insertId: number }])[0]?.insertId ?? 0);
    await logRestCall(k.orgId, "POST /api/v1/orders", `created order #${id}`);
    return c.json({ data: { id, orderNumber, total: subtotal - discount, status: "pending" } }, 201);
  });

  // Payment gateway server callbacks (Zarinpal GET / IDPay GET|POST)
  const handleGatewayCallback = async (gateway: string, params: Record<string, string>, c: Context) => {
    await ensureDatabase();
    const db = getDb();
    const txParam = params["transaction"] || "";
    let tx = txParam.startsWith("paramis_")
      ? (await db.select().from(paymentTransactions).where(eq(paymentTransactions.authority, txParam)).limit(1))[0]
      : undefined;
    const gwAuthority = params["Authority"] || params["id"] || "";
    if (!tx && gwAuthority) {
      const recent = await db.select().from(paymentTransactions).where(eq(paymentTransactions.gateway, gateway)).orderBy(desc(paymentTransactions.id)).limit(500);
      tx = recent.find((r) => String(((r.rawResponse ?? {}) as Record<string, unknown>).gatewayAuthority ?? "") === gwAuthority);
    }
    if (!tx) {
      return c.redirect(`/billing/callback?error=${encodeURIComponent("تراکنش متناظر با این بازگشت درگاه یافت نشد.")}`, 302);
    }
    const gatewayStatus = gateway === "zarinpal" ? params["Status"] || "" : params["status"] || params["Status"] || "";
    const res = await verifyPaymentServerSide({
      internalAuthority: tx.authority,
      gatewayStatus,
      gatewayAuthorityParam: gwAuthority,
    });
    const statusParam = res.status === "paid" ? "OK" : "NOK";
    return c.redirect(`/billing/callback?Authority=${encodeURIComponent(tx.authority)}&Status=${statusParam}`, 302);
  };

  app.get("/api/billing/gateway-callback/:gateway", async (c) => {
    const gw = c.req.param("gateway");
    const q: Record<string, string> = {};
    for (const [k, v] of Object.entries(c.req.query())) if (typeof v === "string") q[k] = v;
    return handleGatewayCallback(gw, q, c);
  });
  app.post("/api/billing/gateway-callback/:gateway", async (c) => {
    const gw = c.req.param("gateway");
    const q: Record<string, string> = { ...c.req.query() };
    try {
      const ct = c.req.header("content-type") || "";
      if (ct.includes("application/json")) Object.assign(q, (await c.req.json()) as Record<string, string>);
      else Object.assign(q, await c.req.parseBody());
    } catch {
      // ignore body parse errors — verify API is source of truth
    }
    return handleGatewayCallback(gw, q, c);
  });

  // robots.txt & sitemap.xml
  app.get("/robots.txt", (c) => {
    const origin = originOf(c.req.raw.headers);
    const lines = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /app",
      "Disallow: /admin",
      "Disallow: /onboarding",
      "Disallow: /auth",
      "Disallow: /register",
      "Disallow: /forgot-password",
      "Disallow: /reset-password",
      "Disallow: /verify",
      "Disallow: /invite/",
      "Disallow: /pay/",
      "Disallow: /billing/",
      "Disallow: /api/",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      "",
    ];
    return c.text(lines.join("\n"), 200, { "Content-Type": "text/plain; charset=utf-8" });
  });

  app.get("/sitemap.xml", async (c) => {
    await ensureDatabase();
    const origin = originOf(c.req.raw.headers);
    const staticPaths = ["/", "/features", "/solutions", "/industries", "/pricing", "/about", "/contact", "/faq", "/help", "/blog", "/privacy", "/terms", "/demo"];
    const urls = [
      ...staticPaths.map((p) => ({ loc: `${origin}${p}`, priority: p === "/" ? "1.0" : "0.8" })),
      ...Array.from(new Set(PUBLIC_SOLUTION_SLUGS)).map((s) => ({ loc: `${origin}/solutions/${s}`, priority: "0.8" })),
    ];
    const posts = await getDb().select({ slug: blogPosts.slug, updatedAt: blogPosts.updatedAt }).from(blogPosts).where(eq(blogPosts.status, "published"));
    const postUrls = posts.map((p) => ({ loc: `${origin}/blog/${p.slug}`, priority: "0.7", lastmod: p.updatedAt?.toISOString() }));
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map((u) => `  <url><loc>${escapeXml(u.loc)}</loc><priority>${u.priority}</priority></url>`),
      ...postUrls.map((u) => `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${escapeXml(u.lastmod)}</lastmod>` : ""}<priority>${u.priority}</priority></url>`),
      "</urlset>",
    ].join("\n");
    return c.text(xml, 200, { "Content-Type": "application/xml; charset=utf-8" });
  });
}

// ---------- Server-rendered SEO metadata for HTML routes ----------

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

interface MetaInfo {
  title: string;
  description: string;
  canonical?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>[];
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const STATIC_SEO: Record<string, { title: string; description: string }> = {
  "/": {
    title: "پارامیس | هر کسب‌وکار، یک فضای هوشمند برای رشد.",
    description: "پارامیس یک سیستم‌عامل کسب‌وکار هوشمند (BOS) است؛ مدیریت مشتریان، فروش، نوبت‌دهی، مالی، اتوماسیون و دستیار هوش مصنوعی متصل به داده‌های واقعی در یک پلتفرم یکپارچه.",
  },
  "/features": {
    title: "امکانات پارامیس | CRM، اتوماسیون، بازی‌سازی و هوش مصنوعی سازمانی",
    description: "آشنایی کامل با امکانات پارامیس: مدیریت مشتریان ۳۶۰ درجه، قیف فروش، اتوماسیون گرافیکی، سیستم XP و پاداش، دستیار AI و استودیو سفارشی‌سازی.",
  },
  "/solutions": {
    title: "راهکارهای پارامیس | سیستم‌عامل کسب‌وکار متناسب با مدل کسب‌وکار شما",
    description: "راهکارهای پارامیس بر اساس مدل کسب‌وکار، اندازه تیم و فرایندهای کلیدی: فروش، خدمات، پروژه‌ای، آموزشی، درمانی و خرده‌فروشی با اتوماسیون و AI یکپارچه.",
  },
  "/faq": {
    title: "سوالات متداول پارامیس | پاسخ به پرسش‌های اشتراک، امنیت و امکانات",
    description: "پاسخ به سوالات پرتکرار درباره سیستم‌عامل کسب‌وکار پارامیس، قیمت‌گذاری و اشتراک، امنیت و جداسازی داده‌ها، حریم خصوصی کلینیکی، درگاه پرداخت و استقرار.",
  },
  "/industries": {
    title: "راهکارهای صنفی پارامیس | قالب‌های تخصصی برای ۱۸ صنعت",
    description: "قالب‌های تخصصی پارامیس برای کافه، رستوران، املاک، زیبایی، کلینیک، خرده‌فروشی، آموزش، آژانس دیجیتال و سایر صنایع با ماژول‌های اختصاصی.",
  },
  "/pricing": {
    title: "تعرفه‌های پارامیس | پلن‌های شفاف به تومان با دوره آزمایشی رایگان",
    description: "مشاهده پلن‌های اشتراک پارامیس، محدودیت‌ها و امکانات هر طرح، کد تخفیف و شروع رایگان ۱۴ روزه بدون نیاز به کارت بانکی.",
  },
  "/about": {
    title: "درباره پارامیس | سیستم‌عامل هوشمند رشد کسب‌وکارها",
    description: "داستان، مأموریت و اصول طراحی پارامیس؛ چرا هر کسب‌وکار شایسته یک فضای هوشمند و اختصاصی برای رشد است.",
  },
  "/blog": {
    title: "وبلاگ پارامیس | مقالات مدیریت، فروش، بازی‌سازی و هوش مصنوعی",
    description: "مقالات کاربردی درباره مدیریت کسب‌وکار، افزایش فروش، اتوماسیون فرایندها و استفاده اخلاقی و مؤثر از هوش مصنوعی در سازمان.",
  },
  "/contact": {
    title: "تماس با پارامیس | ارتباط با تیم فروش و پشتیبانی",
    description: "با تیم پارامیس در تماس باشید؛ ثبت درخواست مشاوره، سوالات سازمانی و ثبت تیکت پشتیبانی.",
  },
  "/help": {
    title: "مرکز راهنما و پشتیبانی پارامیس",
    description: "راهنمای گام‌به‌گام استفاده از پارامیس، سوالات متداول، راهنمای شروع سریع و ارسال تیکت پشتیبانی.",
  },
  "/privacy": {
    title: "حریم خصوصی و حفاظت از داده‌ها | پارامیس",
    description: "سیاست حریم خصوصی پارامیس: رمزنگاری، جداسازی کامل داده‌های سازمان‌ها، امنیت اطلاعات کلینیکی و حقوق کاربران.",
  },
  "/terms": {
    title: "قوانین و شرایط استفاده از سرویس پارامیس",
    description: "شرایط استفاده از پلتفرم پارامیس، قوانین اشتراک و پرداخت، مسئولیت‌های سرویس و محدودیت‌های مجاز.",
  },
  "/demo": {
    title: "نسخه‌های نمایشی زنده پارامیس | امتحان رایگان بدون ثبت‌نام",
    description: "بدون ثبت‌نام وارد ۷ فضای کاری نمایشی پرچمدار پارامیس شامل کافه و رستوران، املاک، سالن زیبایی، کلینیک، فروشگاه، آموزش و آژانس دیجیتال شوید و با نقش‌های مختلف تجربه کنید.",
  },
};

const metaCache = new Map<string, { at: number; meta: MetaInfo }>();

async function computeMeta(pathname: string): Promise<MetaInfo> {
  const cached = metaCache.get(pathname);
  if (cached && Date.now() - cached.at < 60_000) return cached.meta;

  let result: MetaInfo = { ...STATIC_SEO["/"], canonical: pathname === "/" ? "/" : pathname };

  if (pathname === "/demo") {
    result = {
      ...STATIC_SEO["/demo"],
      canonical: "/demo",
      jsonLd: [
        { "@context": "https://schema.org", "@type": "CollectionPage", name: "نسخه‌های نمایشی زنده پارامیس", description: STATIC_SEO["/demo"].description, inLanguage: "fa-IR" },
      ],
    };
  } else if (/^\/(app|admin|onboarding|auth|register|login|forgot-password|reset-password|verify|invite|pay|billing|w|demo)(\/|$)/.test(pathname)) {
    result = { title: "پارامیس", description: "فضای کاری پارامیس", noindex: true };
  } else if (STATIC_SEO[pathname]) {
    result = { ...STATIC_SEO[pathname], canonical: pathname };
    if (pathname === "/") {
      result.jsonLd = [
        { "@context": "https://schema.org", "@type": "Organization", name: "پارامیس (PARAMIS)", alternateName: "PARAMIS", description: result.description },
        { "@context": "https://schema.org", "@type": "WebSite", name: "پارامیس (PARAMIS)", inLanguage: "fa-IR" },
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "PARAMIS", alternateName: "پارامیس", applicationCategory: "BusinessApplication", operatingSystem: "Web, PWA", inLanguage: "fa-IR", offers: { "@type": "Offer", price: "0", priceCurrency: "IRT" }, featureList: ["مدیریت مشتریان CRM", "قیف فروش و سفارش", "انبار و کالا", "امور مالی و فاکتور", "اتوماسیون گردش کار", "گیمفیکیشن و XP", "دستیار هوش مصنوعی", "۱۸ قالب صنعتی"] },
      ];
      try {
        const row = (await getDb().select().from(cmsPages).where(eq(cmsPages.pageKey, "home")).limit(1))[0];
        if (row?.seoTitle) result.title = row.seoTitle;
        if (row?.seoDescription) result.description = row.seoDescription;
      } catch {
        // DB not ready yet — default SEO still valid
      }
    }
    if (pathname === "/industries") {
      result.jsonLd = [
        { "@context": "https://schema.org", "@type": "CollectionPage", name: "راهکارهای صنفی پارامیس", description: result.description, inLanguage: "fa-IR" },
      ];
    }
    if (pathname === "/pricing") {
      result.jsonLd = [
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "PARAMIS — پارامیس", applicationCategory: "BusinessApplication", operatingSystem: "Web, PWA", inLanguage: "fa-IR", offers: { "@type": "AggregateOffer", priceCurrency: "IRT", lowPrice: "0", highPrice: "19900000", offerCount: "4" } },
      ];
    }
    if (pathname === "/faq") {
      try {
        const rows = await getDb().select().from(faqs).where(eq(faqs.isPublished, true)).limit(20);
        if (rows.length) {
          result.jsonLd = [
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: rows.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
            },
          ];
        }
      } catch {
        // FAQ JSON-LD optional when DB unavailable
      }
    }
  } else if (pathname.startsWith("/solutions/")) {
    const slug = decodeURIComponent(pathname.slice("/solutions/".length).replace(/\/$/, ""));
    const info = getSolutionPage(slug);
    if (info) {
      const faqs = info.seo?.faqs ?? [];
      result = {
        title: info.seo?.title || `${info.template.nameFa} — پارامیس`,
        description: info.seo?.description || info.template.descriptionFa,
        canonical: `/solutions/${slug}`,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: info.seo?.title || info.template.nameFa,
            description: info.seo?.description || info.template.descriptionFa,
            provider: { "@type": "Organization", name: "پارامیس" },
            serviceType: "نرم‌افزار مدیریت کسب‌وکار",
            areaServed: "IR",
          },
          ...(faqs.length
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
                },
              ]
            : []),
        ],
      };
    } else {
      result = { title: "صفحه صنعت یافت نشد | پارامیس", description: "این صفحه یافت نشد.", noindex: true };
    }
  } else if (pathname.startsWith("/blog/")) {
    const slug = decodeURIComponent(pathname.slice("/blog/".length).replace(/\/$/, ""));
    try {
      const post = (await getDb().select().from(blogPosts).where(and(eq(blogPosts.slug, slug), eq(blogPosts.status, "published"))).limit(1))[0];
      if (post) {
        result = {
          title: post.seoTitle || `${post.title} | وبلاگ پارامیس`,
          description: post.seoDescription || post.excerpt,
          canonical: `/blog/${post.slug}`,
          jsonLd: [
            {
              "@context": "https://schema.org",
              "@type": "Article",
              headline: post.title,
              description: post.excerpt,
              inLanguage: "fa-IR",
              author: { "@type": "Organization", name: post.authorName || "تیم پارامیس" },
              publisher: { "@type": "Organization", name: "پارامیس" },
            },
          ],
        };
      } else {
        result = { title: "مقاله یافت نشد | پارامیس", description: "مقاله مورد نظر یافت نشد.", canonical: `/blog/${slug}` };
      }
    } catch {
      result = { ...STATIC_SEO["/blog"], canonical: `/blog/${slug}` };
    }
  } else {
    const tpl = TEMPLATE_LIST.find((t) => t.slug === pathname.replace(/^\//, ""));
    if (tpl) {
      result = { title: tpl.seo.title, description: tpl.seo.description, canonical: pathname };
    } else {
      result = { title: "صفحه مورد نظر یافت نشد | پارامیس", description: "این نشانی وجود ندارد.", noindex: true };
    }
  }

  metaCache.set(pathname, { at: Date.now(), meta: result });
  return result;
}

export function registerHtmlMetaMiddleware(app: App) {
  app.use("*", async (c, next) => {
    await next();
    if (c.req.method !== "GET") return;
    const p = c.req.path;
    if (p.startsWith("/api/") || p.includes(".")) return;
    const ct = c.res.headers.get("content-type") || "";
    if (!ct.includes("text/html")) return;

    try {
      let html = await c.res.text();
      if (!html.includes("<head")) return;
      const meta = await computeMeta(p);
      html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);
      // Strip static default description/canonical/robots/og so we never emit duplicates
      html = html
        .replace(/<meta\s+name="description"[^>]*>\s*/gi, "")
        .replace(/<meta\s+name="robots"[^>]*>\s*/gi, "")
        .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
        .replace(/<meta\s+property="og:[^"]+"[^>]*>\s*/gi, "");

      const origin = originOf(c.req.raw.headers);
      const canonicalUrl = `${origin}${meta.canonical ?? p}`;
      const tags: string[] = [
        `<meta name="description" content="${escapeHtml(meta.description)}" />`,
        `<meta name="robots" content="${meta.noindex ? "noindex, nofollow" : "index, follow"}" />`,
        `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
        `<meta property="og:locale" content="fa_IR" />`,
        `<meta property="og:type" content="${p.startsWith("/blog/") ? "article" : "website"}" />`,
        `<meta property="og:site_name" content="پارامیس — PARAMIS" />`,
        `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
        `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
        `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
        `<meta property="og:image" content="${escapeHtml(`${origin}/og-cover.png`)}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:image" content="${escapeHtml(`${origin}/og-cover.png`)}" />`,
      ];
      for (const ld of meta.jsonLd ?? []) {
        tags.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`);
      }
      html = html.replace("</head>", `${tags.join("\n")}\n</head>`);
      const headers = new Headers(c.res.headers);
      headers.delete("content-length");
      const status = meta.title.startsWith("صفحه مورد نظر یافت نشد") || meta.title.startsWith("مقاله یافت نشد") || meta.title.startsWith("صفحه صنعت یافت نشد") ? 404 : c.res.status;
      c.res = new Response(html, { status, headers });
    } catch {
      // Never break page delivery due to SEO enrichment failure
    }
  });
}
