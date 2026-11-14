import { useEffect, useState, useCallback } from "react";
import { api, errMsg } from "@/lib/api";
import { money, dollars, fmtDate } from "@/lib/format";
import { PageHeader, Card, Loading } from "@/components/Page";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, AlertTriangle, ArrowRight, Briefcase } from "lucide-react";

const CATS = ["material", "labor", "equipment", "subcontractor", "other"];
const STATUS_CLS = {
  estimate: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  active: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  closed: "bg-gray-500/10 text-gray-400 border-gray-500/20",
};
const NEXT = { estimate: "active", active: "completed", completed: "closed" };
const NEXT_LABEL = { estimate: "Convert to Job", active: "Mark Completed", completed: "Close Job" };

export default function Jobs() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const [rows, setRows] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [team, setTeam] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState(null);

  const [form, setForm] = useState({ customer_name: "", job_type: "installation", description: "", estimated_revenue: "", material: "", labor: "", equipment: "", subcontractor: "", other: "", retainage_pct: "", retainage_payable_pct: "" });
  const [retRollup, setRetRollup] = useState(null);
  const [cost, setCost] = useState({ category: "material", description: "", amount: "", hours: "", rate: "", technician_id: "", paid: false, product_id: "", qty: "1" });
  const [co, setCo] = useState({ description: "", revenue_delta: "", cost_delta: "" });
  const [invAmt, setInvAmt] = useState("");

  const load = () => api.get("/jobs").then(setRows).catch(() => setRows([]));
  useEffect(() => {
    load();
    api.get("/retainage").then(setRetRollup).catch(() => {});
    api.get("/customers").then(setCustomers);
    api.get("/products").then(setSupplies).catch(() => {});
    api.get("/auth/team").then((t) => setTeam(t.filter((u) => u.role === "barber")));
  }, []);

  const openDetail = useCallback((id) => api.get(`/jobs/${id}`).then(setDetail), []);

  const createJob = async () => {
    try {
      await api.post("/jobs", {
        customer_name: form.customer_name, job_type: form.job_type, description: form.description,
        estimated_revenue: parseFloat(form.estimated_revenue) || 0,
        estimated_costs: Object.fromEntries(CATS.map((c) => [c, parseFloat(form[c]) || 0])),
        retainage_pct: parseFloat(form.retainage_pct) || 0,
        retainage_payable_pct: form.retainage_payable_pct === "" ? null : parseFloat(form.retainage_payable_pct),
      });
      toast.success("Estimate created");
      setCreateOpen(false);
      setForm({ customer_name: "", job_type: "installation", description: "", estimated_revenue: "", material: "", labor: "", equipment: "", subcontractor: "", other: "", retainage_pct: "", retainage_payable_pct: "" });
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const advance = async (job) => {
    const next = NEXT[job.status];
    if (!next) return;
    try { await api.patch(`/jobs/${job.id}`, { status: next }); toast.success(`Status → ${next}`); openDetail(job.id); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const addCost = async () => {
    try {
      const useStock = cost.category === "material" && cost.product_id;
      await api.post(`/jobs/${detail.id}/costs`, {
        category: cost.category, description: cost.description,
        amount: useStock ? 0 : parseFloat(cost.amount) || 0,
        hours: parseFloat(cost.hours) || 0, rate: parseFloat(cost.rate) || 0,
        technician_id: cost.technician_id || null, paid: cost.paid,
        product_id: useStock ? cost.product_id : null, qty: useStock ? parseInt(cost.qty) || 1 : 1,
      });
      toast.success(useStock ? "Material pulled from stock & posted to GL" : "Cost logged & posted to GL");
      setCost({ category: "material", description: "", amount: "", hours: "", rate: "", technician_id: "", paid: false, product_id: "", qty: "1" });
      openDetail(detail.id); load();
      api.get("/products").then(setSupplies);
    } catch (e) { toast.error(errMsg(e)); }
  };

  const addCo = async () => {
    try {
      await api.post(`/jobs/${detail.id}/change-orders`, { description: co.description, revenue_delta: parseFloat(co.revenue_delta) || 0, cost_delta: parseFloat(co.cost_delta) || 0, approved: true });
      toast.success("Change order added");
      setCo({ description: "", revenue_delta: "", cost_delta: "" });
      openDetail(detail.id); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const invoice = async () => {
    try {
      await api.post(`/jobs/${detail.id}/invoice`, { amount: parseFloat(invAmt) || 0 });
      toast.success("Job invoiced — revenue recognized");
      setInvAmt(""); openDetail(detail.id); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  if (!rows) return <Loading />;

  return (
    <div className="animate-rise">
      <PageHeader title="Jobs" subtitle="Estimate, track costs, and see profit on every job" testid="jobs-page">
        {isOwner && <Button data-testid="btn-new-job" onClick={() => setCreateOpen(true)} className="bg-amber-600 hover:bg-amber-500 text-black font-semibold"><Plus size={16} className="mr-1" />New Job</Button>}
      </PageHeader>

      {retRollup && (retRollup.receivable.outstanding_cents > 0 || retRollup.payable.outstanding_cents > 0) && (
        <Card className="mb-4 px-5 py-3" data-testid="retainage-rollup">
          <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
            <span className="text-gray-400">Retainage held from us: <span className="font-mono text-amber-400">{money(retRollup.receivable.outstanding_cents)}</span> outstanding</span>
            <span className="text-gray-400">Retainage we hold from subs: <span className="font-mono text-amber-400">{money(retRollup.payable.outstanding_cents)}</span> outstanding</span>
            <span className="text-[11px] text-gray-500 self-center">Tracked here only — Bookkeeping does not hold, collect, or pay out retainage.</span>
          </div>
        </Card>
      )}

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="table-jobs">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-gray-500 border-b border-[#222838]">
                <th className="px-5 py-3 text-left font-medium">Job #</th>
                <th className="px-5 py-3 text-left font-medium">Customer</th>
                <th className="px-5 py-3 text-left font-medium">Type</th>
                <th className="px-5 py-3 text-left font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Revenue</th>
                <th className="px-5 py-3 text-right font-medium">Cost</th>
                <th className="px-5 py-3 text-right font-medium">Gross Profit</th>
                <th className="px-5 py-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((j) => (
                <tr key={j.id} data-testid={`job-row-${j.job_number}`} className={`border-b border-[#171c26] hover:bg-[#161b25] cursor-pointer ${j.profit.is_unprofitable ? "bg-rose-500/5" : ""}`} onClick={() => openDetail(j.id)}>
                  <td className="px-5 py-3 font-mono text-amber-400">{j.job_number}</td>
                  <td className="px-5 py-3 text-gray-100">{j.customer_name}</td>
                  <td className="px-5 py-3 capitalize text-gray-300">{j.job_type}</td>
                  <td className="px-5 py-3"><span className={`px-2 py-0.5 rounded-full text-xs border capitalize ${STATUS_CLS[j.status]}`}>{j.status}</span></td>
                  <td className="px-5 py-3 text-right font-mono text-gray-300">{dollars(j.profit.revenue)}</td>
                  <td className="px-5 py-3 text-right font-mono text-gray-400">{dollars(j.profit.cost)}</td>
                  <td className={`px-5 py-3 text-right font-mono ${j.profit.gross_profit < 0 ? "text-rose-400" : "text-emerald-400"}`}>{dollars(j.profit.gross_profit)}</td>
                  <td className="px-5 py-3 text-right font-mono flex items-center justify-end gap-1">
                    {j.profit.is_unprofitable && <AlertTriangle size={13} className="text-rose-400" />}
                    <span className={j.profit.gross_margin_pct < 0 ? "text-rose-400" : j.profit.gross_margin_pct < 20 ? "text-amber-400" : "text-emerald-400"}>{j.profit.gross_margin_pct}%</span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-gray-500">No jobs yet — create an estimate</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-lg">
          <DialogHeader><DialogTitle>New Job Estimate</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label className="text-xs">Customer</Label>
              <Input data-testid="job-customer" list="cust-list" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="bg-[#0F1218] border-[#222838]" placeholder="Customer name" />
              <datalist id="cust-list">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            </div>
            <div><Label className="text-xs">Type</Label>
              <Select value={form.job_type} onValueChange={(v) => setForm({ ...form, job_type: v })}>
                <SelectTrigger data-testid="job-type" className="bg-[#0F1218] border-[#222838]"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#14171E] border-[#222838]">
                  {["installation", "maintenance", "repair"].map((t) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
                </SelectContent>
              </Select></div>
            <div><Label className="text-xs">Estimated Revenue ($)</Label><Input data-testid="job-est-revenue" value={form.estimated_revenue} onChange={(e) => setForm({ ...form, estimated_revenue: e.target.value })} className="bg-[#0F1218] border-[#222838] font-mono" /></div>
            <div className="col-span-2"><Label className="text-xs">Description</Label><Input data-testid="job-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="bg-[#0F1218] border-[#222838]" /></div>
            <div><Label className="text-xs">Retainage held from us (%)</Label><Input data-testid="job-retainage-pct" value={form.retainage_pct} onChange={(e) => setForm({ ...form, retainage_pct: e.target.value })} className="bg-[#0F1218] border-[#222838] font-mono" placeholder="0" /></div>
            <div><Label className="text-xs">Retainage we hold from subs (%)</Label><Input data-testid="job-retainage-payable-pct" value={form.retainage_payable_pct} onChange={(e) => setForm({ ...form, retainage_payable_pct: e.target.value })} className="bg-[#0F1218] border-[#222838] font-mono" placeholder="Same as left" /></div>
            <div className="col-span-2 grid grid-cols-5 gap-2">
              {CATS.map((c) => (
                <div key={c}><Label className="text-[10px] capitalize text-gray-500">{c}</Label><Input data-testid={`est-${c}`} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })} className="bg-[#0F1218] border-[#222838] font-mono text-xs h-8" placeholder="0" /></div>
              ))}
            </div>
          </div>
          <DialogFooter><Button data-testid="job-save" onClick={createJob} className="bg-amber-600 hover:bg-amber-500 text-black">Create Estimate</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail modal */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-3xl max-h-[90vh] overflow-y-auto">
          {detail && <JobDetail detail={detail} isOwner={isOwner} team={team} advance={advance}
            cost={cost} setCost={setCost} addCost={addCost} co={co} setCo={setCo} addCo={addCo} invAmt={invAmt} setInvAmt={setInvAmt} invoice={invoice} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function JobDetail({ detail, isOwner, team, advance, cost, setCost, addCost, co, setCo, addCo, invAmt, setInvAmt, invoice }) {
  const p = detail.profit;
  const estCents = detail.estimated_costs_cents || {};
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-3 font-display">
          <Briefcase size={18} className="text-amber-400" />
          <span className="font-mono text-amber-400">{detail.job_number}</span>
          <span className="text-gray-200">{detail.customer_name}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs border capitalize ${STATUS_CLS[detail.status]}`}>{detail.status}</span>
        </DialogTitle>
      </DialogHeader>
      <div className="text-sm text-gray-500 -mt-2 mb-2 capitalize">{detail.job_type} • {detail.service_location} • {detail.description}</div>

      {/* Profit summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[["Revenue", dollars(p.revenue), "text-gray-100"], ["Total Cost", dollars(p.cost), "text-gray-300"],
          ["Gross Profit", dollars(p.gross_profit), p.gross_profit < 0 ? "text-rose-400" : "text-emerald-400"],
          ["Margin", `${p.gross_margin_pct}%`, p.gross_margin_pct < 0 ? "text-rose-400" : p.gross_margin_pct < 20 ? "text-amber-400" : "text-emerald-400"]].map(([l, v, c]) => (
          <div key={l} className="rounded-lg bg-[#0F1218] border border-[#222838] px-3 py-2" data-testid={`job-profit-${l.toLowerCase().replace(" ", "-")}`}>
            <div className="text-[10px] uppercase tracking-wider text-gray-500">{l}</div>
            <div className={`font-mono text-lg mt-0.5 ${c}`}>{v}</div>
          </div>
        ))}
      </div>

      {isOwner && NEXT[detail.status] && (
        <Button size="sm" onClick={() => advance(detail)} data-testid="btn-advance-status" className="w-fit bg-amber-600 hover:bg-amber-500 text-black mt-1">
          {NEXT_LABEL[detail.status]} <ArrowRight size={14} className="ml-1" />
        </Button>
      )}

      {/* Estimate vs actual */}
      <div className="mt-2">
        <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Estimate vs Actual</h4>
        <table className="w-full text-sm">
          <thead><tr className="text-[10px] uppercase text-gray-500 border-b border-[#222838]"><th className="py-1.5 text-left">Category</th><th className="py-1.5 text-right">Estimated</th><th className="py-1.5 text-right">Actual</th><th className="py-1.5 text-right">Variance</th></tr></thead>
          <tbody>
            {CATS.map((c) => {
              const est = estCents[c] || 0;
              const act = p.actual_by_category_cents[c] || 0;
              const v = act - est;
              return (
                <tr key={c} className="border-b border-[#171c26]">
                  <td className="py-1.5 capitalize text-gray-300">{c}</td>
                  <td className="py-1.5 text-right font-mono text-gray-500">{money(est)}</td>
                  <td className="py-1.5 text-right font-mono text-gray-200">{money(act)}</td>
                  <td className={`py-1.5 text-right font-mono ${v > 0 ? "text-rose-400" : v < 0 ? "text-emerald-400" : "text-gray-500"}`}>{v > 0 ? "+" : ""}{money(v)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Retainage */}
      <RetainagePanel detail={detail} isOwner={isOwner} />

      {/* Add cost */}
      {isOwner && detail.status !== "estimate" && (
        <div className="mt-2 p-3 rounded-lg bg-[#0F1218] border border-[#222838]">
          <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Log a Cost</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
            <div><Label className="text-[10px]">Category</Label>
              <Select value={cost.category} onValueChange={(v) => setCost({ ...cost, category: v })}>
                <SelectTrigger data-testid="cost-category" className="bg-[#14171E] border-[#222838] h-8 text-xs capitalize"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#14171E] border-[#222838]">{CATS.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="sm:col-span-2"><Label className="text-[10px]">Description</Label><Input data-testid="cost-description" value={cost.description} onChange={(e) => setCost({ ...cost, description: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs" /></div>
            {cost.category === "labor" ? (
              <div className="grid grid-cols-2 gap-1">
                <div><Label className="text-[10px]">Hrs</Label><Input data-testid="cost-hours" value={cost.hours} onChange={(e) => setCost({ ...cost, hours: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
                <div><Label className="text-[10px]">Rate</Label><Input data-testid="cost-rate" value={cost.rate} onChange={(e) => setCost({ ...cost, rate: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
              </div>
            ) : (
              <div><Label className="text-[10px]">Amount ($)</Label><Input data-testid="cost-amount" value={cost.amount} onChange={(e) => setCost({ ...cost, amount: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
            )}
            {cost.category === "labor" && (
              <div className="sm:col-span-2"><Label className="text-[10px]">Technician</Label>
                <Select value={cost.technician_id} onValueChange={(v) => setCost({ ...cost, technician_id: v })}>
                  <SelectTrigger data-testid="cost-technician" className="bg-[#14171E] border-[#222838] h-8 text-xs"><SelectValue placeholder="Assign" /></SelectTrigger>
                  <SelectContent className="bg-[#14171E] border-[#222838]">{team.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                </Select></div>
            )}
            <Button size="sm" data-testid="cost-save" onClick={addCost} className="bg-emerald-600 hover:bg-emerald-500 text-black h-8">Log Cost</Button>
          </div>
        </div>
      )}

      {/* Costs list */}
      {detail.costs?.length > 0 && (
        <div className="mt-2">
          <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Logged Costs</h4>
          <table className="w-full text-sm" data-testid="table-job-costs">
            <tbody>
              {detail.costs.map((c) => (
                <tr key={c.id} className="border-b border-[#171c26]">
                  <td className="py-1.5 capitalize text-gray-400 w-28">{c.category}</td>
                  <td className="py-1.5 text-gray-300">{c.description || "—"}</td>
                  <td className="py-1.5 font-mono text-amber-400 w-32">{c.entry_number}</td>
                  <td className="py-1.5 text-right font-mono text-gray-200">{money(c.amount_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Change order + invoice */}
      {isOwner && detail.status !== "estimate" && (

        <div className="grid sm:grid-cols-2 gap-3 mt-2">
          <div className="p-3 rounded-lg bg-[#0F1218] border border-[#222838]">
            <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Change Order</h4>
            <Input data-testid="co-description" value={co.description} onChange={(e) => setCo({ ...co, description: e.target.value })} placeholder="Description" className="bg-[#14171E] border-[#222838] h-8 text-xs mb-2" />
            <div className="flex gap-2">
              <Input data-testid="co-revenue" value={co.revenue_delta} onChange={(e) => setCo({ ...co, revenue_delta: e.target.value })} placeholder="+Revenue" className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" />
              <Input data-testid="co-cost" value={co.cost_delta} onChange={(e) => setCo({ ...co, cost_delta: e.target.value })} placeholder="+Cost" className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" />
              <Button size="sm" data-testid="co-save" onClick={addCo} className="bg-amber-600 hover:bg-amber-500 text-black h-8">Add</Button>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#0F1218] border border-[#222838]">
            <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Invoice Customer (recognize revenue)</h4>
            <div className="flex gap-2">
              <Input data-testid="job-invoice-amount" value={invAmt} onChange={(e) => setInvAmt(e.target.value)} placeholder="Amount ($)" className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" />
              <Button size="sm" data-testid="job-invoice-save" onClick={invoice} className="bg-emerald-600 hover:bg-emerald-500 text-black h-8">Invoice</Button>
            </div>
            {detail.invoices?.length > 0 && <div className="mt-2 text-xs text-gray-500">{detail.invoices.length} invoice(s) • {money(detail.invoices.reduce((s, i) => s + i.subtotal_cents, 0))} billed</div>}
          </div>
        </div>
      )}
    </>
  );
}

function RetainagePanel({ detail, isOwner }) {
  const [data, setData] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [form, setForm] = useState(null);

  const load = useCallback(() => {
    api.get(`/retainage/jobs/${detail.id}`).then((d) => {
      setData(d);
      setForm({
        retainage_pct: d.retainage_pct ?? 0,
        retainage_payable_pct: d.retainage_payable_pct ?? "",
        retainage_release_days: detail.retainage_release_days ?? "",
        retainage_release_due_date: detail.retainage_release_due_date ?? "",
        substantial_completion_date: detail.substantial_completion_date ?? "",
        retainage_release_note: detail.retainage_release_note ?? "",
      });
    }).catch(() => setData(null));
  }, [detail.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  if (!data) return null;
  const hasRetainage = (detail.retainage_pct || 0) > 0 || data.entries.length > 0;
  if (!hasRetainage && !isOwner) return null;

  const mark = async (entry) => {
    try {
      const amt = amounts[entry.id];
      await api.post(`/retainage/entries/${entry.id}/mark-released`, {
        amount: amt ? parseFloat(amt) : null, note: "",
      });
      toast.success("Release recorded — Bookkeeping did not move any money");
      setAmounts((a) => ({ ...a, [entry.id]: "" }));
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const saveSettings = async () => {
    try {
      const body = {
        retainage_pct: parseFloat(form.retainage_pct) || 0,
        retainage_payable_pct: form.retainage_payable_pct === "" ? null : parseFloat(form.retainage_payable_pct),
        retainage_release_days: form.retainage_release_days === "" ? null : parseInt(form.retainage_release_days),
        retainage_release_due_date: form.retainage_release_due_date || null,
        substantial_completion_date: form.substantial_completion_date || null,
        retainage_release_note: form.retainage_release_note || null,
      };
      const d = await api.post(`/retainage/jobs/${detail.id}/settings`, body);
      setData(d);
      toast.success("Retainage settings saved");
    } catch (e) { toast.error(errMsg(e)); }
  };

  const sideBlock = (label, s) => (
    <div className="rounded-lg bg-[#14171E] border border-[#222838] px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{label}</div>
      <div className="font-mono text-lg mt-0.5 text-amber-400">{money(s.outstanding_cents)} <span className="text-xs text-gray-500">still held</span></div>
      <div className="text-[11px] text-gray-500 font-mono">held {money(s.held_cents)} · released {money(s.released_cents)}</div>
    </div>
  );

  return (
    <div className="mt-2 p-3 rounded-lg bg-[#0F1218] border border-[#222838]" data-testid="retainage-panel">
      <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-1">Retainage</h4>
      <p className="text-[11px] text-gray-500 mb-2">
        Tracked here only. Bookkeeping does not hold, collect, or pay out retainage — when a release
        happens outside the app, record it below so the books show what's still held.
        {data.release_due_date && <> Release due: <span className="text-amber-400 font-mono">{data.release_due_date}</span></>}
      </p>
      {data.release_due_date && data.release_due_date <= new Date().toISOString().slice(0, 10) &&
        ((data.receivable?.outstanding_cents || 0) + (data.payable?.outstanding_cents || 0)) > 0 && (
        <div className="mb-2 p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs" data-testid="retainage-due-banner">
          Release due — {data.release_due_date} has passed with {money((data.receivable?.outstanding_cents || 0) + (data.payable?.outstanding_cents || 0))} still held.
          A due reminder has been recorded in your notifications. Bookkeeping does not collect or pay retainage —
          record the release below once it happens outside the app.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {sideBlock("Held from us by the customer", data.receivable)}
        {sideBlock("Held by us from subs", data.payable)}
      </div>

      {data.entries.length > 0 && (
        <table className="w-full text-sm mt-2" data-testid="table-retainage-entries">
          <tbody>
            {data.entries.map((e) => (
              <tr key={e.id} className="border-b border-[#171c26]">
                <td className="py-1.5 text-gray-400 w-24 capitalize">{e.side === "receivable" ? "From us" : "From sub"}</td>
                <td className="py-1.5 text-gray-300">{e.counterparty || "—"}{e.phase_id ? <span className="text-gray-500"> · phase {e.phase_id}</span> : ""}</td>
                <td className="py-1.5 text-right font-mono text-gray-400">held {money(e.held_cents)}</td>
                <td className="py-1.5 text-right font-mono text-amber-400 w-32">still held {money(e.outstanding_cents)}</td>
                <td className="py-1.5 text-right w-56">
                  {isOwner && e.outstanding_cents > 0 && (
                    <span className="inline-flex gap-1 items-center">
                      <Input data-testid={`ret-amount-${e.id}`} value={amounts[e.id] || ""} onChange={(ev) => setAmounts((a) => ({ ...a, [e.id]: ev.target.value }))} placeholder="$ (blank = all)" className="bg-[#14171E] border-[#222838] h-7 text-xs font-mono w-28" />
                      <Button size="sm" data-testid={`ret-mark-${e.id}`} onClick={() => mark(e)} className="bg-sky-600 hover:bg-sky-500 text-black h-7 text-xs">Record release</Button>
                    </span>
                  )}
                  {e.outstanding_cents <= 0 && <span className="text-xs text-emerald-400">Released</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {isOwner && form && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 items-end">
          <div><Label className="text-[10px]">Held from us (%)</Label><Input data-testid="ret-set-pct" value={form.retainage_pct} onChange={(e) => setForm({ ...form, retainage_pct: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
          <div><Label className="text-[10px]">Held from subs (%)</Label><Input data-testid="ret-set-payable-pct" value={form.retainage_payable_pct} onChange={(e) => setForm({ ...form, retainage_payable_pct: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
          <div><Label className="text-[10px]">Release due date</Label><Input data-testid="ret-set-due" type="date" value={form.retainage_release_due_date} onChange={(e) => setForm({ ...form, retainage_release_due_date: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs" /></div>
          <div><Label className="text-[10px]">Substantial completion</Label><Input data-testid="ret-set-completion" type="date" value={form.substantial_completion_date} onChange={(e) => setForm({ ...form, substantial_completion_date: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs" /></div>
          <div><Label className="text-[10px]">…or days after completion</Label><Input data-testid="ret-set-days" value={form.retainage_release_days} onChange={(e) => setForm({ ...form, retainage_release_days: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
          <div><Label className="text-[10px]">Release condition (in words)</Label><Input data-testid="ret-set-note" value={form.retainage_release_note} onChange={(e) => setForm({ ...form, retainage_release_note: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs" placeholder="e.g. 30 days after punch list" /></div>
          <Button size="sm" data-testid="ret-set-save" onClick={saveSettings} className="bg-amber-600 hover:bg-amber-500 text-black h-8">Save Retainage Settings</Button>
        </div>
      )}
    </div>
  );
}
