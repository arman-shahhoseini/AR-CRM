export const Session = {
  cookieName: "kimi_sid",
  maxAgeMs: 365 * 24 * 60 * 60 * 1000,
} as const;

export const ErrorMessages = {
  unauthenticated: "لطفاً ابتدا وارد حساب کاربری خود شوید",
  insufficientRole: "شما مجوز لازم برای این عملیات را ندارید",
} as const;

export const Paths = {
  login: "/login",
  auth: "/auth",
  oauthCallback: "/api/oauth/callback",
} as const;

export const ALL_PERMISSIONS: { key: string; label: string; group: string }[] = [
  { key: "crm.view", label: "مشاهده مشتریان", group: "مشتریان و فروش" },
  { key: "crm.manage", label: "مدیریت و ثبت مشتریان", group: "مشتریان و فروش" },
  { key: "deals.view", label: "مشاهده قیف فروش", group: "مشتریان و فروش" },
  { key: "deals.manage", label: "مدیریت معاملات و سرنخ‌ها", group: "مشتریان و فروش" },
  { key: "tasks.view", label: "مشاهده وظایف", group: "کارها و تقویم" },
  { key: "tasks.manage", label: "مدیریت و واگذاری وظایف", group: "کارها و تقویم" },
  { key: "calendar.view", label: "مشاهده تقویم", group: "کارها و تقویم" },
  { key: "orders.view", label: "مشاهده سفارش‌ها و فاکتورها", group: "عملیات صنف" },
  { key: "orders.manage", label: "ثبت و مدیریت سفارش‌ها", group: "عملیات صنف" },
  { key: "catalog.view", label: "مشاهده منو / خدمات / محصولات", group: "عملیات صنف" },
  { key: "catalog.manage", label: "مدیریت منو، قیمت و خدمات", group: "عملیات صنف" },
  { key: "bookings.view", label: "مشاهده نوبت‌ها و رزروها", group: "عملیات صنف" },
  { key: "bookings.manage", label: "مدیریت نوبت و رزرو", group: "عملیات صنف" },
  { key: "properties.view", label: "مشاهده املاک و فایل‌ها", group: "عملیات صنف" },
  { key: "properties.manage", label: "مدیریت املاک", group: "عملیات صنف" },
  { key: "contracts.view", label: "مشاهده قراردادها", group: "مالی و قرارداد" },
  { key: "contracts.manage", label: "مدیریت قراردادها", group: "مالی و قرارداد" },
  { key: "projects.view", label: "مشاهده پروژه‌ها / پرونده‌ها", group: "عملیات صنف" },
  { key: "projects.manage", label: "مدیریت پروژه‌ها و پرونده‌ها", group: "عملیات صنف" },
  { key: "inventory.view", label: "مشاهده موجودی انبار", group: "انبار و تأمین" },
  { key: "inventory.manage", label: "مدیریت موجودی و تأمین‌کنندگان", group: "انبار و تأمین" },
  { key: "finance.view", label: "مشاهده اطلاعات مالی و تسویه", group: "مالی و قرارداد" },
  { key: "finance.manage", label: "مدیریت تسویه و پرداخت‌ها", group: "مالی و قرارداد" },
  { key: "team.view", label: "مشاهده اعضای تیم", group: "تیم و دسترسی" },
  { key: "team.manage", label: "مدیریت تیم، نقش‌ها و دسترسی‌ها", group: "تیم و دسترسی" },
  { key: "reports.view", label: "مشاهده گزارش‌ها و تحلیل‌ها", group: "گزارش و هوشمندی" },
  { key: "automation.view", label: "مشاهده اتوماسیون‌ها", group: "گزارش و هوشمندی" },
  { key: "automation.manage", label: "مدیریت و اجرای اتوماسیون", group: "گزارش و هوشمندی" },
  { key: "gamification.view", label: "مشاهده ماموریت‌ها و امتیازها", group: "بازی‌سازی" },
  { key: "gamification.manage", label: "مدیریت قوانین امتیاز و پاداش", group: "بازی‌سازی" },
  { key: "ai.use", label: "استفاده از دستیار هوش مصنوعی", group: "گزارش و هوشمندی" },
  { key: "medical.view", label: "دسترسی به اطلاعات بالینی محرمانه", group: "سلامت و حریم خصوصی" },
  { key: "medical.manage", label: "مدیریت سوابق بالینی", group: "سلامت و حریم خصوصی" },
  { key: "integrations.manage", label: "مدیریت اتصال‌ها، کلیدهای API و وب‌هوک", group: "سیستم" },
  { key: "billing.manage", label: "مدیریت اشتراک، پلن و فاکتورهای پرداخت", group: "سیستم" },
  { key: "settings.manage", label: "تنظیمات و سفارشی‌سازی فضای کاری", group: "سیستم" },
];

export const PERMISSION_LABELS: Record<string, string> = Object.fromEntries(
  ALL_PERMISSIONS.map((p) => [p.key, p.label]),
);

export const LEVELS: {
  level: number;
  nameFa: string;
  minXp: number;
  badge: string;
  perk: string;
}[] = [
  { level: 1, nameFa: "شروعگر", minXp: 0, badge: "spark", perk: "باز کردن صفحه ماموریت‌های روزانه" },
  { level: 2, nameFa: "پیشرونده", minXp: 300, badge: "zap", perk: "نشان پیشرونده در رتبه‌بندی تیم" },
  { level: 3, nameFa: "حرفه‌ای", minXp: 800, badge: "medal", perk: "افتتاح پاداش‌های سطح حرفه‌ای" },
  { level: 4, nameFa: "خبره عملیات", minXp: 1600, badge: "shield", perk: "نشان ویژه خبره در پروفایل" },
  { level: 5, nameFa: "قهرمان فروش", minXp: 2800, badge: "trophy", perk: "دسترسی به لیگ قهرمانان ماه" },
  { level: 6, nameFa: "استاد رشد", minXp: 4500, badge: "crown", perk: "لقب استاد رشد سازمانی" },
  { level: 7, nameFa: "افسانه پارامیس", minXp: 7000, badge: "gem", perk: "بالاترین افتخار فضای کاری" },
];

export function getLevelInfo(xp: number) {
  let current = LEVELS[0];
  for (const l of LEVELS) {
    if (xp >= l.minXp) current = l;
  }
  const next = LEVELS.find((l) => l.level === current.level + 1) ?? null;
  const span = next ? next.minXp - current.minXp : 1;
  const progress = next ? Math.min(100, Math.round(((xp - current.minXp) / span) * 100)) : 100;
  return { level: current.level, nameFa: current.nameFa, perk: current.perk, currentMin: current.minXp, nextMin: next?.minXp ?? current.minXp, nextNameFa: next?.nameFa ?? null, progress };
}

export const METRIC_LABELS: Record<string, string> = {
  tasks_completed: "تکمیل وظایف",
  deals_won: "معاملات موفق (بسته‌شده)",
  revenue: "درآمد ثبت‌شده",
  orders_completed: "سفارش‌های تکمیل‌شده",
  customers_added: "مشتریان جدید ثبت‌شده",
  bookings_completed: "نوبت‌ها / رزروهای انجام‌شده",
  activities_logged: "ثبت پیگیری و تماس با مشتری",
  xp_total: "مجموع XP کسب‌شده",
  streak_days: "روزهای پیوستگی فعالیت",
  feedback_high: "بازخورد رضایت ۵ ستاره",
};

export const SEGMENT_LABELS: Record<string, string> = {
  all: "همه مشتریان",
  vip: "مشتریان VIP",
  loyal: "مشتریان وفادار",
  new: "مشتریان جدید",
  at_risk: "در معرض ریزش",
  lead: "سرنخ فروش",
};

export const IRAN_PROVINCES = [
  "تهران", "اصفهان", "فارس", "خراسان رضوی", "خوزستان", "آذربایجان شرقی", "آذربایجان غربی",
  "کرمان", "مازندران", "گیلان", "سمنان", "البرز", "قم", "مرکزی", "یزد", "کرمانشاه",
  "همدان", "لرستان", "کردستان", "هرمزگان", "بوشهر", "سیستان و بلوچستان", "چهارمحال و بختیاری",
  "اردبیل", "زنجان", "گلستان", "خراسان شمالی", "خراسان جنوبی", "ایلام", "کهگیلویه و بویراحمد",
];
