import type { IndustryTemplate, IndustrySeo } from "./domain";
import { flagshipTemplates } from "./templates-flagship";
import { extendedTemplates } from "./templates-extended";

export const TEMPLATE_LIST: IndustryTemplate[] = [...flagshipTemplates, ...extendedTemplates];

export const TEMPLATES: Record<string, IndustryTemplate> = Object.fromEntries(
  TEMPLATE_LIST.map((t) => [t.key, t]),
);

export const FLAGSHIP_KEYS = ["cafe", "real-estate", "beauty", "clinic", "retail", "education", "digital-agency"] as const;

export const DEMO_SLUGS = FLAGSHIP_KEYS;

export function getTemplate(key: string): IndustryTemplate {
  const normalized = key === "restaurant" ? "cafe" : key;
  return TEMPLATES[normalized] ?? cafeFallback();
}

function cafeFallback(): IndustryTemplate {
  return TEMPLATE_LIST[0];
}

const restaurantSeo: IndustrySeo = {
  ...TEMPLATE_LIST[0].seo,
  title: "نرم‌افزار مدیریت رستوران پارامیس | سفارش‌گیر سالن، رزرو میز و صندوق هوشمند",
  description: "نرم‌افزار تخصصی رستوران با نقشه زنده میزها، سفارش‌گیر آشپزخانه و بیرون‌بر، رزرو میز آنلاین، محاسبه سود منو، شیفت کارکنان و باشگاه مشتریان.",
  keywords: "نرم افزار رستوران, سیستم سفارش گیری رستوران, مدیریت میزهای رستوران, صندوق رستوران, نرم افزار منوی دیجیتال",
  heroHeadline: "در رستوران شما، هر میز یک فرصت طلایی است.",
  heroSub: "از رزرو میز برای ناهار تا آخرین فاکتور شیفت شب؛ پارامیس سفارش‌های سالن، آشپزخانه و صندوق را بدون کاغذ و بدون خطا هماهنگ می‌کند.",
  pains: [
    { title: "تنگاتنگی ساعت اوج ناهار و شام", desc: "وقتی همه میزها پر است، ثبت دستی سفارش و گردش کاغذ بین سالن و آشپزخانه باعث سرد شدن غذا و خشم مهمان می‌شود." },
    { title: "رزروهای هم‌پوشان و میزهای خالی", desc: "رزرو تلفنی بدون ثبت دقیق ساعت خروج باعث می‌شود دو گروه مهمان برای یک میز منتظر بمانند." },
    { title: "سخت‌افزارهای گران و پیچیده صندوق", desc: "بسیاری از سیستم‌های POS سنتی به سخت‌افزارهای گران وابسته‌اند و مدیر هیچ تصویری از سود لحظه‌ای ندارد." },
  ],
  solutions: [
    { title: "سفارش‌گیر سریع حضوری، بیرون‌بر و پیک", desc: "ثبت سفارش با افزودنی‌ها و تخفیف در چند ثانیه از موبایل، تبلت یا کامپیوتر بدون نیاز به تجهیزات خاص.", moduleKey: "orders" },
    { title: "مدیریت یکپارچه میز و رزرواسیون", desc: "تفکیک میزهای آزاد، اشغال و رزرو با شماره میز و فاکتور باز لحظه‌ای.", moduleKey: "tables" },
    { title: "گزارش سود و سبد فروش آشپزخانه", desc: "تفکیک سفارش‌های آماده‌سازی‌شده، تسویه‌شده و مرجوعی برای کنترل دقیق عملکرد هر شیفت.", moduleKey: "analytics" },
  ],
};

export interface SolutionPageInfo {
  slug: string;
  template: IndustryTemplate;
  seo: IndustrySeo;
  displayNameFa: string;
  displayTaglineFa: string;
}

export function getSolutionPage(slug: string): SolutionPageInfo | null {
  if (slug === "restaurant") {
    const t = getTemplate("cafe");
    return {
      slug,
      template: t,
      seo: restaurantSeo,
      displayNameFa: "رستوران",
      displayTaglineFa: "مدیریت یکپارچه سالن، آشپزخانه، رزرو میز و فروش رستوران",
    };
  }
  const t = TEMPLATES[slug];
  if (!t) return null;
  return {
    slug,
    template: t,
    seo: t.seo,
    displayNameFa: t.nameFa,
    displayTaglineFa: t.taglineFa,
  };
}

export const PUBLIC_SOLUTION_SLUGS: string[] = [
  ...TEMPLATE_LIST.map((t) => t.slug),
  "restaurant",
];

export const PRIMARY_MODULES_TO_SEED_ACTIVE = (t: IndustryTemplate, extraEnabled: string[] = []): string[] => {
  return Array.from(
    new Set([
      ...t.modules.filter((m) => m.defaultEnabled).map((m) => m.key),
      ...extraEnabled,
    ]),
  );
};
