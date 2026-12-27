import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { RouterInputs, RouterOutputs } from "@/lib/router-types";
import { Button, Badge, ConfirmModal, DataTable, ErrorBanner, Field, Input, Modal, PageLoading, Select, Tabs, Textarea, Toggle } from "@/components/common";
import { formatJalaliDate, formatJalaliDateTime, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { AdminSectionCard, SubHeading, statusBadge } from "./adminShared";

type ContentData = RouterOutputs["admin"]["content"];

const PAGE_KEY_LABELS: Record<string, string> = {
  home: "صفحه اصلی (/)",
  features: "امکانات (/features)",
  solutions: "راهکارها (/solutions)",
  pricing: "تعرفه‌ها (/pricing)",
  about: "درباره ما (/about)",
  contact: "تماس با ما (/contact)",
  faq: "سوالات متداول (/faq)",
  blog: "وبلاگ (/blog)",
};

export function AdminContentSection() {
  const [tab, setTab] = useState("blog");
  const q = trpc.admin.content.useQuery(undefined, { retry: false });

  return (
    <div className="space-y-5">
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "blog", label: "مقالات وبلاگ", count: q.data?.blog.length },
          { key: "faqs", label: "سوالات متداول", count: q.data?.faqs.length },
          { key: "pages", label: "سئوی صفحات", count: q.data?.pages.length },
          { key: "contacts", label: "پیام‌های تماس", count: q.data?.contacts.length },
          { key: "tickets", label: "تیکت‌های پشتیبانی", count: q.data?.tickets.length },
        ]}
      />
      {q.isLoading ? <PageLoading /> : null}
      {q.isError ? <ErrorBanner message={friendlyError(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data ? (
        <>
          {tab === "blog" ? <BlogsPanel items={q.data.blog} /> : null}
          {tab === "faqs" ? <FaqsPanel items={q.data.faqs} /> : null}
          {tab === "pages" ? <PagesPanel items={q.data.pages} /> : null}
          {tab === "contacts" ? <ContactsPanel items={q.data.contacts} /> : null}
          {tab === "tickets" ? <TicketsPanel items={q.data.tickets} /> : null}
        </>
      ) : null}
    </div>
  );
}

function BlogsPanel({ items }: { items: ContentData["blog"] }) {
  const utils = trpc.useUtils();
  const saveMut = trpc.admin.saveBlog.useMutation();
  const deleteMut = trpc.admin.deleteBlog.useMutation();
  const [target, setTarget] = useState<ContentData["blog"][number] | null | "new">(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentData["blog"][number] | null>(null);

  return (
    <AdminSectionCard
      title="مدیریت وبلاگ فارسی"
      description="مقالات منتشرشده بلافاصله در مسیر /blog و /blog/:slug نمایش داده می‌شوند."
      actions={<Button onClick={() => setTarget("new")}><Plus className="ml-1 h-4 w-4" />مقاله جدید</Button>}
    >
      <DataTable
        rows={items}
        columns={[
          { key: "title", header: "عنوان", render: (p) => <div><p className="font-bold">{p.title}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">/blog/{p.slug}</p></div> },
          { key: "category", header: "دسته", render: (p) => p.category },
          { key: "status", header: "وضعیت", render: (p) => statusBadge(p.status) },
          { key: "date", header: "تاریخ", render: (p) => formatJalaliDate(p.publishedAt || p.createdAt) },
          {
            key: "actions",
            header: "عملیات",
            render: (p) => (
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setTarget(p)}>ویرایش</Button>
                <Button size="sm" variant="danger" onClick={() => setDeleteTarget(p)}>حذف</Button>
              </div>
            ),
          },
        ]}
      />

      {target ? (
        <BlogModal
          key={target === "new" ? "new" : target.id}
          post={target === "new" ? null : target}
          loading={saveMut.isPending}
          onClose={() => setTarget(null)}
          onSave={(p) => saveMut.mutate(p, {
            onSuccess: () => { toast.success("مقاله ذخیره شد."); setTarget(null); utils.admin.content.invalidate(); utils.cms.blogList.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف مقاله وبلاگ"
        description={`آیا از حذف دائمی مقاله «${deleteTarget?.title}» مطمئن هستید؟`}
        danger
        confirmLabel="حذف مقاله"
        loading={deleteMut.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMut.mutate({ id: deleteTarget.id }, {
            onSuccess: () => { toast.success("مقاله حذف شد."); setDeleteTarget(null); utils.admin.content.invalidate(); utils.cms.blogList.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          });
        }}
      />
    </AdminSectionCard>
  );
}

function BlogModal({
  post,
  loading,
  onClose,
  onSave,
}: {
  post: ContentData["blog"][number] | null;
  loading: boolean;
  onClose: () => void;
  onSave: (p: RouterInputs["admin"]["saveBlog"]) => void;
}) {
  const [slug, setSlug] = useState(post?.slug || "");
  const [title, setTitle] = useState(post?.title || "");
  const [category, setCategory] = useState(post?.category || "مدیریت کسب‌وکار");
  const [excerpt, setExcerpt] = useState(post?.excerpt || "");
  const [content, setContent] = useState(post?.content || "");
  const [tagsText, setTagsText] = useState(() => (Array.isArray(post?.tags) ? (post?.tags as string[]).join("، ") : ""));
  const [coverAccent, setCoverAccent] = useState(post?.coverAccent || "#C74D38");
  const [authorName, setAuthorName] = useState(post?.authorName || "تیم پارامیس");
  const [seoTitle, setSeoTitle] = useState(post?.seoTitle || "");
  const [seoDescription, setSeoDescription] = useState(post?.seoDescription || "");
  const [status, setStatus] = useState<"draft" | "published">(post?.status === "published" ? "published" : "draft");
  const [readingMinutes, setReadingMinutes] = useState(String(post?.readingMinutes ?? 5));

  const rm = Number(readingMinutes);
  const valid = slug.trim().length >= 2 && title.trim().length >= 4 && category.trim().length >= 2 && content.trim().length >= 50 && Number.isInteger(rm) && rm >= 1 && rm <= 60;
  const tags = tagsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);

  return (
    <Modal
      open
      onClose={onClose}
      title={post ? "ویرایش مقاله" : "مقاله جدید"}
      size="xl"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button
            disabled={!valid}
            loading={loading}
            onClick={() =>
              onSave({
                id: post?.id,
                slug: slug.trim(),
                title: title.trim(),
                excerpt: excerpt.trim(),
                content: content.trim(),
                category: category.trim(),
                tags,
                coverAccent: coverAccent || "#C74D38",
                authorName: authorName.trim() || "تیم پارامیس",
                seoTitle: seoTitle.trim() || undefined,
                seoDescription: seoDescription.trim() || undefined,
                status,
                readingMinutes: rm,
              })
            }
          >
            ذخیره مقاله
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="عنوان مقاله (حداقل ۴ نویسه)" required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="اسلاگ لاتین URL" required><Input dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="bos-for-small-business" /></Field>
          <Field label="دسته‌بندی" required><Input value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
          <Field label="نویسنده"><Input value={authorName} onChange={(e) => setAuthorName(e.target.value)} /></Field>
          <Field label="زمان مطالعه (دقیقه)"><Input type="number" min={1} max={60} dir="ltr" value={readingMinutes} onChange={(e) => setReadingMinutes(e.target.value)} /></Field>
          <Field label="رنگ کاور (HEX)"><Input dir="ltr" value={coverAccent} onChange={(e) => setCoverAccent(e.target.value)} /></Field>
        </div>
        <Field label="خلاصه کوتاه"><Textarea rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} /></Field>
        <Field label="متن کامل مقاله (حداقل ۵۰ نویسه؛ تیترهای ## و فهرست - پشتیبانی می‌شود)" required error={content.trim().length < 50 ? `طول فعلی متن: ${toFaDigits(content.trim().length)} نویسه` : undefined}>
          <Textarea rows={10} value={content} onChange={(e) => setContent(e.target.value)} />
        </Field>
        <Field label="برچسب‌ها (با ویرگول جدا کنید — حداکثر ۱۰)"><Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="عنوان سئو"><Input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} placeholder="خالی = خودکار" /></Field>
          <Field label="توضیحات سئو"><Input value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} placeholder="خالی = خلاصه مقاله" /></Field>
        </div>
        <Field label="وضعیت انتشار">
          <Select value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published")}>
            <option value="published">انتشار عمومی</option>
            <option value="draft">ذخیره به‌عنوان پیش‌نویس</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

function FaqsPanel({ items }: { items: ContentData["faqs"] }) {
  const utils = trpc.useUtils();
  const saveMut = trpc.admin.saveFaq.useMutation();
  const deleteMut = trpc.admin.deleteFaq.useMutation();
  const [target, setTarget] = useState<ContentData["faqs"][number] | null | "new">(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentData["faqs"][number] | null>(null);

  return (
    <AdminSectionCard title="سوالات متداول سایت" description="در صفحه /faq، صفحه اصلی و داده ساختاریافته FAQPage نمایش داده می‌شوند." actions={<Button onClick={() => setTarget("new")}><Plus className="ml-1 h-4 w-4" />سوال جدید</Button>}>
      <div className="space-y-2.5">
        {items.map((f) => (
          <div key={f.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--border-color)] p-4">
            <div className="max-w-3xl">
              <p className="text-sm font-bold">{f.question}</p>
              <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">{f.answer}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone="neutral">{f.category}</Badge>
                <Badge tone={f.isPublished ? "green" : "amber"}>{f.isPublished ? "منتشرشده" : "پیش‌نویس"}</Badge>
                <Badge tone="neutral">ترتیب: {toFaDigits(f.sortOrder)}</Badge>
              </div>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" variant="outline" onClick={() => setTarget(f)}>ویرایش</Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteTarget(f)}>حذف</Button>
            </div>
          </div>
        ))}
        {items.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-faint)]">سوال متداولی ثبت نشده است.</p> : null}
      </div>

      {target ? (
        <FaqModal
          key={target === "new" ? "new" : target.id}
          item={target === "new" ? null : target}
          loading={saveMut.isPending}
          onClose={() => setTarget(null)}
          onSave={(p) => saveMut.mutate(p, {
            onSuccess: () => { toast.success("سوال متداول ذخیره شد."); setTarget(null); utils.admin.content.invalidate(); utils.cms.faqs.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف سوال متداول"
        description={`سوال «${deleteTarget?.question}» حذف شود؟`}
        danger
        loading={deleteMut.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMut.mutate({ id: deleteTarget.id }, {
            onSuccess: () => { toast.success("حذف شد."); setDeleteTarget(null); utils.admin.content.invalidate(); utils.cms.faqs.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          });
        }}
      />
    </AdminSectionCard>
  );
}

function FaqModal({
  item,
  loading,
  onClose,
  onSave,
}: {
  item: ContentData["faqs"][number] | null;
  loading: boolean;
  onClose: () => void;
  onSave: (p: RouterInputs["admin"]["saveFaq"]) => void;
}) {
  const [question, setQuestion] = useState(item?.question || "");
  const [answer, setAnswer] = useState(item?.answer || "");
  const [category, setCategory] = useState(item?.category || "عمومی");
  const [sortOrder, setSortOrder] = useState(String(item?.sortOrder ?? 0));
  const [isPublished, setIsPublished] = useState(item?.isPublished ?? true);
  const valid = question.trim().length >= 5 && answer.trim().length >= 10 && Number.isInteger(Number(sortOrder));

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "ویرایش سوال متداول" : "سوال متداول جدید"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button disabled={!valid} loading={loading} onClick={() => onSave({ id: item?.id, question: question.trim(), answer: answer.trim(), category: category.trim() || "عمومی", sortOrder: Number(sortOrder), isPublished })}>ذخیره</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="سوال" required><Input value={question} onChange={(e) => setQuestion(e.target.value)} /></Field>
        <Field label="پاسخ" required><Textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="دسته‌بندی"><Input value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
          <Field label="ترتیب نمایش"><Input type="number" dir="ltr" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} /></Field>
        </div>
        <Toggle checked={isPublished} onChange={setIsPublished} label="در سایت منتشر شود" />
      </div>
    </Modal>
  );
}

function PagesPanel({ items }: { items: ContentData["pages"] }) {
  const utils = trpc.useUtils();
  const saveMut = trpc.admin.saveCmsPage.useMutation();
  const [target, setTarget] = useState<ContentData["pages"][number] | null | "new">(null);
  const editablePages = items.filter((p) => p.pageKey !== "platform_settings");

  return (
    <AdminSectionCard
      title="مدیریت سئو و تیتر صفحات عمومی (ماژول محتوای سایت)"
      description="عنوان و توضیحات متا و تیتر قهرمان صفحات بازاریابی. کلیدهای معتبر: home، features، solutions، pricing، about، contact، faq، blog."
      actions={<Button onClick={() => setTarget("new")}><Plus className="ml-1 h-4 w-4" />تنظیم صفحه</Button>}
    >
      <DataTable
        rows={editablePages}
        columns={[
          { key: "key", header: "صفحه", render: (p) => <div><p className="font-bold">{PAGE_KEY_LABELS[p.pageKey] || p.pageKey}</p><p dir="ltr" className="font-latin text-[11px] text-[var(--text-faint)]">{p.pageKey}</p></div> },
          { key: "seo", header: "عنوان سئو", render: (p) => p.seoTitle || "—" },
          { key: "hero", header: "تیتر قهرمان", render: (p) => p.heroTitle || "—" },
          { key: "updated", header: "آخرین تغییر", render: (p) => formatJalaliDateTime(p.updatedAt) },
          { key: "actions", header: "عملیات", render: (p) => <Button size="sm" variant="outline" onClick={() => setTarget(p)}>ویرایش</Button> },
        ]}
      />
      {target ? (
        <CmsPageModal
          key={target === "new" ? "new" : target.id}
          row={target === "new" ? null : target}
          loading={saveMut.isPending}
          onClose={() => setTarget(null)}
          onSave={(p) => saveMut.mutate(p, {
            onSuccess: () => { toast.success("تنظیمات صفحه ذخیره شد."); setTarget(null); utils.admin.content.invalidate(); utils.cms.pageSeo.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function CmsPageModal({
  row,
  loading,
  onClose,
  onSave,
}: {
  row: ContentData["pages"][number] | null;
  loading: boolean;
  onClose: () => void;
  onSave: (p: RouterInputs["admin"]["saveCmsPage"]) => void;
}) {
  const [pageKey, setPageKey] = useState(row?.pageKey || "home");
  const [seoTitle, setSeoTitle] = useState(row?.seoTitle || "");
  const [seoDescription, setSeoDescription] = useState(row?.seoDescription || "");
  const [heroTitle, setHeroTitle] = useState(row?.heroTitle || "");
  const [heroSubtitle, setHeroSubtitle] = useState(row?.heroSubtitle || "");

  return (
    <Modal
      open
      onClose={onClose}
      title="تنظیم سئوی صفحه"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button loading={loading} onClick={() => onSave({ pageKey, seoTitle: seoTitle || undefined, seoDescription: seoDescription || undefined, heroTitle: heroTitle || undefined, heroSubtitle: heroSubtitle || undefined })}>ذخیره</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="کلید صفحه" required>
          <Select value={pageKey} onChange={(e) => setPageKey(e.target.value)} disabled={Boolean(row)}>
            {Object.entries(PAGE_KEY_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        <Field label="عنوان سئو"><Input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} /></Field>
        <Field label="توضیحات متا سئو"><Textarea rows={2} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} /></Field>
        <Field label="تیتر قهرمان صفحه"><Input value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} /></Field>
        <Field label="زیرتیتر قهرمان"><Textarea rows={2} value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function ContactsPanel({ items }: { items: ContentData["contacts"] }) {
  const utils = trpc.useUtils();
  const mut = trpc.admin.updateContactMessage.useMutation();
  const [target, setTarget] = useState<ContentData["contacts"][number] | null>(null);

  return (
    <AdminSectionCard title="پیام‌های فرم تماس با ما">
      <DataTable
        rows={items}
        columns={[
          { key: "name", header: "فرستنده", render: (m) => <div><p className="font-bold">{m.name}</p><p dir="ltr" className="font-latin text-xs text-[var(--text-faint)]">{m.phone}</p></div> },
          { key: "business", header: "کسب‌وکار / صنف", render: (m) => `${m.businessName || "—"} • ${m.industry || "—"}` },
          { key: "message", header: "پیام", render: (m) => <p className="line-clamp-2 max-w-xs text-xs leading-5">{m.message}</p> },
          { key: "status", header: "وضعیت", render: (m) => statusBadge(m.status) },
          { key: "date", header: "تاریخ", render: (m) => formatJalaliDate(m.createdAt) },
          { key: "actions", header: "عملیات", render: (m) => <Button size="sm" variant="outline" onClick={() => setTarget(m)}>بررسی</Button> },
        ]}
      />
      {target ? (
        <ContactEditModal
          key={target.id}
          item={target}
          loading={mut.isPending}
          onClose={() => setTarget(null)}
          onSave={(p) => mut.mutate(p, {
            onSuccess: () => { toast.success("پیام به‌روزرسانی شد."); setTarget(null); utils.admin.content.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function ContactEditModal({
  item,
  loading,
  onClose,
  onSave,
}: {
  item: ContentData["contacts"][number];
  loading: boolean;
  onClose: () => void;
  onSave: (p: { id: number; status: "new" | "read" | "replied" | "archived"; adminNote?: string }) => void;
}) {
  const [status, setStatus] = useState<"new" | "read" | "replied" | "archived">(
    (["new", "read", "replied", "archived"] as const).find((x) => x === item.status) ?? "read",
  );
  const [adminNote, setAdminNote] = useState(item.adminNote || "");
  return (
    <Modal
      open
      onClose={onClose}
      title="بررسی پیام تماس"
      subtitle={`${item.name} — ${item.phone}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>بستن</Button>
          <Button loading={loading} onClick={() => onSave({ id: item.id, status, adminNote: adminNote.trim() || undefined })}>ذخیره</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-[var(--bg-muted)] p-4 text-sm leading-7">{item.message}</div>
        {item.email ? <p dir="ltr" className="font-latin text-xs text-[var(--text-secondary)]">{item.email}</p> : null}
        <Field label="وضعیت پیام">
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="new">جدید</option>
            <option value="read">خوانده‌شده</option>
            <option value="replied">پاسخ‌داده‌شده</option>
            <option value="archived">بایگانی</option>
          </Select>
        </Field>
        <Field label="یادداشت داخلی تیم فروش / پشتیبانی"><Textarea rows={3} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function TicketsPanel({ items }: { items: ContentData["tickets"] }) {
  const utils = trpc.useUtils();
  const mut = trpc.admin.replyTicket.useMutation();
  const [target, setTarget] = useState<ContentData["tickets"][number] | null>(null);

  return (
    <AdminSectionCard title="تیکت‌های پشتیبانی" description="پاسخ ثبت‌شده در پایگاه‌داده ذخیره می‌شود و در سوابق پشتیبانی قابل مشاهده است.">
      <DataTable
        rows={items}
        columns={[
          { key: "subject", header: "موضوع", render: (t) => <div><p className="font-bold">{t.subject}</p><p className="text-xs text-[var(--text-faint)]">{t.name} • <span dir="ltr" className="font-latin">{t.email}</span></p></div> },
          { key: "priority", header: "اولویت", render: (t) => <Badge tone={t.priority === "high" ? "red" : t.priority === "low" ? "neutral" : "blue"}>{t.priority === "high" ? "زیاد" : t.priority === "low" ? "کم" : "عادی"}</Badge> },
          { key: "status", header: "وضعیت", render: (t) => statusBadge(t.status) },
          { key: "date", header: "تاریخ", render: (t) => formatJalaliDate(t.createdAt) },
          { key: "actions", header: "عملیات", render: (t) => <Button size="sm" variant="outline" onClick={() => setTarget(t)}>پاسخ / بررسی</Button> },
        ]}
      />
      {target ? (
        <TicketReplyModal
          key={target.id}
          item={target}
          loading={mut.isPending}
          onClose={() => setTarget(null)}
          onSave={(p) => mut.mutate(p, {
            onSuccess: () => { toast.success("پاسخ تیکت ثبت شد."); setTarget(null); utils.admin.content.invalidate(); },
            onError: (e) => toast.error(friendlyError(e)),
          })}
        />
      ) : null}
    </AdminSectionCard>
  );
}

function TicketReplyModal({
  item,
  loading,
  onClose,
  onSave,
}: {
  item: ContentData["tickets"][number];
  loading: boolean;
  onClose: () => void;
  onSave: (p: { id: number; adminReply: string; status: "open" | "answered" | "closed" }) => void;
}) {
  const [adminReply, setAdminReply] = useState(item.adminReply || "");
  const [status, setStatus] = useState<"open" | "answered" | "closed">(
    item.status === "answered" || item.status === "closed" ? item.status : "answered",
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="پاسخ به تیکت"
      subtitle={item.subject}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button disabled={adminReply.trim().length < 2} loading={loading} onClick={() => onSave({ id: item.id, adminReply: adminReply.trim(), status })}>ثبت پاسخ</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <SubHeading>متن تیکت</SubHeading>
          <p className="mt-2 rounded-2xl bg-[var(--bg-muted)] p-4 text-sm leading-7">{item.body}</p>
        </div>
        <Field label="پاسخ مدیر پشتیبانی" required><Textarea rows={5} value={adminReply} onChange={(e) => setAdminReply(e.target.value)} /></Field>
        <Field label="وضعیت تیکت">
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="answered">پاسخ‌داده‌شده</option>
            <option value="open">باز</option>
            <option value="closed">بسته‌شده</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
