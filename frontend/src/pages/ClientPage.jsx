import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, errMsg } from "@/lib/api";
import { money, fmtDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ReceiptText, Eye, CreditCard, Landmark, CheckCircle2, Zap } from "lucide-react";

/**
 * PUBLIC client page — ALL of one client's invoices in one place, no login.
 * Wired as a standalone route OUTSIDE <Protected>:
 *   <Route path="/c/:token" element={<ClientPage />} />
 * Token is issued by the backend (invoice emails / pay links point here).
 */
const IN = "bg-[#0F1218] border-[#222838]";

const STATUS_CLS = {
  issued: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  partial: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  paid: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  split: "bg-violet-500/10 text-violet-400 border-violet-500/20",
};

export default function ClientPage() {
  const { token = "" } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");
  const [justPaid, setJustPaid] = useState(false);
  const [detail, setDetail] = useState(null); // invoice detail from /view
  const [detailFor, setDetailFor] = useState("");
  const [payFor, setPayFor] = useState(null);
  const [method, setMethod] = useState("card");
  const [amount, setAmount] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [suggestion, setSuggestion] = useState("");
  const [suggestionSent, setSuggestionSent] = useState(false);
  const [suggestionBusy, setSuggestionBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpMsg, setHelpMsg] = useState("");
  const [helpNote, setHelpNote] = useState("");
  const [helpDeskUrl, setHelpDeskUrl] = useState("");
  const [helpBusy, setHelpBusy] = useState(false);

  const submitHelp = async () => {
    setHelpBusy(true);
    try {
      const firstOpen = (page?.open || [])[0];
      const r = await api.post(`/c/${token}/payment-help`, {
        invoice_id: payFor?.id || firstOpen?.id || undefined,
        message: helpMsg.trim(),
      });
      setHelpNote(r.note || "Support request recorded.");
      setHelpDeskUrl(r.desk_url || "");
    } catch (e) { toast.error(errMsg(e)); }
    setHelpBusy(false);
  };

  const submitSuggestion = async () => {
    if (!suggestion.trim()) { toast.error("Write a suggestion first"); return; }
    setSuggestionBusy(true);
    try {
      await api.post(`/c/${token}/fee-suggestion`, { text: suggestion.trim() });
      setSuggestionSent(true);
      setSuggestion("");
    } catch (e) { toast.error(errMsg(e)); }
    setSuggestionBusy(false);
  };

  const load = () => {
    setError("");
    api.get(`/c/${token}`)
      .then(setPage)
      .catch(() => { setPage(null); setError("This link didn't work. It may have been replaced — ask the business for a fresh link."); });
  };
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("paid") === "1") {
      setJustPaid(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const viewInvoice = async (inv) => {
    if (detailFor === inv.id) { setDetailFor(""); setDetail(null); return; }
    setDetailFor(inv.id);
    try {
      const r = await api.get(`/c/${token}/view/${inv.id}`);
      setDetail(r.invoice);
    } catch (e) { toast.error(errMsg(e)); setDetail(null); }
  };

  const openPay = (inv) => {
    setPayFor(inv);
    setMethod("card");
    setAmount((inv.balance_cents / 100).toFixed(2));
    setSuggestionSent(false);
  };

  // Card vs bank (ACH) options for an invoice, from the backend payload
  // (charge includes any pass-through). Fallback: balance either way.
  const payOptionsFor = (inv) => {
    if (inv.pay_options && inv.pay_options.length)
      return inv.pay_options.map((o) => ({ ...o, fee_cents: o.platform_fee_cents ?? o.fee_cents ?? 0 }));
    return [
      { method: "card", charge_cents: inv.balance_cents, fee_cents: 0, label: "Card" },
      { method: "ach", charge_cents: inv.balance_cents, fee_cents: 0, label: "Bank (ACH)" },
    ];
  };

  const doPay = async () => {
    if (!payFor) return;
    const amt = parseFloat(amount);
    if (!(amt > 0)) { toast.error("Enter an amount"); return; }
    setPayBusy(true);
    try {
      const r = await api.post(`/c/${token}/pay/${payFor.id}`, {
        method, origin_url: window.location.origin,
        amount_cents: Math.round(amt * 100),
      });
      window.location.href = r.checkout_url;
    } catch (e) { toast.error(errMsg(e)); setPayBusy(false); }
  };

  const renderInvoice = (inv, { paidSection = false } = {}) => (
    <div key={inv.id} className="border-b border-[#171c26] last:border-0 py-4" data-testid={`client-invoice-${inv.id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[180px]">
          <div className="text-gray-100 font-medium">
            Invoice {inv.ref}
            {inv.split_label && <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] border bg-violet-500/10 text-violet-300 border-violet-500/20">{inv.split_label}</span>}
          </div>
          <div className="text-xs text-gray-500">
            {inv.created_at && <>Issued {fmtDate(inv.created_at.slice(0, 10))}</>}
            {inv.due_date && <> · Due {fmtDate(inv.due_date)}</>}
            {!inv.due_date && inv.terms && <> · {inv.terms}</>}
          </div>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-xs border capitalize ${STATUS_CLS[inv.status] || ""}`}>{inv.status}</span>
        <div className="text-right">
          <div className="font-mono text-gray-200">{money(inv.total_cents)}</div>
          {!paidSection && <div className="font-mono text-xs text-amber-400">{money(inv.balance_cents)} due</div>}
          {paidSection && <div className="font-mono text-xs text-emerald-400">paid</div>}
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => viewInvoice(inv)} data-testid={`client-view-${inv.id}`}>
            <Eye size={14} className="mr-1" /> {detailFor === inv.id ? "Hide" : "View"}
          </Button>
          {!paidSection && inv.balance_cents > 0 && (
            <Button size="sm" className="bg-amber-600 hover:bg-amber-500 text-black font-semibold" onClick={() => openPay(inv)} data-testid={`client-pay-${inv.id}`}>
              Pay
            </Button>
          )}
        </div>
      </div>

      {detailFor === inv.id && detail && (
        <div className="mt-3 rounded-lg bg-[#0F1218] border border-[#222838] p-4" data-testid={`client-detail-${inv.id}`}>
          <table className="w-full text-sm">
            <thead><tr className="text-xs uppercase tracking-wider text-gray-500 border-b border-[#222838]">
              <th className="py-2 text-left font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr></thead>
            <tbody>
              {(detail.lines || []).map((l, i) => (
                <tr key={i} className="border-b border-[#171c26]">
                  <td className="py-2 text-gray-200">{l.name || l.kind}</td>
                  <td className="py-2 text-right font-mono text-gray-200">{money(l.amount_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span className="font-mono text-gray-200">{money(detail.subtotal_cents)}</span></div>
            {detail.tax_cents > 0 && <div className="flex justify-between"><span className="text-gray-500">Tax</span><span className="font-mono text-gray-200">{money(detail.tax_cents)}</span></div>}
            <div className="flex justify-between border-t border-[#222838] pt-2 font-semibold"><span className="text-gray-100">Total</span><span className="font-mono text-gray-100">{money(detail.total_cents)}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Paid</span><span className="font-mono text-emerald-400">{money(detail.paid_cents)}</span></div>
            <div className="flex justify-between font-semibold"><span className="text-amber-400">Balance due</span><span className="font-mono text-amber-400">{money(detail.balance_cents)}</span></div>
          </div>
        </div>
      )}

      {payFor?.id === inv.id && (() => {
        const opts = payOptionsFor(inv);
        const cardOpt = opts.find((o) => o.method === "card");
        const achOpt = opts.find((o) => o.method === "ach");
        const bankCheaper = cardOpt && achOpt && (achOpt.charge_cents < cardOpt.charge_cents
          || (cardOpt.processing_cents > 0 && achOpt.fee_cents < cardOpt.processing_cents));
        const fullBalance = Math.abs((parseFloat(amount) || 0) - inv.balance_cents / 100) < 0.005;
        return (
        <div className="mt-3 rounded-lg bg-[#0F1218] border border-[#222838] p-4" data-testid={`client-paybox-${inv.id}`}>
          <div className="mb-2 text-sm font-semibold text-gray-100">Pay invoice {inv.ref}</div>
          <div className="mb-3 max-w-[180px]"><Label className="text-xs">Amount ($)</Label>
            <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${IN} w-full font-mono`} data-testid="client-pay-amount" /></div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
            {opts.map((o) => {
              const isBank = o.method === "ach";
              const selected = method === o.method;
              return (
                <button key={o.method} type="button" role="radio" aria-checked={selected} onClick={() => setMethod(o.method)}
                  data-testid={`client-pay-option-${o.method}`}
                  className={`relative text-left rounded-lg border p-3 transition-colors ${selected ? "border-amber-500/60 bg-amber-500/5" : "border-[#222838] bg-[#14171E] hover:border-[#333c52]"} ${isBank && bankCheaper ? "ring-1 ring-emerald-500/40" : ""}`}>
                  {isBank && bankCheaper && (
                    <span className="absolute -top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500 text-black" data-testid="client-pay-bank-cheaper">Lower fees: pay by bank</span>
                  )}
                  <span className="flex items-center gap-2 text-sm font-medium text-gray-100">
                    {isBank ? <Landmark size={15} /> : <CreditCard size={15} />}
                    {o.label || (isBank ? "Bank (ACH)" : "Card")}
                  </span>
                  <span className="block mt-1 font-mono text-lg text-gray-100">{money(o.charge_cents)}</span>
                  <span className="block text-[11px] text-gray-500">
                    total you pay{fullBalance ? "" : " for the full balance"}
                    {o.fee_cents > 0 && isBank ? ` · our price on bank payments: ${money(o.fee_cents)}` : ""}
                    {o.fee_cents > 0 && !isBank ? ` · includes ${money(o.fee_cents)} in fees` : ""}
                    {!isBank && o.processing_cents > 0 ? ` · card processing ≈ ${money(o.processing_cents)}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {!fullBalance && <p className="mt-1 text-[11px] text-gray-600">Option totals above are for the full balance of {money(inv.balance_cents)}; your checkout will use the amount entered.</p>}

          {page?.fee_note && <p className="mt-3 text-sm text-gray-400 italic" data-testid="client-fee-note">{page.fee_note}</p>}

          <div className="mt-3 border-t border-[#222838] pt-3">
            {suggestionSent ? (
              <p className="text-sm text-emerald-300 flex items-center gap-2" data-testid="client-suggestion-thanks"><CheckCircle2 size={15} /> Thank you — your suggestion was sent to the business.</p>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[220px]"><Label className="text-xs">Have a cheaper-payment idea? Suggest it</Label>
                  <textarea value={suggestion} onChange={(e) => setSuggestion(e.target.value)} rows={2} placeholder="e.g. I can pay by Zelle / check / cash app…"
                    className="w-full rounded-md bg-[#14171E] border border-[#222838] p-2 text-sm text-gray-100" data-testid="client-suggestion-text" /></div>
                <Button size="sm" variant="outline" className="border-[#222838]" disabled={suggestionBusy || !suggestion.trim()} onClick={submitSuggestion} data-testid="client-suggestion-submit">
                  {suggestionBusy ? "Sending…" : "Send suggestion"}
                </Button>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button disabled={payBusy} onClick={doPay} className="bg-emerald-600 hover:bg-emerald-500 text-black font-semibold" data-testid="client-pay-go">
              {payBusy ? "Starting secure checkout…" : `Pay by ${method === "ach" ? "bank" : "card"} — continue to secure checkout`}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPayFor(null)}>Cancel</Button>
          </div>
          <p className="mt-1 text-[11px] text-gray-600">You'll finish on Stripe's secure checkout page. Your payment is recorded against this invoice automatically.</p>
        </div>
        );
      })()}
    </div>
  );

  return (
    <div className="app-bg min-h-screen">
      <div className="mx-auto max-w-2xl px-4 py-10">
        {!page && !error && <p className="text-center text-gray-500 py-16">Loading…</p>}
        {error && (
          <div className="card-surface p-8 text-center" data-testid="client-error">
            <p className="font-semibold text-gray-100">This link didn't work</p>
            <p className="mt-1 text-sm text-gray-500">{error}</p>
          </div>
        )}
        {page && (
          <>
            <div className="mb-4 flex items-center gap-2 text-gray-500">
              <ReceiptText size={16} />
              <span className="text-sm">{page.business || "Your provider"}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-gray-100">{page.client_name ? `${page.client_name}'s invoices` : "Your invoices"}</h1>
            <p className="text-sm text-gray-500 mt-1">View and pay your invoices — no account or login needed.</p>

            {justPaid && (
              <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300 flex items-center gap-2" data-testid="client-paid-banner">
                <CheckCircle2 size={16} /> Payment received — thank you! It can take a moment to post to the invoice.
              </div>
            )}

            {page.autopay?.enrolled && (
              <div className="mt-4 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-200 flex items-center gap-2" data-testid="client-autopay-state">
                <Zap size={16} className="text-sky-300" />
                Autopay is on — new invoices are charged automatically to your saved {page.autopay.brand || "card"}{page.autopay.last4 ? ` ending in ${page.autopay.last4}` : ""}.
              </div>
            )}

            <div className="card-surface p-6 sm:p-8 mt-6" data-testid="client-open">
              <div className="flex items-end justify-between mb-2">
                <h2 className="font-semibold text-gray-100">Open invoices</h2>
                <div className="text-right">
                  <div className="text-xs text-gray-500">Total due</div>
                  <div className="font-mono text-xl text-amber-400" data-testid="client-total-due">{money(page.total_open_cents)}</div>
                </div>
              </div>
              {(page.open || []).map((inv) => renderInvoice(inv))}
              {(page.open || []).length === 0 && <p className="py-8 text-center text-gray-500 text-sm">Nothing due — you're all caught up. 🎉</p>}
            </div>

            {(page.history || []).length > 0 && (
              <div className="card-surface p-6 sm:p-8 mt-6" data-testid="client-history">
                <h2 className="font-semibold text-gray-100 mb-2">Paid history</h2>
                {(page.history || []).map((inv) => renderInvoice(inv, { paidSection: true }))}
              </div>
            )}
            <div className="card-surface p-6 mt-6" data-testid="client-help">
              {!helpOpen && !helpNote && (
                <button type="button" onClick={() => setHelpOpen(true)} className="text-sm font-medium text-sky-300 hover:text-sky-200" data-testid="client-help-open">
                  {page.help?.label || "Payment problem or question?"}
                </button>
              )}
              {helpOpen && !helpNote && (
                <div>
                  <p className="text-sm font-medium text-gray-100">{page.help?.label || "Payment problem or question?"}</p>
                  <p className="mt-1 text-xs text-gray-500">Your invoice details are attached automatically — no need to re-explain.</p>
                  <textarea value={helpMsg} onChange={(e) => setHelpMsg(e.target.value)} rows={3} placeholder="What's happening with your payment?"
                    className="mt-2 w-full rounded-md bg-[#14171E] border border-[#222838] p-2 text-sm text-gray-100" data-testid="client-help-text" />
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" disabled={helpBusy} onClick={submitHelp} data-testid="client-help-submit">{helpBusy ? "Sending…" : "Get help"}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setHelpOpen(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              {helpNote && (
                <p className="text-sm text-emerald-300 flex items-center gap-2" data-testid="client-help-done">
                  <CheckCircle2 size={15} /> {helpNote}
                  {helpDeskUrl && <a className="underline text-sky-300" href={helpDeskUrl}>Continue to support</a>}
                </p>
              )}
            </div>
            <p className="mt-6 text-center text-xs text-gray-600">Secure link — only someone with this link can see these invoices. Ask the business for a new link if this one stops working.</p>
          </>
        )}
      </div>
    </div>
  );
}
