export const PUBLIC_SEO: Record<string, { title: string; description: string; path: string }> = {
  home: {
    title: "پارامیس | هر کسب‌وکار، یک فضای هوشمند برای رشد.",
    description: "پارامیس یک سیستم‌عامل کسب‌وکار هوشمند (BOS) است؛ مدیریت مشتریان، فروش، نوبت‌دهی، مالی، اتوماسیون و دستیار هوش مصنوعی متصل به داده‌های واقعی در یک پلتفرم یکپارچه.",
    path: "/",
  },
  features: {
    title: "امکانات پارامیس | CRM، اتوماسیون، بازی‌سازی و هوش مصنوعی سازمانی",
    description: "آشنایی کامل با امکانات پارامیس: مدیریت مشتریان ۳۶۰ درجه، قیف فروش، اتوماسیون گرافیکی، سیستم XP و پاداش، دستیار AI و استودیو سفارشی‌سازی.",
    path: "/features",
  },
  solutions: {
    title: "راهکارهای پارامیس | سیستم‌عامل کسب‌وکار متناسب با مدل کسب‌وکار شما",
    description: "راهکارهای پارامیس بر اساس مدل کسب‌وکار، اندازه تیم و فرایندهای کلیدی: فروش، خدمات، پروژه‌ای، آموزشی، درمانی و خرده‌فروشی با اتوماسیون و AI یکپارچه.",
    path: "/solutions",
  },
  industries: {
    title: "راهکارهای صنفی پارامیس | قالب‌های تخصصی برای ۱۸ صنعت",
    description: "قالب‌های تخصصی پارامیس برای کافه، رستوران، املاک، زیبایی، کلینیک، خرده‌فروشی، آموزش، آژانس دیجیتال و سایر صنایع با ماژول‌های اختصاصی.",
    path: "/industries",
  },
  pricing: {
    title: "تعرفه‌های پارامیس | پلن‌های شفاف به تومان با دوره آزمایشی رایگان",
    description: "مشاهده پلن‌های اشتراک پارامیس، محدودیت‌ها و امکانات هر طرح، کد تخفیف و شروع رایگان ۱۴ روزه بدون نیاز به کارت بانکی.",
    path: "/pricing",
  },
  about: {
    title: "درباره پارامیس | سیستم‌عامل هوشمند رشد کسب‌وکارها",
    description: "داستان، مأموریت و اصول طراحی پارامیس؛ چرا هر کسب‌وکار شایسته یک فضای هوشمند و اختصاصی برای رشد است.",
    path: "/about",
  },
  contact: {
    title: "تماس با پارامیس | ارتباط با تیم فروش و پشتیبانی",
    description: "با تیم پارامیس در تماس باشید؛ ثبت درخواست مشاوره، سوالات سازمانی و ثبت تیکت پشتیبانی.",
    path: "/contact",
  },
  faq: {
    title: "سوالات متداول پارامیس | پاسخ به پرسش‌های اشتراک، امنیت و امکانات",
    description: "پاسخ به سوالات پرتکرار درباره سیستم‌عامل کسب‌وکار پارامیس، قیمت‌گذاری و اشتراک، امنیت و جداسازی داده‌ها، حریم خصوصی کلینیکی، درگاه پرداخت و استقرار.",
    path: "/faq",
  },
  help: {
    title: "مرکز راهنما و پشتیبانی پارامیس",
    description: "راهنمای گام‌به‌گام استفاده از پارامیس، سوالات متداول، راهنمای شروع سریع و ارسال تیکت پشتیبانی.",
    path: "/help",
  },
  blog: {
    title: "وبلاگ پارامیس | مقالات مدیریت، فروش، بازی‌سازی و هوش مصنوعی",
    description: "مقالات کاربردی درباره مدیریت کسب‌وکار، افزایش فروش، اتوماسیون فرایندها و استفاده اخلاقی و مؤثر از هوش مصنوعی در سازمان.",
    path: "/blog",
  },
  privacy: {
    title: "حریم خصوصی و حفاظت از داده‌ها | پارامیس",
    description: "سیاست حریم خصوصی پارامیس: رمزنگاری، جداسازی کامل داده‌های سازمان‌ها، امنیت اطلاعات کلینیکی و حقوق کاربران.",
    path: "/privacy",
  },
  terms: {
    title: "قوانین و شرایط استفاده از سرویس پارامیس",
    description: "شرایط استفاده از پلتفرم پارامیس، قوانین اشتراک و پرداخت، مسئولیت‌های سرویس و محدودیت‌های مجاز.",
    path: "/terms",
  },
  demo: {
    title: "نسخه‌های نمایشی زنده پارامیس | امتحان رایگان بدون ثبت‌نام",
    description: "بدون ثبت‌نام وارد ۷ فضای کاری نمایشی پرچمدار پارامیس شامل کافه و رستوران، املاک، سالن زیبایی، کلینیک، فروشگاه، آموزش و آژانس دیجیتال شوید و با نقش‌های مختلف تجربه کنید.",
    path: "/demo",
  },
};

export function originUrl(): string {
  return typeof window !== "undefined" ? window.location.origin : "https://paramis.ir";
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "پارامیس (PARAMIS)",
    url: originUrl(),
    inLanguage: "fa-IR",
  };
}

export function softwareAppJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "PARAMIS — پارامیس",
    alternateName: "PARAMIS Business Operating System",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, PWA",
    inLanguage: "fa-IR",
    url: originUrl(),
    featureList: [
      "مدیریت مشتریان و قیف فروش CRM",
      "سفارش‌ها، کالا و انبار",
      "نوبت‌دهی و رزرواسیون",
      "امور مالی و فاکتور به تومان و ریال",
      "اتوماسیون گردش کار بصری",
      "سیستم بازی‌سازی XP، نشان و پاداش",
      "دستیار هوش مصنوعی متصل به داده‌های سازمان",
      "۱۸ قالب تخصصی صنعتی",
    ],
  };
}

export function faqPageJsonLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function serviceJsonLd(name: string, description: string, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name,
    description,
    url: `${originUrl()}${path}`,
    serviceType: "سیستم‌عامل کسب‌وکار (Business Operating System)",
    provider: { "@type": "Organization", name: "پارامیس (PARAMIS)", url: originUrl() },
    areaServed: { "@type": "Country", name: "Iran" },
  };
}
