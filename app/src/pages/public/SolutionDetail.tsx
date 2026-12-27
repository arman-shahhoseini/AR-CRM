import { Link, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Layers,
  Play,
  Sparkles,
  Target,
  Trophy,
  Users,
  Workflow,
  AlertCircle,
  BarChart3,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button, ErrorBanner, PageLoading } from "@/components/common";
import { IconByName } from "@/lib/brand";
import { usePageSeo } from "@/lib/seo";
import { toFaDigits } from "@/lib/format";
import { faqPageJsonLd, serviceJsonLd } from "@/components/marketing/seo-data";
import { FaqList, IndustryCard } from "@/components/marketing/blocks";

export default function SolutionDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const pageQ = trpc.orgs.solutionPage.useQuery({ slug }, { enabled: slug.length > 0, retry: false });
  const listQ = trpc.orgs.listTemplates.useQuery(undefined, { staleTime: 300_000, enabled: slug.length > 0 });

  const enterMut = trpc.orgs.enterDemo.useMutation({
    onSuccess: async (res) => {
      localStorage.setItem("paramis_active_org", String(res.orgId));
      await utils.invalidate();
      navigate(`/app?org=${res.orgId}`);
    },
  });

  const data = pageQ.data;
  const notFound = slug.length === 0 || (pageQ.isError && !data);

  usePageSeo(
    notFound
      ? {
          title: "صفحه صنعت یافت نشد | پارامیس",
          description: "صفحه صنعت مورد نظر در پارامیس یافت نشد.",
          canonicalPath: `/solutions/${slug || ""}`,
          noindex: true,
          jsonLd: [],
        }
      : {
          title: data?.seo.title || "راهکار صنعتی پارامیس",
          description: data?.seo.description || "راهکار صنعتی پارامیس",
          canonicalPath: `/solutions/${data?.slug || slug}`,
          jsonLd: data
            ? [
                serviceJsonLd(data.seo.title || data.template.nameFa, data.seo.description || data.template.descriptionFa, `/solutions/${data.slug}`),
                ...(data.seo.faqs.length ? [faqPageJsonLd(data.seo.faqs)] : []),
              ]
            : [],
        },
  );

  if (pageQ.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-24">
        <PageLoading label="در حال بارگذاری راهکار صنعتی..." />
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <div className="brand-card p-8 text-center sm:p-12">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
            <AlertCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-2xl font-black sm:text-3xl">صفحه صنعت یافت نشد</h1>
          <p className="mt-4 text-sm leading-8 text-[var(--text-secondary)]">
            نشانی «<span dir="ltr">/solutions/{slug}</span>» با هیچ یک از قالب‌های صنعتی فعال پارامیس مطابقت ندارد. ممکن است نشانی تغییر کرده باشد یا اشتباه تایپ شده باشد.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/industries"><Button>مشاهده هر ۱۸ صنعت</Button></Link>
            <Link to="/solutions/restaurant"><Button variant="outline">راهکار رستوران</Button></Link>
            <Link to="/"><Button variant="ghost">بازگشت به صفحه اصلی</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  const { template: t, seo } = data;
  const allTemplates = listQ.data ?? [];
  const related = [
    ...allTemplates.filter((x) => x.key !== t.key && x.category === t.category),
    ...allTemplates.filter((x) => x.key !== t.key && x.category !== t.category),
  ].slice(0, 4);

  const defaultModules = t.modules.filter((m) => m.defaultEnabled);
  const cmsHeroTitle = data.cms?.heroTitle;
  const cmsHeroSub = data.cms?.heroSubtitle;

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[var(--border-color)] bg-[var(--bg-muted)] py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav aria-label="مسیر صفحه" className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-faint)]">
            <Link to="/" className="hover:text-[var(--accent-primary)]">خانه</Link>
            <span>/</span>
            <Link to="/industries" className="hover:text-[var(--accent-primary)]">صنایع</Link>
            <span>/</span>
            <span className="font-bold text-[var(--text-primary)]">{data.displayNameFa}</span>
          </nav>

          <div className="mt-8 grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent-primary)] shadow-sm">
                <IconByName name={t.icon} className="h-4 w-4" />
                <span>راهکار اختصاصی {data.displayNameFa}</span>
              </div>

              <h1 className="mt-5 text-3xl font-black leading-tight sm:text-4xl lg:text-5xl">
                {cmsHeroTitle || seo.heroHeadline || `سیستم مدیریت ${data.displayNameFa} پارامیس`}
              </h1>
              <p className="mt-5 text-base leading-9 text-[var(--text-secondary)]">{cmsHeroSub || seo.heroSub || data.displayTaglineFa}</p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" loading={enterMut.isPending} onClick={() => enterMut.mutate({ slug: t.demoSlug || t.key })}>
                  <Play className="h-4 w-4" /> ورود به دموی زنده {t.nameFa}
                </Button>
                <Link to={`/register?industry=${encodeURIComponent(t.key)}`}>
                  <Button size="lg" variant="outline">شروع با قالب {data.displayNameFa} <ArrowLeft className="h-4 w-4" /></Button>
                </Link>
              </div>

              {enterMut.isError ? (
                <div className="mt-4 max-w-lg"><ErrorBanner message={enterMut.error.message || "ورود به نسخه نمایشی با خطا مواجه شد."} /></div>
              ) : null}

              <div className="mt-8 flex flex-wrap gap-2">
                {t.modules.slice(0, 6).map((m) => (
                  <span key={m.key} className="rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]">{m.labelFa}</span>
                ))}
              </div>
            </div>

            {/* Scenario card */}
            <div className="lg:col-span-5">
              <div className="brand-card border-r-4 border-r-[var(--accent-primary)] p-6 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent-on-soft)]">سناریوی واقعی روزمره</span>
                  <span className="text-xs font-bold text-[var(--text-faint)]">{seo.scenario.business}</span>
                </div>
                <h2 className="mt-4 text-lg font-black">یک روز کاری در {data.displayNameFa}</h2>
                <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">{seo.scenario.context}</p>
                <h3 className="mt-5 text-xs font-extrabold text-[var(--text-primary)]">اقدام‌های ثبت‌شده در پارامیس:</h3>
                <ul className="mt-3 space-y-2">
                  {seo.scenario.actions.map((a) => (
                    <li key={a} className="flex items-start gap-2 text-xs leading-6 text-[var(--text-primary)]">
                      <CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 rounded-2xl bg-[var(--success-soft)] p-4 text-xs leading-7 text-[var(--success)]">
                  <strong>نتیجه کسب‌شده: </strong>{seo.scenario.outcome}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PAINS & SOLUTIONS */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <span className="text-xs font-extrabold text-[var(--danger)]">چالش‌های امروز {data.displayNameFa}</span>
              <h2 className="mt-2 text-2xl font-black sm:text-3xl">مشکلاتی که هر روز وقت و هزینه می‌سازند</h2>
              <div className="mt-6 space-y-4">
                {seo.pains.map((p) => (
                  <div key={p.title} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
                    <h3 className="text-sm font-black text-[var(--text-primary)]">{p.title}</h3>
                    <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{p.desc}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <span className="text-xs font-extrabold text-[var(--success)]">پاسخ پارامیس</span>
              <h2 className="mt-2 text-2xl font-black sm:text-3xl">راهکارهای متصل به داده واقعی</h2>
              <div className="mt-6 space-y-4">
                {seo.solutions.map((s) => {
                  const mod = t.modules.find((m) => m.key === s.moduleKey);
                  return (
                    <div key={s.title} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-[var(--accent-primary)]">{s.title}</h3>
                        {mod ? <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-secondary)]">ماژول: {mod.labelFa}</span> : null}
                      </div>
                      <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{s.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WORKFLOW */}
      <section className="border-y border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-black sm:text-3xl">گردش کار پیشنهادی در قالب {data.displayNameFa}</h2>
            <p className="mt-3 text-sm leading-8 text-[var(--text-secondary)]">این مراحل با ماژول‌های فعال قالب شما هماهنگ شده‌اند و هر کدام داده واقعی در پایگاه‌داده ثبت می‌کنند.</p>
          </div>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {seo.workflowSteps.map((w, i) => (
              <li key={w.title} className="brand-card p-6">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-sm font-black text-white">{toFaDigits(i + 1)}</span>
                <h3 className="mt-4 text-base font-black">{w.title}</h3>
                <p className="mt-2 text-xs leading-7 text-[var(--text-secondary)]">{w.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* AI & GAMIFICATION */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="brand-card p-7 sm:p-8">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><Bot className="h-5 w-5" /></span>
              <h2 className="mt-4 text-xl font-black">هوش مصنوعی ویژه {data.displayNameFa}</h2>
              <p className="mt-2 text-xs text-[var(--text-faint)]">همه فراخوانی‌ها با تأیید کاربر و در چارچوب مجوزهای نقش او اجرا می‌شوند.</p>
              <ul className="mt-5 space-y-3">
                {seo.aiCapabilities.map((c) => (
                  <li key={c} className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-muted)] p-3.5 text-xs leading-6 text-[var(--text-primary)]">
                    <Sparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="brand-card p-7 sm:p-8">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)]"><Trophy className="h-5 w-5" /></span>
              <h2 className="mt-4 text-xl font-black">بازی‌سازی و انگیزش تیم {data.displayNameFa}</h2>
              <p className="mt-2 text-xs text-[var(--text-faint)]">XP فقط از رویدادهای واقعی ثبت‌شده در سرور ساخته می‌شود.</p>
              <ul className="mt-5 space-y-3">
                {seo.gamificationExamples.map((g) => (
                  <li key={g} className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-muted)] p-3.5 text-xs leading-6 text-[var(--text-primary)]">
                    <Trophy className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                    <span>{g}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* ROLES, KPIS, MODULES */}
          <div className="mt-12 grid gap-6 lg:grid-cols-12">
            <div className="brand-card p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[var(--accent-primary)]" />
                <h2 className="text-lg font-black">نقش‌های سازمانی در قالب {data.displayNameFa}</h2>
              </div>
              <div className="mt-4 space-y-3">
                {t.roles.map((r) => (
                  <div key={r.key} className="rounded-xl bg-[var(--bg-muted)] p-3.5">
                    <p className="text-xs font-extrabold">{r.labelFa}</p>
                    <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{r.dashboardFocus}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-6 lg:col-span-7">
              <div className="brand-card p-6">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[var(--accent-primary)]" />
                  <h2 className="text-lg font-black">شاخص‌های کلیدی عملکرد (KPI) این صنعت</h2>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {t.kpis.map((k) => (
                    <div key={k.key} className="rounded-xl border border-[var(--border-color)] p-3 text-xs font-bold">{k.label}</div>
                  ))}
                </div>
              </div>

              <div className="brand-card p-6">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[var(--accent-primary)]" />
                  <h2 className="text-lg font-black">ماژول‌های پیش‌فرض فعال ({toFaDigits(defaultModules.length)} ماژول)</h2>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {defaultModules.map((m) => (
                    <span key={m.key} className="rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]">{m.labelFa}</span>
                  ))}
                </div>
                {t.projectFields && t.projectFields.length > 0 ? (
                  <div className="mt-5 border-t border-[var(--border-color)] pt-4">
                    <h3 className="text-xs font-extrabold text-[var(--text-secondary)]">فیلدهای تخصصی {t.projectNoun}:</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {t.projectFields.map((f) => (
                        <span key={f.key} className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-on-soft)]">{f.label}</span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {t.hasProperties ? (
                  <p className="mt-4 flex items-center gap-2 text-xs font-bold text-[var(--success)]"><Target className="h-4 w-4" /> شامل مدیریت فایل ملکی و تطبیق هوشمند فایل با نیاز مشتری</p>
                ) : null}
                {t.medicalPrivacy ? (
                  <p className="mt-4 flex items-center gap-2 text-xs font-bold text-[var(--danger)]"><Workflow className="h-4 w-4" /> دارای سازوکار محرمانگی پرونده بالینی و نقش‌های مجاز پزشکی</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      {seo.faqs.length > 0 ? (
        <section className="border-t border-[var(--border-color)] bg-[var(--bg-muted)] py-16 lg:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-black sm:text-3xl">سوالات متداول {data.displayNameFa}</h2>
            <div className="mt-8"><FaqList items={seo.faqs} /></div>
          </div>
        </section>
      ) : null}

      {/* RELATED */}
      {related.length > 0 ? (
        <section className="py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-2xl font-black">صنایع مرتبط دیگر</h2>
              <Link to="/industries" className="inline-flex min-h-[44px] items-center text-xs font-bold text-[var(--accent-primary)]">مشاهده همه ۱۸ صنعت <ArrowLeft className="mr-1 h-3.5 w-3.5" /></Link>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((r) => (
                <IndustryCard key={r.key} t={r} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="brand-deep-surface mx-auto max-w-7xl rounded-[28px] p-8 text-center sm:p-12">
          <h2 className="text-2xl font-black text-[#FCFBF9]">قالب {data.displayNameFa} را همین امروز امتحان کنید</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-8 text-[#CFC9BF]">{data.displayTaglineFa}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to={`/register?industry=${encodeURIComponent(t.key)}`}><Button variant="lime" size="lg">ساخت فضای کاری {data.displayNameFa}</Button></Link>
            <Link to="/pricing"><Button variant="dark" size="lg" className="border border-white/20">مشاهده تعرفه‌ها</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
