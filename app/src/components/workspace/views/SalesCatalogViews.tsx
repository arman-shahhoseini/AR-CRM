import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Minus, Trash2, Printer, ShoppingCart, Search, Lock, PackagePlus } from "lucide-react";
import type { ModuleDef } from "@contracts/domain";
import { trpc } from "@/providers/trpc";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useCurrency } from "@/lib/i18n";
import { formatJalaliDateTime, formatMoneyToman, formatNumberFa, toFaDigits } from "@/lib/format";
import { friendlyError } from "@/lib/errors";
import { emitMutationResult } from "@/lib/celebrations";
import {
  Badge,
  Button,
  ConfirmModal,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoading,
  Select,
  Toggle,
  type DataColumn,
} from "@/components/common";
import { MoneyInput } from "@/components/pickers";
import { StatusBadge, queryErrorView } from "@/components/ModulePrimitives";
import type { OrderRow, CatalogRow, TableStateRow } from "@/lib/router-types";

interface CartLine {
  catalogItemId: number;
  name: string;
  unitPrice: number;
  qty: number;
}

const PAY_LABELS: Record<string, string> = { cash: "نقدی", card: "کارتخوان", bank: "انتقال بانکی", online: "آنلاین", wallet: "کیف پول" };
const ORDER_STATUS_FA: Record<string, string> = {
  pending: "ثبت‌شده / در انتظار",
  preparing: "در حال آماده‌سازی",
  served: "آماده / سروشده",
  completed: "تکمیل و تسویه‌شده",
  cancelled: "لغوشده",
  refunded: "مرجوع‌شده",
};
const KIND_LABELS: Record<string, string> = {
  dinein: "سرو در سالن",
  takeaway: "بیرون‌بر",
  delivery: "ارسال با پیک",
  pos: "فروش حضوری",
  retail: "خرده‌فروشی",
  invoice: "پیش‌فاکتور / فاکتور",
  tuition: "شهریه",
};

export function OrdersView({ moduleDef }: { moduleDef: ModuleDef }) {
  const { tInput, can, template, org } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const cfg = moduleDef.viewConfig ?? {};
  const isInvoiceMode = cfg.kind === "invoice";
  const isReturnsModule = cfg.statusFilter === "refunded";

  const [statusFilter, setStatusFilter] = useState(isReturnsModule ? "completed" : "all");
  const [q, setQ] = useState("");
  const [posOpen, setPosOpen] = useState(can("orders.manage") && !isReturnsModule && !isInvoiceMode);
  const [posSearch, setPosSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [orderKind, setOrderKind] = useState(isInvoiceMode ? "invoice" : template.key === "retail" ? "retail" : template.key === "beauty" ? "pos" : template.catalogKind === "course" ? "tuition" : "dinein");
  const [tableLabel, setTableLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [completeNow, setCompleteNow] = useState(!template.hasTables);
  const [printOrder, setPrintOrder] = useState<OrderRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ order: OrderRow; status: "cancelled" | "refunded" } | null>(null);
  const [posErr, setPosErr] = useState<string | null>(null);

  const ordersQuery = trpc.industry.listOrders.useQuery(
    tInput({
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      ...(q ? { q } : {}),
      limit: 200,
    }),
    { retry: false },
  );
  const catalogQuery = trpc.industry.listCatalog.useQuery(tInput({ availableOnly: true }), { enabled: posOpen || isInvoiceMode });
  const customersQuery = trpc.crm.listCustomers.useQuery(tInput({ limit: 200 }), { enabled: can("crm.view") });

  const invalidateOrders = () => {
    void utils.industry.listOrders.invalidate();
    void utils.industry.tablesState.invalidate();
    void utils.industry.listCatalog.invalidate();
    void utils.industry.listInventory.invalidate();
    void utils.finance.list.invalidate();
    void utils.analytics.dashboard.invalidate();
    void utils.gamification.overview.invalidate();
    void utils.crm.listCustomers.invalidate();
  };

  const createMut = trpc.industry.createOrder.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success(`سفارش ${res.orderNumber} ثبت شد (مبلغ ${formatNumberFa(res.total)} تومان).`);
      setCart([]);
      setDiscount(0);
      setNotes("");
      setTableLabel("");
      setPosErr(null);
      invalidateOrders();
    },
    onError: (e) => setPosErr(friendlyError(e)),
  });
  const statusMut = trpc.industry.updateOrderStatus.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("وضعیت سفارش به‌روزرسانی شد.");
      setConfirmAction(null);
      invalidateOrders();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const categories = useMemo(() => {
    const s = new Set((catalogQuery.data ?? []).map((c) => c.category));
    return Array.from(s);
  }, [catalogQuery.data]);

  const filteredCatalog = (catalogQuery.data ?? []).filter(
    (c) => (!posSearch || c.name.includes(posSearch) || (c.sku || "").includes(posSearch)) && (catFilter === "all" || c.category === catFilter),
  );

  const subtotal = cart.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const total = Math.max(0, subtotal - discount);

  const addToCart = (item: CatalogRow) => {
    setCart((prev) => {
      const ex = prev.find((l) => l.catalogItemId === item.id);
      if (ex) return prev.map((l) => (l.catalogItemId === item.id ? { ...l, qty: Math.min(500, l.qty + 1) } : l));
      return [...prev, { catalogItemId: item.id, name: item.name, unitPrice: item.price, qty: 1 }];
    });
  };

  const submitOrder = (immediate: boolean) => {
    setPosErr(null);
    if (!cart.length) { setPosErr("سبد سفارش خالی است؛ حداقل یک مورد اضافه کنید."); return; }
    if (discount >= subtotal) { setPosErr("مبلغ تخفیف باید کمتر از جمع کل باشد."); return; }
    createMut.mutate(
      tInput({
        customerId: customerId ? Number(customerId) : null,
        items: cart.map((l) => ({ catalogItemId: l.catalogItemId, qty: l.qty })),
        discount,
        tableLabel: tableLabel || undefined,
        kind: orderKind,
        paymentMethod,
        notes: notes || undefined,
        completeImmediately: immediate,
      }),
    );
  };

  const rows = (ordersQuery.data ?? []).filter((o) => (isReturnsModule && statusFilter === "completed" ? o.status === "completed" : true));

  const columns: DataColumn<OrderRow>[] = [
    {
      key: "num",
      header: isInvoiceMode ? "شماره پیش‌فاکتور" : "سفارش",
      render: (o) => (
        <div>
          <p className="font-bold" dir="ltr">{o.orderNumber}</p>
          <p className="text-xs font-normal text-[var(--text-secondary)]">{formatJalaliDateTime(o.createdAt)}</p>
        </div>
      ),
    },
    { key: "customer", header: "مشتری", render: (o) => <span>{o.customerName || "مشتری حضوری"}</span> },
    {
      key: "items",
      header: "اقلام",
      hideOnMobileCard: true,
      render: (o) => (
        <div className="max-w-xs text-xs text-[var(--text-secondary)]">
          {(o.items ?? []).slice(0, 3).map((it, i) => (
            <span key={i} className="ml-2 inline-block">{it.name} ×{toFaDigits(it.qty)}</span>
          ))}
          {(o.items ?? []).length > 3 ? <span>و {toFaDigits((o.items ?? []).length - 3)} مورد دیگر</span> : null}
        </div>
      ),
    },
    { key: "total", header: "مبلغ کل", render: (o) => <span className="font-bold text-[var(--accent-primary)]">{money(o.total)}</span> },
    {
      key: "status",
      header: "وضعیت و پرداخت",
      render: (o) => (
        <div className="space-y-1">
          <StatusBadge status={o.status} label={ORDER_STATUS_FA[o.status] || o.status} />
          <div>
            <Badge tone={o.paymentStatus === "paid" ? "green" : o.paymentStatus === "refunded" ? "neutral" : "amber"}>
              {o.paymentStatus === "paid" ? "پرداخت‌شده" : o.paymentStatus === "refunded" ? "مسترد" : o.paymentStatus === "cancelled" ? "لغو پرداخت" : "پرداخت‌نشده"}
            </Badge>
          </div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "عملیات",
      render: (o) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          {can("orders.manage") && o.status === "pending" ? (
            <Button size="sm" variant="outline" onClick={() => statusMut.mutate(tInput({ orderId: o.id, status: "preparing" }))}>آماده‌سازی</Button>
          ) : null}
          {can("orders.manage") && o.status === "preparing" ? (
            <Button size="sm" variant="outline" onClick={() => statusMut.mutate(tInput({ orderId: o.id, status: "served" }))}>آماده/سرو</Button>
          ) : null}
          {can("orders.manage") && ["pending", "preparing", "served"].includes(o.status) ? (
            <>
              <Button size="sm" onClick={() => statusMut.mutate(tInput({ orderId: o.id, status: "completed" }))}>تسویه و تکمیل</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmAction({ order: o, status: "cancelled" })}>لغو</Button>
            </>
          ) : null}
          {can("orders.manage") && o.status === "completed" ? (
            <Button size="sm" variant="outline" onClick={() => setConfirmAction({ order: o, status: "refunded" })}>مرجوعی</Button>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => setPrintOrder(o)}>
            <Printer className="ml-1 h-3.5 w-3.5" /> فاکتور
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={moduleDef.labelFa}
        description={
          isReturnsModule
            ? "سفارش‌های تکمیل‌شده را برای مرجوعی انتخاب کنید؛ مرجوعی وضعیت پرداخت را به «مسترد» تغییر می‌دهد و کالاهای فیزیکی را به انبار برمی‌گرداند."
            : isInvoiceMode
              ? "صدور پیش‌فاکتور و پروپوزال فروش با امکان چاپ و پیگیری مرحله تبدیل به فروش نهایی."
              : `سامانه ثبت سفارش و صندوق «${template.nameFa}» — تکمیل سفارش به‌صورت خودکار درآمد، موجودی، تراکنش مالی و XP را ثبت می‌کند.`
        }
        actions={
          can("orders.manage") && !isReturnsModule ? (
            <Button onClick={() => setPosOpen((o) => !o)}>
              <ShoppingCart className="ml-1.5 h-4 w-4" /> {posOpen ? "بستن سبد فروش" : isInvoiceMode ? "صدور پیش‌فاکتور" : "ثبت سفارش جدید"}
            </Button>
          ) : undefined
        }
      />

      {(posOpen || isInvoiceMode) && can("orders.manage") ? (
        <div className="grid gap-4 xl:grid-cols-5">
          {/* Catalog picker */}
          <div className="brand-card space-y-3 p-4 xl:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">انتخاب {template.catalogNoun}</h3>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
                <Input value={posSearch} onChange={(e) => setPosSearch(e.target.value)} placeholder="نام یا بارکد / SKU..." className="pr-9" />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setCatFilter("all")} className={`min-h-10 rounded-lg px-3 text-xs font-medium ${catFilter === "all" ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-muted)]"}`}>همه</button>
              {categories.map((c) => (
                <button key={c} type="button" onClick={() => setCatFilter(c)} className={`min-h-10 rounded-lg px-3 text-xs font-medium ${catFilter === c ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-muted)]"}`}>
                  {c}
                </button>
              ))}
            </div>
            <div className="grid max-h-[460px] grid-cols-2 gap-2.5 overflow-y-auto pl-1 sm:grid-cols-3">
              {filteredCatalog.map((item) => {
                const inCart = cart.find((l) => l.catalogItemId === item.id)?.qty ?? 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addToCart(item)}
                    className="relative flex min-h-28 flex-col justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-right transition hover:-translate-y-0.5 hover:border-[var(--accent-primary)]"
                  >
                    {inCart > 0 ? (
                      <span className="absolute left-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-xs font-bold text-white">
                        {toFaDigits(inCart)}
                      </span>
                    ) : null}
                    <span className="text-xs font-bold leading-relaxed">{item.name}</span>
                    <div>
                      <span className="text-xs font-black text-[var(--accent-primary)]">{money(item.price)}</span>
                      {item.kind === "product" ? <p className="text-[10px] text-[var(--text-faint)]">موجودی: {toFaDigits(item.stockQty ?? 0)}</p> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cart */}
          <div className="brand-card space-y-3 p-4 xl:col-span-2">
            <h3 className="text-sm font-bold">سبد {isInvoiceMode ? "پیش‌فاکتور" : "سفارش"}</h3>
            {posErr ? <ErrorBanner message={posErr} /> : null}
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {cart.map((l) => (
                <div key={l.catalogItemId} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-muted)] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{l.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{money(l.unitPrice * l.qty)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setCart(cart.map((x) => (x.catalogItemId === l.catalogItemId ? { ...x, qty: Math.min(500, x.qty + 1) } : x)))} className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--bg-surface)]" aria-label="افزایش تعداد"><Plus className="h-4 w-4" /></button>
                    <span className="w-7 text-center text-sm font-bold">{toFaDigits(l.qty)}</span>
                    <button type="button" onClick={() => setCart(cart.flatMap((x) => (x.catalogItemId === l.catalogItemId ? (x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : []) : [x])))} className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--bg-surface)]" aria-label="کاهش تعداد"><Minus className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setCart(cart.filter((x) => x.catalogItemId !== l.catalogItemId))} className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--danger)]" aria-label="حذف از سبد"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
              {!cart.length ? <p className="py-6 text-center text-xs text-[var(--text-secondary)]">روی کارت‌های سمت راست بزنید تا به سبد اضافه شوند.</p> : null}
            </div>

            <Field label="مشتری">
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">مشتری حضوری / بدون ثبت نام</option>
                {(customersQuery.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({toFaDigits(c.phone)})</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="روش پرداخت">
                <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  {Object.entries(PAY_LABELS).filter(([k]) => k !== "wallet").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              {template.key === "cafe" ? (
                <Field label="نوع سفارش">
                  <Select value={orderKind} onChange={(e) => setOrderKind(e.target.value)}>
                    <option value="dinein">سرو در سالن</option>
                    <option value="takeaway">بیرون‌بر</option>
                    <option value="delivery">پیک</option>
                  </Select>
                </Field>
              ) : null}
            </div>
            {template.hasTables ? (
              <Field label="شماره میز (اختیاری)">
                <Input value={tableLabel} onChange={(e) => setTableLabel(e.target.value)} placeholder="مثلاً میز ۳" />
              </Field>
            ) : null}
            <Field label="تخفیف (تومان)"><MoneyInput value={discount} onChange={setDiscount} /></Field>
            <Field label="یادداشت سفارش"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="نکات آماده‌سازی یا توضیح فاکتور" /></Field>

            <div className="rounded-xl bg-[var(--bg-muted)] p-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>جمع اقلام:</span><span>{money(subtotal)}</span></div>
              <div className="flex justify-between"><span>تخفیف:</span><span>{money(discount)}</span></div>
              <div className="flex justify-between border-t border-[var(--border-color)] pt-1.5 text-base font-black"><span>مبلغ قابل پرداخت:</span><span className="text-[var(--accent-primary)]">{money(total)}</span></div>
            </div>

            <Toggle checked={completeNow} onChange={setCompleteNow} label="تسویه و تکمیل فوری پس از ثبت" description="در صورت غیرفعال بودن، سفارش با وضعیت «در انتظار» ثبت می‌شود و بعداً تکمیل می‌گردد." />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" loading={createMut.isPending} onClick={() => submitOrder(false)}>ثبت بدون تسویه فوری</Button>
              <Button loading={createMut.isPending} onClick={() => submitOrder(true)}>ثبت و تسویه فوری</Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="brand-card flex flex-wrap items-center gap-3 p-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی شماره سفارش یا نام مشتری..." className="max-w-xs" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
          <option value="all">همه وضعیت‌ها</option>
          <option value="pending">در انتظار</option>
          <option value="preparing">در حال آماده‌سازی</option>
          <option value="served">آماده / سروشده</option>
          <option value="completed">تکمیل و تسویه‌شده</option>
          <option value="cancelled">لغوشده</option>
          <option value="refunded">مرجوع‌شده</option>
        </Select>
      </div>

      {ordersQuery.isLoading ? <PageLoading /> : ordersQuery.isError ? queryErrorView(ordersQuery.error, () => void ordersQuery.refetch()) : (
        <DataTable
          columns={columns}
          rows={rows}
          empty={<EmptyState title="سفارشی در این فیلتر یافت نشد" description="فیلتر وضعیت را تغییر دهید یا سفارش جدیدی ثبت کنید." />}
        />
      )}

      <ConfirmModal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          statusMut.mutate(tInput({ orderId: confirmAction.order.id, status: confirmAction.status }));
        }}
        title={confirmAction?.status === "refunded" ? "مرجوعی و استرداد سفارش" : "لغو سفارش"}
        description={
          confirmAction?.status === "refunded"
            ? `سفارش ${confirmAction?.order.orderNumber} به «مرجوع‌شده» تغییر می‌کند و موجودی کالاهای فیزیکی به انبار برمی‌گردد. ادامه می‌دهید؟`
            : `سفارش ${confirmAction?.order.orderNumber} لغو شود؟`
        }
        confirmLabel={confirmAction?.status === "refunded" ? "تأیید مرجوعی" : "تأیید لغو"}
        danger
        loading={statusMut.isPending}
      />

      {/* Printable invoice */}
      <Modal
        open={printOrder !== null}
        onClose={() => setPrintOrder(null)}
        title="فاکتور و نمایش چاپ"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setPrintOrder(null)}>بستن</Button>
            <Button onClick={() => window.print()}><Printer className="ml-1.5 h-4 w-4" /> چاپ فاکتور</Button>
          </>
        }
      >
        {printOrder ? (
          <div className="print-area space-y-4 rounded-2xl border border-[var(--border-color)] bg-white p-6 text-black">
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
              <div>
                <h3 className="text-xl font-black">{org.name}</h3>
                <p className="text-xs text-neutral-600">{org.address || ""} {org.city ? `— ${org.city}` : ""}</p>
              </div>
              <div className="text-left text-xs">
                <p className="font-bold">{isInvoiceMode ? "پیش‌فاکتور فروش" : "فاکتور فروش"}</p>
                <p dir="ltr" className="mt-1 font-mono">{printOrder.orderNumber}</p>
                <p className="mt-1">{formatJalaliDateTime(printOrder.createdAt)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <p>مشتری: <strong>{printOrder.customerName || "مشتری حضوری"}</strong></p>
              <p>وضعیت پرداخت: <strong>{printOrder.paymentStatus === "paid" ? "پرداخت‌شده" : printOrder.paymentStatus === "refunded" ? "مسترد شده" : "پرداخت‌نشده"}</strong></p>
              {printOrder.tableLabel ? <p>میز: {printOrder.tableLabel}</p> : null}
              <p>نوع: {KIND_LABELS[printOrder.kind] || printOrder.kind}</p>
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-100">
                  <th className="border border-neutral-300 p-2 text-right">شرح کالا / خدمت</th>
                  <th className="border border-neutral-300 p-2">تعداد</th>
                  <th className="border border-neutral-300 p-2">فی (تومان)</th>
                  <th className="border border-neutral-300 p-2">مبلغ (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {(printOrder.items ?? []).map((it, i) => (
                  <tr key={i}>
                    <td className="border border-neutral-300 p-2">{it.name}{it.addonText ? ` (${it.addonText})` : ""}</td>
                    <td className="border border-neutral-300 p-2 text-center">{toFaDigits(it.qty)}</td>
                    <td className="border border-neutral-300 p-2 text-center">{formatNumberFa(it.unitPrice)}</td>
                    <td className="border border-neutral-300 p-2 text-center">{formatNumberFa(it.qty * it.unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mr-auto max-w-xs space-y-1 text-xs">
              <div className="flex justify-between"><span>جمع اقلام:</span><strong>{formatMoneyToman(printOrder.subtotal)}</strong></div>
              <div className="flex justify-between"><span>تخفیف:</span><strong>{formatMoneyToman(printOrder.discount)}</strong></div>
              <div className="flex justify-between border-t border-neutral-300 pt-2 text-base"><span>مبلغ نهایی:</span><strong>{formatMoneyToman(printOrder.total)}</strong></div>
              <p className="text-neutral-600">معادل ریال: {formatMoneyToman(printOrder.total, "IRR")}</p>
            </div>
            {printOrder.notes ? <p className="text-xs text-neutral-600">توضیحات: {printOrder.notes}</p> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export function CatalogView() {
  const { tInput, can, template, moduleDefCfg } = useWorkspaceCatalogProps();
  void moduleDefCfg;
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [formModal, setFormModal] = useState<{ item?: CatalogRow } | null>(null);
  const [adjustModal, setAdjustModal] = useState<CatalogRow | null>(null);

  const query = trpc.industry.listCatalog.useQuery(tInput({ ...(q ? { q } : {}) }), { retry: false });

  const toggleMut = trpc.industry.updateCatalogItem.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      void utils.industry.listCatalog.invalidate();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const allItems = useMemo(() => query.data ?? [], [query.data]);
  const categories = useMemo(() => Array.from(new Set(allItems.map((i) => i.category))), [allItems]);
  const items = catFilter === "all" ? allItems : allItems.filter((i) => i.category === catFilter);

  const isCourse = template.catalogKind === "course";
  const isService = template.catalogKind === "service" || template.catalogKind === "menu_item";

  return (
    <div className="space-y-5">
      <PageHeader
        title={template.catalogNoun}
        description={
          isCourse
            ? "مدیریت دوره‌های آموزشی، شهریه هر دوره و ظرفیت/وضعیت ارائه دوره‌ها."
            : isService
              ? `مدیریت ${template.catalogNoun}، قیمت‌گذاری به تومان و زمان‌بندی خدمات.`
              : "مدیریت کالاها، کد کالا (SKU)، بارکد، قیمت فروش، قیمت تمام‌شده و موجودی."
        }
        actions={can("catalog.manage") ? <Button onClick={() => setFormModal({})}><Plus className="ml-1 h-4 w-4" /> افزودن {isCourse ? "دوره" : isService ? "خدمت / آیتم" : "کالا"}</Button> : undefined}
      />

      <div className="brand-card flex flex-wrap items-center gap-3 p-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی نام یا SKU..." className="max-w-xs" />
        <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-48">
          <option value="all">همه دسته‌ها</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </div>

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => {
            const lowStock = item.kind === "product" && (item.stockQty ?? 0) <= (item.reorderPoint ?? 0);
            return (
              <div key={item.id} className="brand-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone="neutral">{item.category}</Badge>
                    {item.isAvailable ? <Badge tone="green">فعال</Badge> : <Badge tone="red">غیرفعال</Badge>}
                  </div>
                  <h3 className="mt-2 text-sm font-bold">{item.name}</h3>
                  {item.sku ? <p className="mt-0.5 text-[11px] text-[var(--text-faint)]" dir="ltr">SKU: {item.sku}</p> : null}
                  <div className="mt-3 space-y-1 text-xs">
                    <p>قیمت: <strong className="text-[var(--accent-primary)]">{money(item.price)}</strong></p>
                    <p className="flex items-center gap-1 text-[var(--text-secondary)]">
                      قیمت تمام‌شده: {item.costMasked ? <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" /> محدودشده</span> : money(item.cost ?? 0)}
                    </p>
                    {(item.durationMinutes ?? 0) > 0 ? <p className="text-[var(--text-secondary)]">مدت زمان: {toFaDigits(item.durationMinutes ?? 0)} دقیقه</p> : null}
                    {item.kind === "product" || template.hasInventory ? (
                      <p className={lowStock ? "font-bold text-[var(--danger)]" : ""}>
                        موجودی: {toFaDigits(item.stockQty ?? 0)} {item.unit || "عدد"} {lowStock ? "⚠ موجودی کم" : ""}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border-color)] pt-3">
                  {can("catalog.manage") ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setFormModal({ item })}>ویرایش</Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleMut.mutate(tInput({ id: item.id, isAvailable: !item.isAvailable }))}>
                        {item.isAvailable ? "توقف فروش" : "فعال‌سازی"}
                      </Button>
                    </>
                  ) : null}
                  {can("inventory.manage") && (item.kind === "product" || template.hasInventory) ? (
                    <Button size="sm" variant="secondary" onClick={() => setAdjustModal(item)}><PackagePlus className="ml-1 h-3.5 w-3.5" /> موجودی</Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!query.isLoading && !query.isError && items.length === 0 ? (
        <EmptyState title="موردی ثبت نشده است" description="اولین آیتم خود را اضافه کنید." actionLabel={can("catalog.manage") ? "افزودن" : undefined} onAction={() => setFormModal({})} />
      ) : null}

      <CatalogFormModal modal={formModal} onClose={() => setFormModal(null)} />
      <AdjustStockModal item={adjustModal} onClose={() => setAdjustModal(null)} />
    </div>
  );
}

function useWorkspaceCatalogProps() {
  const ws = useWorkspace();
  return { ...ws, moduleDefCfg: null };
}

function CatalogFormModal({ modal, onClose }: { modal: { item?: CatalogRow } | null; onClose: () => void }) {
  const { tInput, template } = useWorkspace();
  const utils = trpc.useUtils();
  const item = modal?.item;
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("عمومی");
  const [kind, setKind] = useState<string>(template.catalogKind);
  const [price, setPrice] = useState(0);
  const [cost, setCost] = useState(0);
  const [duration, setDuration] = useState(0);
  const [stock, setStock] = useState(0);
  const [reorder, setReorder] = useState(5);
  const [unit, setUnit] = useState("عدد");
  const [err, setErr] = useState<string | null>(null);

  useMemo(() => {
    void modal;
    return null;
  }, [modal]);

  // Sync when modal opens/item changes
  useStateSync(modal, () => {
    setName(item?.name ?? "");
    setSku(item?.sku ?? "");
    setCategory(item?.category ?? (template.key === "education" ? "دوره عمومی" : "عمومی"));
    setKind(item?.kind ?? template.catalogKind);
    setPrice(item?.price ?? 0);
    setCost(item && !item.costMasked ? item.cost ?? 0 : 0);
    setDuration(item?.durationMinutes ?? (template.catalogKind === "service" ? 45 : 0));
    setStock(item?.stockQty ?? 0);
    setReorder(item?.reorderPoint ?? 5);
    setUnit(item?.unit ?? "عدد");
    setErr(null);
  });

  const createMut = trpc.industry.createCatalogItem.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("آیتم جدید در فهرست ثبت شد.");
      void utils.industry.listCatalog.invalidate();
      void utils.industry.listInventory.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const updateMut = trpc.industry.updateCatalogItem.useMutation({
    onSuccess: (res) => {
      emitMutationResult(res);
      toast.success("آیتم ویرایش شد.");
      void utils.industry.listCatalog.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={modal !== null}
      onClose={onClose}
      title={item ? `ویرایش «${item.name}»` : "افزودن آیتم جدید"}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button
            loading={createMut.isPending || updateMut.isPending}
            onClick={() => {
              if (item) {
                updateMut.mutate(
                  tInput({
                    id: item.id,
                    name,
                    sku: sku || undefined,
                    category,
                    price,
                    ...(item.costMasked ? {} : { cost }),
                    durationMinutes: duration,
                    reorderPoint: reorder,
                  }),
                );
              } else {
                createMut.mutate(
                  tInput({
                    name,
                    sku: sku || undefined,
                    category,
                    kind,
                    price,
                    cost,
                    durationMinutes: duration,
                    stockQty: stock,
                    reorderPoint: reorder,
                    unit: unit || undefined,
                  }),
                );
              }
            }}
          >
            ذخیره
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام آیتم" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="کد کالا / SKU"><Input dir="ltr" value={sku} onChange={(e) => setSku(e.target.value)} /></Field>
          <Field label="دسته‌بندی"><Input value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
          {!item ? (
            <Field label="نوع">
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="product">کالای فیزیکی</option>
                <option value="service">خدمت</option>
                <option value="menu_item">آیتم منو</option>
                <option value="course">دوره آموزشی</option>
              </Select>
            </Field>
          ) : null}
          <Field label="قیمت فروش (تومان)" required><MoneyInput value={price} onChange={setPrice} /></Field>
          <Field label="قیمت تمام‌شده / هزینه"><MoneyInput value={cost} onChange={setCost} disabled={!!item?.costMasked} /></Field>
          {kind === "service" || kind === "course" || kind === "menu_item" ? (
            <Field label="مدت زمان (دقیقه)"><Input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></Field>
          ) : null}
          {!item ? (
            <Field label="موجودی اولیه"><Input type="number" min={0} value={stock} onChange={(e) => setStock(Math.max(0, Number(e.target.value)))} /></Field>
          ) : null}
          <Field label="نقطه هشدار موجودی کم"><Input type="number" min={0} value={reorder} onChange={(e) => setReorder(Math.max(0, Number(e.target.value)))} /></Field>
          {!item ? <Field label="واحد شمارش"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="عدد، کیلو، بسته..." /></Field> : null}
        </div>
        {item && kind === "product" ? <p className="text-xs text-[var(--text-secondary)]">برای تغییر موجودی این کالا از دکمه «موجودی» یا ماژول انبار استفاده کنید تا تراکنش انبار ثبت شود.</p> : null}
      </div>
    </Modal>
  );
}

function useStateSync(dep: unknown, cb: () => void) {
  // Small helper to run sync effect on dependency change
  const [prev, setPrev] = useState(dep);
  if (prev !== dep) {
    setPrev(dep);
    cb();
  }
}

function AdjustStockModal({ item, onClose }: { item: CatalogRow | null; onClose: () => void }) {
  const { tInput } = useWorkspace();
  const utils = trpc.useUtils();
  const [delta, setDelta] = useState("1");
  const [reason, setReason] = useState("ورود موجودی جدید");
  const [err, setErr] = useState<string | null>(null);

  useStateSync(item, () => { setDelta("1"); setReason("ورود موجودی جدید"); setErr(null); });

  const mut = trpc.industry.adjustInventory.useMutation({
    onSuccess: (res) => {
      toast.success(`موجودی جدید: ${toFaDigits(res.balanceAfter)}`);
      void utils.industry.listInventory.invalidate();
      void utils.industry.listCatalog.invalidate();
      onClose();
    },
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <Modal
      open={item !== null}
      onClose={onClose}
      title={`تغییر موجودی «${item?.name || ""}»`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>انصراف</Button>
          <Button loading={mut.isPending} onClick={() => item && mut.mutate(tInput({ catalogItemId: item.id, delta: Number(delta), reason }))}>ثبت تغییر موجودی</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err ? <ErrorBanner message={err} /> : null}
        <p className="text-xs text-[var(--text-secondary)]">موجودی فعلی: <strong>{toFaDigits(item?.stockQty ?? 0)}</strong></p>
        <Field label="مقدار تغییر (+ ورود / - خروج)" required><Input dir="ltr" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} /></Field>
        <Field label="دلیل تغییر" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function TablesView() {
  const { tInput, can } = useWorkspace();
  const { money } = useCurrency();
  const utils = trpc.useUtils();
  const [orderTable, setOrderTable] = useState<TableStateRow | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [busyClose, setBusyClose] = useState(false);

  const query = trpc.industry.tablesState.useQuery(tInput(), { retry: false });
  const catalogQuery = trpc.industry.listCatalog.useQuery(tInput({ availableOnly: true }), { enabled: orderTable !== null });

  const createMut = trpc.industry.createOrder.useMutation();
  const closeMut = trpc.industry.closeTableOrder.useMutation();

  const closeTable = async (t: TableStateRow) => {
    if (!t.openOrders.length) return;
    setBusyClose(true);
    try {
      // closeTableOrder matches exact tableLabel string; cover both Persian and Latin digit labels for this table
      const labels = Array.from(new Set(t.openOrders.map((o) => o.tableLabel || t.label)));
      let closed = 0;
      const celebrations: unknown[] = [];
      for (const lb of labels) {
        const res = await closeMut.mutateAsync(tInput({ tableLabel: lb }));
        closed += res.closedCount ?? 0;
        if (Array.isArray(res.celebrations)) celebrations.push(...res.celebrations);
      }
      emitMutationResult({ celebrations });
      if (closed > 0) toast.success(`${toFaDigits(closed)} سفارش باز میز تسویه و بسته شد.`);
      else toast.info("سفارش بازی برای تسویه یافت نشد.");
      void utils.industry.tablesState.invalidate();
      void utils.industry.listOrders.invalidate();
      void utils.finance.list.invalidate();
      void utils.analytics.invalidate();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyClose(false);
    }
  };

  const submitTableOrder = async () => {
    if (!orderTable || !cart.length) return;
    try {
      const res = await createMut.mutateAsync(
        tInput({
          tableLabel: orderTable.label,
          items: cart.map((l) => ({ catalogItemId: l.catalogItemId, qty: l.qty })),
          kind: "dinein",
          paymentMethod: "card",
          completeImmediately: false,
        }),
      );
      emitMutationResult(res);
      toast.success(`سفارش برای ${orderTable.label} ثبت شد.`);
      setOrderTable(null);
      setCart([]);
      void utils.industry.tablesState.invalidate();
      void utils.industry.listOrders.invalidate();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="نقشه سالن و وضعیت میزها"
        description="نمای لحظه‌ای میزهای آزاد، رزروشده و اشغال بر اساس سفارش‌ها و رزروهای امروز."
        badge={<Badge tone="green">به‌روزرسانی زنده از سرور</Badge>}
      />

      {query.isLoading ? <PageLoading /> : query.isError ? queryErrorView(query.error, () => void query.refetch()) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {(query.data ?? []).map((t) => {
            const stateMeta =
              t.state === "occupied"
                ? { label: "اشغال", cls: "border-[var(--accent-primary)]/50 bg-[var(--accent-soft)]/30", badge: "red" as const }
                : t.state === "reserved"
                  ? { label: "رزرو امروز", cls: "border-amber-400/60 bg-amber-500/5", badge: "amber" as const }
                  : { label: "آزاد", cls: "border-emerald-500/30", badge: "green" as const };
            return (
              <div key={t.label} className={`rounded-2xl border-2 p-4 transition ${stateMeta.cls}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black">{t.label}</h3>
                  <Badge tone={stateMeta.badge}>{stateMeta.label}</Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">ظرفیت: {toFaDigits(t.capacity)} نفر</p>

                {t.openOrders.length > 0 ? (
                  <div className="mt-3 rounded-xl bg-[var(--bg-surface)]/80 p-3 text-xs">
                    <p>{toFaDigits(t.openOrders.length)} سفارش باز</p>
                    <p className="mt-1 text-sm font-black text-[var(--accent-primary)]">{money(t.openTotal)}</p>
                    <ul className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
                      {t.openOrders.slice(0, 3).flatMap((o) => (o.items ?? []).slice(0, 2).map((it, idx) => <li key={`${o.id}-${idx}`}>{it.name} ×{toFaDigits(it.qty)}</li>))}
                    </ul>
                  </div>
                ) : null}

                {t.reservations.length > 0 ? (
                  <div className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
                    {t.reservations.map((r) => (
                      <p key={r.id}>رزرو: {r.customerName} ساعت {String(r.time).slice(11, 16)} ({toFaDigits(r.partySize)} نفر)</p>
                    ))}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {can("orders.manage") ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { setOrderTable(t); setCart([]); }}>+ سفارش برای میز</Button>
                      {t.openOrders.length > 0 ? (
                        <Button size="sm" loading={busyClose} onClick={() => void closeTable(t)}>تسویه و بستن</Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={orderTable !== null}
        onClose={() => setOrderTable(null)}
        title={orderTable ? `ثبت سفارش برای ${orderTable.label}` : "سفارش میز"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOrderTable(null)}>انصراف</Button>
            <Button disabled={!cart.length} loading={createMut.isPending} onClick={() => void submitTableOrder()}>ثبت سفارش ({toFaDigits(cart.reduce((s, l) => s + l.qty, 0))} آیتم)</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {(catalogQuery.data ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  setCart((prev) => {
                    const ex = prev.find((x) => x.catalogItemId === c.id);
                    if (ex) return prev.map((x) => (x.catalogItemId === c.id ? { ...x, qty: x.qty + 1 } : x));
                    return [...prev, { catalogItemId: c.id, name: c.name, unitPrice: c.price, qty: 1 }];
                  })
                }
                className="rounded-xl border border-[var(--border-color)] p-2.5 text-right text-xs hover:border-[var(--accent-primary)]"
              >
                <p className="font-bold">{c.name}</p>
                <p className="mt-1 text-[var(--accent-primary)]">{money(c.price)}</p>
              </button>
            ))}
          </div>
          {cart.length ? (
            <ul className="space-y-1.5 rounded-xl bg-[var(--bg-muted)] p-3 text-xs">
              {cart.map((l) => (
                <li key={l.catalogItemId} className="flex items-center justify-between">
                  <span>{l.name} × {toFaDigits(l.qty)}</span>
                  <span>{money(l.qty * l.unitPrice)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
