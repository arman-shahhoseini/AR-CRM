import { and, eq } from "drizzle-orm";
import type { PlanLimits } from "@contracts/domain";
import { TEMPLATE_LIST, FLAGSHIP_KEYS, getTemplate } from "@contracts/templates";
import { getDb } from "../queries/connection";
import { blogPosts, cmsPages, coupons, faqs, plans, templateRegistry, users, organizations } from "@db/schema";
import { hashPassword, verifyPassword, randomToken } from "../lib-local/security";
import { addDays } from "../lib-local/time";
import { DEMO_PASSWORD, DEMO_OWNER_EMAILS, ensureDemoTenant, installTemplateForOrg } from "./engine";

export const PLATFORM_ADMIN_EMAIL = "admin@paramis.ir";

const PLAN_SEED: Array<{
  code: string;
  nameFa: string;
  nameEn: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  limits: PlanLimits;
  features: string[];
  sortOrder: number;
}> = [
  {
    code: "free",
    nameFa: "شروع",
    nameEn: "Free",
    tagline: "برای کسب‌وکارهای کوچک که می‌خواهند نظم و پیگیری را شروع کنند",
    monthlyPrice: 0,
    yearlyPrice: 0,
    limits: { users: 2, branches: 1, storageMb: 200, aiCalls: 20, automations: 2, customFields: 5, reports: 3, integrations: 0 },
    features: ["داشبورد فرماندهی روزانه", "مدیریت مشتریان و وظایف", "۲ عضو تیم فعال", "۲۰ درخواست هوش مصنوعی در ماه", "گیمفیکیشن پایه و نشان‌ها", "نسخه موبایل و نصب PWA"],
    sortOrder: 1,
  },
  {
    code: "starter",
    nameFa: "رشد",
    nameEn: "Starter",
    tagline: "مناسب تیم‌های کوچک فروش و خدمات در حال رشد",
    monthlyPrice: 490000,
    yearlyPrice: 4900000,
    limits: { users: 5, branches: 1, storageMb: 2000, aiCalls: 150, automations: 10, customFields: 20, reports: 10, integrations: 2 },
    features: ["همه امکانات طرح شروع", "۵ عضو تیم و قالب اختصاصی صنعت", "۱۰ گردش‌کار اتوماسیون فعال", "۱۵۰ درخواست هوش مصنوعی در ماه", "پیامک و اعلان‌های پایه (با کلید خودتان)", "پشتیبانی تیکتی"],
    sortOrder: 2,
  },
  {
    code: "professional",
    nameFa: "حرفه‌ای",
    nameEn: "Professional",
    tagline: "انتخاب محبوب مجموعه‌های فعال با نیاز به گیمفیکیشن و اتوماسیون جدی",
    monthlyPrice: 1290000,
    yearlyPrice: 12900000,
    limits: { users: 15, branches: 3, storageMb: 10000, aiCalls: 600, automations: 30, customFields: 60, reports: 30, integrations: 5 },
    features: ["همه امکانات طرح رشد", "۱۵ عضو تیم و ۳ شعبه", "اتوماسیون بصری کامل و شرط شاخه‌دار", "۶۰۰ درخواست هوش مصنوعی + بریف روزانه AI", "استودیو شخصی‌سازی پیشرفته و فیلدهای سفارشی", "گزارش‌های پیشرفته با خروجی اکسل", "باشگاه مشتریان و وفاداری"],
    sortOrder: 3,
  },
  {
    code: "business",
    nameFa: "تجاری",
    nameEn: "Business",
    tagline: "برای سازمان‌های چندشعبه‌ای با تیم‌های فروش و عملیات گسترده",
    monthlyPrice: 2890000,
    yearlyPrice: 28900000,
    limits: { users: 50, branches: 10, storageMb: 50000, aiCalls: 2000, automations: 100, customFields: 200, reports: 100, integrations: 20 },
    features: ["همه امکانات طرح حرفه‌ای", "۵۰ عضو تیم و ۱۰ شعبه", "ماموریت‌های تیمی و مسابقه شعب", "۲٬۰۰۰ درخواست هوش مصنوعی در ماه", "API اختصاصی و وب‌هوک‌های خروجی", "نقش‌های سفارشی و کنترل دقیق دسترسی", "پشتیبانی اولویت‌دار"],
    sortOrder: 4,
  },
  {
    code: "enterprise",
    nameFa: "سازمانی",
    nameEn: "Enterprise",
    tagline: "راهکار کامل برای هلدینگ‌ها و مجموعه‌های بزرگ با سفارشی‌سازی عمیق",
    monthlyPrice: 6900000,
    yearlyPrice: 69000000,
    limits: { users: 500, branches: 100, storageMb: 500000, aiCalls: 10000, automations: 500, customFields: 1000, reports: 500, integrations: 100 },
    features: ["همه امکانات طرح تجاری", "تا ۵۰۰ کاربر و ۱۰۰ شعبه", "۱۰٬۰۰۰ درخواست هوش مصنوعی در ماه", "پکیج صنعتی سفارشی و توسعه ماژول اختصاصی", "SLA و پشتیبانی اختصاصی مدیر موفقیت مشتری", "محدودیت‌های کاملاً تنظیم‌پذیر از پنل مدیر"],
    sortOrder: 5,
  },
];

const FAQ_SEED: Array<[string, string, string, number]> = [
  ["پارامیس دقیقاً چیست و چه فرقی با CRMهای معمولی دارد؟", "پارامیس یک سیستم‌عامل کسب‌وکار (Business OS) است که مدیریت مشتریان، سفارش‌ها، نوبت‌ها، قراردادها، تیم، گیمفیکیشن، اتوماسیون و دستیار هوش مصنوعی را در یک پلتفرم چندمستأجری و وابسته به صنعت شما یکپارچه می‌کند. برخلاف CRMهای تک‌بعدی، هر کسب‌وکار با قالب تخصصی صنعت خود (منو و میز برای کافه، فایل ملکی و بازدید برای املاک، پرونده پذیرش برای کلینیک و...) راه‌اندازی می‌شود.", "عمومی", 1],
  ["آیا می‌توانم قبل از ثبت‌نام، پارامیس را واقعی تست کنم؟", "بله. در بخش «نسخه نمایشی» می‌توانید بدون ثبت‌نام وارد ۶ فضای کاری نمایشی آماده (کافه، املاک، زیبایی، کلینیک، آژانس دیجیتال و خرده‌فروشی) و همچنین دمو سایر صنایع شوید. در دموی عمومی امکان مشاهده داده‌های زنده، تکمیل وظایف، تست گردش‌کار و گفتگو با دستیار هوش مصنوعی فراهم است و امکان تغییرات حساس مالی یا دسترسی‌ها محافظت شده است.", "نسخه نمایشی", 2],
  ["هوش مصنوعی پارامیس آمار ساختگی تولید نمی‌کند؟", "خیر. موتور هوش مصنوعی پارامیس پیش از ارسال پرسش به مدل زبانی، یک «تصویر داده‌ای» (Snapshot) مستقیماً از دیتابیس واقعی همان سازمان و فقط از ماژول‌هایی می‌سازد که نقش کاربر اجازه مشاهده آن را دارد. مدل موظف است فقط از همین اعداد استفاده کند، پیش‌بینی‌ها را با برچسب تخمین مشخص کند و هرگز بدون تأیید شما اقدام حساسی اجرا نکند.", "هوش مصنوعی", 3],
  ["چطور از ایجاد شماره و امتیاز کاذب در گیمفیکیشن جلوگیری می‌شود؟", "کاربران به‌طور مستقیم به XP دسترسی ویرایش ندارند. هر امتیاز از یک رویداد واقعی کسب‌وکار (مثل تکمیل سفارش یا بستن معامله) با کلید یکتای (Idempotency Key) تولید می‌شود و در دفتر کل تراکنش‌های امتیاز (XP Ledger) ثبت می‌گردد. سقف روزانه برای هر قانون، تأیید مدیر برای پاداش‌های تشویقی، و جدول جداگانه سکه و سطح (تا خرج کردن سکه باعث افت سطح نشود) اعمال می‌شود.", "گیمفیکیشن", 4],
  ["در کلینیک‌ها، آیا گیمفیکیشن پزشکان را به تجویز بیشتر تشویق نمی‌کند؟", "خیر و این یک قاعده سخت‌گیرانه سیستمی است. در قالب کلینیک، متریک‌هایی مانند «تعداد نسخه‌ها»، «حجم درمان» و «تعداد عمل بالینی» در سطح سرور ممنوع هستند و حتی تولیدکننده ماموریت هوش مصنوعی نیز آن‌ها را فیلتر می‌کند. فقط شاخص‌های مراقبتی مجاز مانند انجام پیگیری به‌موقع، کیفیت پاسخگویی، تکمیل وظایف اداری و رضایت مراجعان امتیاز می‌گیرند. همچنین اطلاعات بالینی از CRM عمومی و دستیار هوش مصنوعی کاملاً جدا و محافظت‌شده است.", "امنیت و حریم خصوصی", 5],
  ["آیا می‌توانم واحد پول و تقویم را تغییر دهم؟", "بله. پیش‌فرض پارامیس برای بازار ایران واحد تومان، تقویم جلالی (شمسی) و منطقه زمانی Asia/Tehran است. در تنظیمات می‌توانید نمایش مبالغ را به ریال تغییر دهید یا تقویم میلادی را هم در کنار شمسی فعال کنید.", "تنظیمات", 6],
  ["پرداخت اشتراک در نسخه فعلی چگونه کار می‌کند؟", "ساختار درگاه‌های زرین‌پال و آیدی‌پی به‌صورت کامل با اعتبارسنجی سمت سرور پیاده‌سازی شده است. تا زمانی که کد پذیرنده واقعی (Merchant ID / API Key) در متغیرهای محیطی سرور تنظیم نشده باشد، پرداخت از طریق «درگاه آزمایشی پارامیس» با برچسب شفاف Sandbox انجام می‌شود تا کل چرخه اشتراک، فاکتور و تمدید قابل تست باشد. هیچ‌گاه پرداخت صرفاً با پارامتر مرورگر تأیید نمی‌شود.", "پرداخت و اشتراک", 7],
  ["آیا ارسال پیامک و تلگرام به‌صورت پیش‌فرض فعال است؟", "ارسال پیامک (کاوه‌نگار و ملی‌پیامک) و پیام‌رسان تلگرام معماری کامل API واقعی دارند؛ اما نیازمند کلید API پنل پیامک یا توکن ربات شخص کسب‌وکار هستند. تا قبل از ثبت و تأیید کلید در بخش «یکپارچه‌سازی‌ها»، سیستم صادقانه وضعیت «پیکربندی نشده» را نمایش می‌دهد و از اعلان داخلی استفاده می‌کند — هرگز ارسال پیام جعلی گزارش نمی‌شود.", "یکپارچه‌سازی‌ها", 8],
  ["اطلاعات کسب‌وکار من با سایر سازمان‌ها مخلوط می‌شود؟", "خیر. پارامیس یک معماری چندمستأجری (Multi-tenant) با ایزوله‌سازی اجباری در سطح سرور دارد. هر رکورد دارای orgId است و تمام کوئری‌ها، سرویس‌های هوش مصنوعی و APIهای خارجی پس از احراز هویت و بررسی عضویت، فقط ردیف‌های همان orgId را می‌خوانند یا تغییر می‌دهند. فضاهای نمایشی عمومی نیز کاملاً از داده‌های مشتریان واقعی جدا و با پرچم isDemo مشخص شده‌اند.", "امنیت و حریم خصوصی", 9],
  ["آیا پارامیس روی موبایل کار می‌کند و قابل نصب است؟", "بله. رابط کاربری پارامیس کاملاً واکنش‌گرا و موبایل‌فرست با منوی پایین صفحه و دکمه‌های مناسب لمس طراحی شده است. همچنین پشتیبانی کامل از استاندارد PWA (Manifest، Service Worker با کش مناسب، آیکون‌های اختصاصی و حالت آفلاین) به شما امکان می‌دهد پارامیس را روی اندروید و iOS مانند یک اپلیکیشن نصب کنید.", "موبایل و PWA", 10],
  ["می‌توانم فیلدها، ستون‌های قیف فروش و منوی من را تغییر دهم؟", "بله. «استودیو سفارشی‌سازی» به مدیر سازمان امکان می‌دهد بدون کدنویسی فیلدهای سفارشی (متن، عدد، تاریخ، انتخابی، چندانتخابی، چک‌باکس، مبلغ، موبایل و...) بسازد، مراحل قیف فروش را تغییر دهد، ترتیب و نمایش ماژول‌های منو را تنظیم کند، نقش‌ها و دسترسی‌ها را بسازد و قوانین XP را ویرایش کند. نصب مجدد یا بروزرسانی قالب هرگز سفارشی‌سازی‌ها یا داده‌های شما را بازنویسی نمی‌کند.", "شخصی‌سازی", 11],
  ["امکان خروجی گرفتن و چاپ فارسی گزارش‌ها وجود دارد؟", "بله. بخش گزارش‌ها و آنالیزها با فیلتر بازه زمانی شمسی کار می‌کند و خروجی CSV استاندارد (با BOM سازگار با اکسل فارسی) و خروجی Excel XML همراه با نمای چاپی اختصاصی فارسی (چیدمان راست‌به‌چپ و هدر شیک) دارد.", "گزارش‌ها", 12],
];

const BLOG_SEED = [
  {
    slug: "gamification-that-builds-culture-not-pressure",
    title: "گیمفیکیشن سالم در کسب‌وکار ایرانی؛ چطور تیم را بدون فرسودگی شغلی رشد دهیم؟",
    excerpt: "چرا سیستم‌های امتیازدهی شکست می‌خورند و چه اصولی باعث می‌شوند XP و ماموریت‌ها فرهنگ همکاری و پیشرفت بسازند، نه رقابت مخرب؟",
    category: "گیمفیکیشن",
    tags: ["گیمفیکیشن", "فرهنگ سازمانی", "انگیزش"],
    coverAccent: "#6334EB",
    readingMinutes: 6,
    content: `در بسیاری از کسب‌وکارها، اولین واکنش به واژه «گیمفیکیشن»، اختصاص امتیاز به فروش و ساخت یک جدول رده‌بندی (Leaderboard) است. تجربه نشان می‌دهد این رویکرد به‌تنهایی دو خطر جدی دارد: اول اینکه افراد روی یک شاخص فشار می‌آورند حتی اگر به ضرر مشتری تمام شود؛ دوم اینکه افرادی که در پایین جدول قرار می‌گیرند، دلسرد و کناره‌گیری می‌شوند.

## ۱. امتیاز بدهید به رفتار درست، نه فقط عدد نهایی

فروش نهایی یک معامله به عوامل زیادی مثل بودجه مشتری و زمان بازار بستگی دارد. اما کیفیت پیگیری، ثبت به‌موقع تماس با مشتری، تکمیل وظایف در زمان مقرر و ثبت بازخورد مشتری، رفتارهایی در کنترل فرد هستند. در پارامیس، قوانین XP بر پایه رویدادهای واقعی عملیاتی طراحی شده‌اند تا پیشرفت روزمره قابل مشاهده باشد.

## ۲. سکه و سطح دو مسیر جداگانه‌اند

یکی از اشتباهات رایج، کسر سطح کاربر هنگام خرید جایزه است. وقتی فرد با XP سطح خود را ارتقا داده و بعد با خرج کردن امتیاز یک سطح عقب برگردد، احساس تنبیه می‌کند. در پارامیس «سطح» فقط با مجموع XP بالا می‌رود، در حالی که «سکه» واحد خرج کردن در فروشگاه جوایز است و هیچ‌گاه سطح شما را پایین نمی‌آورد.

## ۳. سقف روزانه و جلوگیری از رقابت ناسالم

پارامیس برای هر قانون امتیاز، «سقف روزانه» (Daily Cap) دارد. این یعنی تکمیل ده‌ها وظیفه کوچک در یک ساعت شبانه باعث انفجار امتیاز نمی‌شود. همچنین پاداش‌های دستی مدیر نیازی به تغییر مستقیم عدد نیستند و از مسیر تأیید (Approval) و دفتر کل تراکنش‌های قابل حسابرسی عبور می‌کنند.

## ۴. ممنوعیت شاخص‌های آسیب‌زا در صنایع حساس

در صنایعی مانند سلامت و درمان، گیمفیکیشن هرگز نباید روی «حجم درمان» یا «تعداد نسخه» امتیاز بدهد. به همین دلیل در قالب کلینیک پارامیس، این معیارها در سطح کد قفل شده‌اند و حتی دستیار هوش مصنوعی نیز مجاز نیست برای آن‌ها ماموریت پیشنهاد بدهد.

## جمع‌بندی

گیمفیکیشن موفق وقتی شکل می‌گیرد که اهداف قابل دسترس، بازخورد فوری، پاداش‌های معنادار و قوانین شفاف و غیرقابل دست‌کاری کنار هم قرار بگیرند.`,
  },
  {
    slug: "ai-grounded-in-real-data-no-hallucination",
    title: "هوش مصنوعی که آمار جعلی نمی‌سازد؛ معماری دستیار داده‌محور در پارامیس",
    excerpt: "چطور دستیار هوش مصنوعی پارامیس بدون دسترسی به اطلاعات غیرمجاز، فقط از داده‌های واقعی دیتابیس کسب‌وکار شما پاسخ می‌دهد؟",
    category: "هوش مصنوعی",
    tags: ["هوش مصنوعی", "امنیت داده", "CRM"],
    coverAccent: "#2538E8",
    readingMinutes: 5,
    content: `یکی از بزرگ‌ترین نگرانی مدیران کسب‌وکار در استفاده از هوش مصنوعی، «توهم مدل» (Hallucination) است؛ یعنی اینکه مدل با اعتمادبه‌نفس کامل عددی اشتباه یا نمودار ساختگی به شما بدهد. در محیط مالی و فروش، یک عدد اشتباه می‌تواند تصمیم اشتباه بسازد.

## رویکرد پارامیس: Snapshot کنترل‌شده به‌جای اتصال آزاد

در معماری پارامیس، مدل زبانی هرگز مستقیماً به دیتابیس متصل نمی‌شود و اجازه اجرای SQL دلخواه ندارد. به جای آن، سرویس اختصاصی سرور پارامیس یک «عکس داده‌ای» (Snapshot) با کوئری‌های از پیش تعریف‌شده و امن می‌سازد:

1. ابتدا سازمان (Tenant) بر اساس عضویت واقعی کاربر مشخص می‌شود و هیچ درخواستی نمی‌تواند orgId سایر سازمان‌ها را بخواند.
2. سپس دسترسی‌های نقش کاربر بررسی می‌شوند. اگر نقش «صندوقدار» به گزارشات مالی دسترسی ندارد، اعداد سود و درآمد در Snapshot اصلاً قرار نمی‌گیرند.
3. در صنایع حساس مانند کلینیک، هیچ فیلد بالینی یا تشخیصی وارد Snapshot نمی‌شود و فقط آمار عملیاتی کلی و رضایت مراجعان استفاده می‌شود.

## اقدام‌های حساس فقط با تأیید انسان

وقتی دستیار هوش مصنوعی پیشنهاد می‌کند «برای ۱۲ مشتری غیرفعال ماموریت پیگیری بساز» یا «یک وظیفه فوری ایجاد کن»، این پیشنهادها به شکل کارت‌های قابل بررسی به کاربر نمایش داده می‌شوند. هیچ‌کدام به‌طور خودکار اجرا نمی‌شوند و فقط با کلیک تأیید کاربر و ثبت در لاگ حسابرسی اجرا می‌گردند.

## افت شفاف سرویس (Graceful Degradation)

اگر اعتبار سرویس هوش مصنوعی به پایان برسد یا مدل موقتاً در دسترس نباشد، پارامیس پیام خطای فنی و استک‌تریس نشان نمی‌دهد. به جای آن، رابط کاربری تمیزی دلیل را توضیح می‌دهد و امکان استفاده از سایر امکانات سامانه و بریف‌های پایه آماده را فراهم می‌کند.`,
  },
  {
    slug: "industry-templates-cafe-clinic-realestate",
    title: "چرا قالب صنعتی آماده مهم‌تر از یک دفترچه مخاطبین خالی است؟",
    excerpt: "بررسی اینکه موتور قالب‌های صنعتی پارامیس چطور برای کافه، املاک، سالن زیبایی و کلینیک تجربه متفاوت خلق می‌کند.",
    category: "صنایع",
    tags: ["قالب صنعتی", "کافه", "املاک", "کلینیک"],
    coverAccent: "#129B78",
    readingMinutes: 7,
    content: `وقتی یک مدیر کافه و یک مدیر دفتر املاک هر دو «نرم‌افزار مدیریت» می‌خواهند، نیازهای روزمره آن‌ها کاملاً متفاوت است. کافه به نقشه میزهای اشغال‌شده، سفارش سریع و سود منو نیاز دارد؛ املاک به بانک فایل‌های قیمت‌گذاری‌شده، تطبیق خواسته خریدار با فایل‌های موجود و محاسبه کمیسیون نیاز دارد.

## قالب صنعتی در پارامیس یک بسته کامل است

هر قالب در پارامیس فقط یک تم رنگی نیست، بلکه یک پکیج کامل شامل موارد زیر است:

- ساختار موجودیت‌ها و فیلدهای تخصصی (مثل متراژ، طبقه، منطقه برای ملکی)
- ماژول‌ها و منوی ناوبری منطبق بر کار روزانه آن صنعت
- مراحل قیف فروش و وضعیت‌های پروژه یا سرویس
- قوانین XP، ماموریت‌ها و نشان‌های اختصاصی
- گردش‌کارهای اتوماسیون آماده (مثل اختصاص سرنخ جدید یا هشدار انقضای قرارداد)
- دستورالعمل‌ها و پرسش‌های پیشنهادی دستیار هوش مصنوعی

## نصب امن و غیرمخرب

هنگام ساخت سازمان جدید یا فعال‌سازی قالب جدید از استودیو تنظیمات، موتور نصب پارامیس به‌صورت «Idempotent» عمل می‌کند. این یعنی اگر مدیری قبلاً نام مراحل فروش را تغییر داده یا قانون XP را ویرایش کرده باشد، نصب مجدد هرگز تنظیمات او و داده‌های مشتریانش را پاک نمی‌کند.

## چهارده صنعت توسعه‌یافته دیگر

علاوه بر هفت صنعت عمیق اصلی، پارامیس قالب‌های آماده‌ای برای ساختمان، خودرو، بیمه، گردشگری، حقوقی، عمده‌فروشی، مشاوره، حمل‌ونقل، آموزش زیبایی، باشگاه ورزشی و برگزاری رویدادها دارد که همگی با همان موتور یکپارچه قابل نصب و گسترش هستند.`,
  },
  {
    slug: "journaling-automation-visual-workflows",
    title: "اتوماسیون بدون کد در کسب‌وکار ایرانی: از رویداد تا اقدام در چند ثانیه",
    excerpt: "با سازنده گرهی گردش‌کار پارامیس، فرآیندهای تکراری مثل پیگیری سرنخ، یادآوری نوبت و هشدار قرارداد را خودکار کنید.",
    category: "اتوماسیون",
    tags: ["اتوماسیون", "گردش‌کار", "بهره‌وری"],
    coverAccent: "#C77414",
    readingMinutes: 5,
    content: `بخش زیادی از انرژی تیم‌های فروش و عملیات صرف کارهای تکراری می‌شود: دیدن یک درخواست جدید، تخصیص آن به یک کارشناس، ساخت وظیفه تماس و فرستادن پیام اطلاع‌رسانی. هر بار که انسان این زنجیره را انجام می‌دهد، احتمال فراموش شدن یا تأخیر وجود دارد.

## گره‌ها به جای کدنویسی

در بخش اتوماسیون پارامیس، یک گردش‌کار از گره‌های متصل به هم ساخته می‌شود:
- **گره شروع (Trigger):** مثلاً «سرنخ جدید ثبت شد» یا «سفارش تکمیل شد» یا «زمان‌بندی روزانه (مشتریان غایب)».
- **گره شرط (Condition):** بررسی یک شرط روی داده‌ها مثل «ارزش سرنخ بیش از ۵ میلیون تومان است؟» که خروجی آن به دو شاخه درست (True) و نادرست (False) تقسیم می‌شود.
- **گره اقدام (Action):** ساخت وظیفه، ثبت ماموریت، افزودن امتیاز باشگاه مشتریان یا ارسال پیام.
- **گره تأخیر و تأیید:** امکان توقف اجرا تا زمان مشخص یا توقف تا زمان تأیید مدیر.

## اطمینان از یک‌بار اجرا شدن

یکی از مهم‌ترین مسائل در اتوماسیون، «اجرای تکراری» است. اگر رویداد یک سفارش دو بار ارسال شود، نباید دو وظیفه تکراری برای مشتری ساخته شود. در پارامیس هر اجرای گردش‌کار با شناسه یکتای رویداد (Trigger Event ID) قفل می‌شود و هر رویداد برای هر گردش‌کار حداکثر یک بار پردازش می‌شود.

## ثبت کامل تاریخچه و تست آزمایشی

هر گره‌ای که اجرا می‌شود، خروجی‌اش در «لاگ مراحل» ذخیره می‌گردد تا مدیر بتواند دقیقاً ببیند کدام شرط True یا False شد، چه وظیفه‌ای ساخته شد و کجا خطا رخ داد. همچنین دکمه «اجرای آزمایشی» به شما امکان می‌دهد قبل از فعال‌سازی عمومی، گردش‌کار را با داده نمونه تست کنید.`,
  },
];

export async function seedPlatform(): Promise<void> {
  const db = getDb();

  // 1) Plans — insert missing by code; never overwrite admin price edits
  const existingPlans = await db.select({ code: plans.code }).from(plans);
  const existingCodes = new Set(existingPlans.map((p) => p.code));
  for (const p of PLAN_SEED) {
    if (!existingCodes.has(p.code)) {
      await db.insert(plans).values({ ...p, isActive: true });
    }
  }

  // 2) Template registry — insert missing by templateKey
  const existingRegs = await db.select({ templateKey: templateRegistry.templateKey }).from(templateRegistry);
  const existingRegKeys = new Set(existingRegs.map((r) => r.templateKey));
  for (const t of TEMPLATE_LIST) {
    if (!existingRegKeys.has(t.key)) {
      await db.insert(templateRegistry).values({
        templateKey: t.key,
        version: t.version,
        status: "published",
        nameFa: t.nameFa,
        nameEn: t.nameEn,
        overrides: {},
      });
    }
  }

  // 3) Coupons
  const existingCoupons = await db.select({ code: coupons.code }).from(coupons);
  const couponCodes = new Set(existingCoupons.map((c) => c.code));
  for (const c of [
    { code: "PARAMIS10", percentOff: 10, maxUses: 500, usedCount: 0, validUntil: addDays(new Date(), 365), isActive: true },
    { code: "STARTUP25", percentOff: 25, maxUses: 200, usedCount: 12, validUntil: addDays(new Date(), 180), isActive: true },
    { code: "GROWTH50", percentOff: 50, maxUses: 30, usedCount: 4, validUntil: addDays(new Date(), 60), isActive: true },
  ]) {
    if (!couponCodes.has(c.code)) await db.insert(coupons).values(c);
  }

  // 4) FAQs — only if table empty
  const existingFaq = await db.select({ id: faqs.id }).from(faqs).limit(1);
  if (!existingFaq.length) {
    for (const [question, answer, category, sortOrder] of FAQ_SEED) {
      await db.insert(faqs).values({ question, answer, category, sortOrder, isPublished: true });
    }
  }

  // 5) Blog posts — insert missing by slug
  const existingBlogs = await db.select({ slug: blogPosts.slug }).from(blogPosts);
  const existingSlugs = new Set(existingBlogs.map((b) => b.slug));
  for (const b of BLOG_SEED) {
    if (!existingSlugs.has(b.slug)) {
      await db.insert(blogPosts).values({
        slug: b.slug,
        title: b.title,
        excerpt: b.excerpt,
        content: b.content,
        category: b.category,
        tags: b.tags,
        coverAccent: b.coverAccent,
        authorName: "تیم تحقیق و توسعه پارامیس",
        seoTitle: `${b.title} | وبلاگ پارامیس`,
        seoDescription: b.excerpt,
        status: "published",
        publishedAt: addDays(new Date(), -14),
        readingMinutes: b.readingMinutes,
      });
    }
  }

  // 6) CMS landing meta pages
  for (const p of [
    { pageKey: "home", seoTitle: "پارامیس (PARAMIS) | سیستم‌عامل کسب‌وکار هوشمند برای هر کسب‌وکار", seoDescription: "پارامیس (PARAMIS) یک سیستم‌عامل کسب‌وکار (BOS) هوشمند و یکپارچه برای هر کسب‌وکار است؛ CRM، فروش، انبار، مالی، اتوماسیون، گیمفیکیشن و دستیار هوش مصنوعی در ۱۸ قالب صنعتی تخصصی.", heroTitle: "تمام کسب‌وکارت، در یک پلتفرم هوشمند.", heroSubtitle: "پارامیس یک فضای کاری هوشمند و اختصاصی برای کسب‌وکار شماست؛ از مدیریت مشتریان و تیم گرفته تا فروش، اتوماسیون و رشد هوشمند." },
    { pageKey: "pricing", seoTitle: "تعرفه و قیمت اشتراک پارامیس | طرح‌های رایگان تا سازمانی", seoDescription: "تعرفه شفاف اشتراک پارامیس به تومان با محدودیت‌های شفاف کاربران، شعب، هوش مصنوعی و اتوماسیون. ۱۴ روز آزمایشی رایگان و امکان تغییر طرح در هر زمان.", heroTitle: "سرمایه‌گذاری شفاف روی رشد کسب‌وکار شما", heroSubtitle: "بدون هزینه پنهان؛ هر طرح دقیقاً بر اساس سقف‌های منابع پایگاه داده محاسبه و اجرا می‌شود." },
    { pageKey: "about", seoTitle: "درباره پارامیس | مأموریت، فلسفه محصول و چشم‌انداز", seoDescription: "داستان شکل‌گیری پارامیس و راهکار ما برای ساده‌سازی سیستم‌های پیچیده کسب‌وکار با هوش مصنوعی قابل اعتماد و گیمفیکیشن اخلاقی.", heroTitle: "فناوری که زبان کسب‌وکارهای ایرانی را می‌فهمد", heroSubtitle: "پارامیس با هدف حذف فاصله بین ابزارهای پیچیده جهانی و واقعیت روزمره کسب‌وکارهای ایرانی ساخته شده است." },
  ]) {
    const ex = await db.select({ id: cmsPages.id }).from(cmsPages).where(eq(cmsPages.pageKey, p.pageKey)).limit(1);
    if (!ex.length) {
      await db.insert(cmsPages).values({ ...p, extra: {} });
      if (p.pageKey === "home") {
        await db.update(cmsPages).set({
          seoTitle: p.seoTitle,
          seoDescription: p.seoDescription,
          heroTitle: p.heroTitle,
          updatedAt: new Date(),
        }).where(and(eq(cmsPages.pageKey, "home"), eq(cmsPages.heroTitle, "مدیریت کسب‌وکارت، در سطحی فراتر.")));
      }
    }
  }

  // 7) Super Admin user — password comes from SUPER_ADMIN_PASSWORD env or a random per-install secret.
  // Never use a publicly-known demo password. If a legacy demo password hash is present, rotate it immediately.
  const adminEmail = PLATFORM_ADMIN_EMAIL;
  const envPw = process.env.SUPER_ADMIN_PASSWORD && process.env.SUPER_ADMIN_PASSWORD.length >= 12 ? process.env.SUPER_ADMIN_PASSWORD : null;
  const existingAdmin = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1);
  if (!existingAdmin.length) {
    await db.insert(users).values({
      unionId: `email:${adminEmail}`,
      name: "مدیر ارشد پارامیس",
      email: adminEmail,
      role: "admin",
      passwordHash: hashPassword(envPw ?? randomToken(24)),
      emailVerified: true,
      preferredLocale: "fa",
      lastSignInAt: new Date(),
    });
  } else {
    const patchAdmin: { role?: "admin"; passwordHash?: string } = {};
    if (existingAdmin[0].role !== "admin") patchAdmin.role = "admin";
    if (verifyPassword(DEMO_PASSWORD, existingAdmin[0].passwordHash) || (!envPw && !existingAdmin[0].passwordHash)) {
      patchAdmin.passwordHash = hashPassword(envPw ?? randomToken(24));
    } else if (envPw && !verifyPassword(envPw, existingAdmin[0].passwordHash)) {
      patchAdmin.passwordHash = hashPassword(envPw);
    }
    if (Object.keys(patchAdmin).length) {
      await db.update(users).set(patchAdmin).where(eq(users.id, existingAdmin[0].id));
    }
  }

  // Also link OWNER_UNION_ID user to admin role if it exists and admin already set via OAuth
  if (process.env.OWNER_UNION_ID) {
    await db.update(users).set({ role: "admin" }).where(eq(users.unionId, process.env.OWNER_UNION_ID));
  }

  // 8) Seven flagship demo tenants — seeded if not already present
  for (const key of FLAGSHIP_KEYS) {
    const t = getTemplate(key);
    const existing = await db.select({ id: organizations.id, isDemo: organizations.isDemo }).from(organizations).where(eq(organizations.slug, t.demoSlug)).limit(1);
    if (existing[0]) continue;
    const { orgId } = await ensureDemoTenant(key);
    // Ensure installation complete (idempotent)
    await installTemplateForOrg(orgId, t.key);
  }

  // Ensure demo accounts are verified (in case demo tenants were created first)
  for (const email of Object.values(DEMO_OWNER_EMAILS)) {
    await db.update(users).set({ emailVerified: true }).where(eq(users.email, email));
  }
}
