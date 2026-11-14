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
import { Plus, AlertTriangle, ArrowRight, Briefcase, Settings2, Trash2 } from "lucide-react";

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
  const [jc, setJc] = useState(null);               // job-costing config + templates
  const [suggestion, setSuggestion] = useState(null);
  const [allTeam, setAllTeam] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [form, setForm] = useState({ customer_name: "", job_type: "installation", description: "", estimated_revenue: "", material: "", labor: "", equipment: "", subcontractor: "", other: "" });
  const [cost, setCost] = useState({ category: "material", description: "", amount: "", hours: "", rate: "", technician_id: "", paid: false, product_id: "", qty: "1", commitment_id: "" });
  const [co, setCo] = useState({ description: "", revenue_delta: "", cost_delta: "" });
  const [invAmt, setInvAmt] = useState("");

  const load = () => api.get("/jobs").then(setRows).catch(() => setRows([]));
  const loadJc = useCallback(() => {
    api.get("/job-costing/config").then(setJc).catch(() => {});
    api.get("/job-costing/burden-suggestion").then(setSuggestion).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    loadJc();
    api.get("/customers").then(setCustomers);
    api.get("/products").then(setSupplies).catch(() => {});
    api.get("/auth/team").then((t) => { setAllTeam(t); setTeam(t.filter((u) => u.role === "barber")); });
  }, [loadJc]);

  const saveJc = async (patch) => {
    try { const cfg = await api.patch("/job-costing/config", patch); setJc(cfg); toast.success("Job costing settings saved"); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const openDetail = useCallback((id) => api.get(`/jobs/${id}`).then(setDetail), []);

  const createJob = async () => {
    try {
      await api.post("/jobs", {
        customer_name: form.customer_name, job_type: form.job_type, description: form.description,
        estimated_revenue: parseFloat(form.estimated_revenue) || 0,
        estimated_costs: Object.fromEntries(CATS.map((c) => [c, parseFloat(form[c]) || 0])),
      });
      toast.success("Estimate created");
      setCreateOpen(false);
      setForm({ customer_name: "", job_type: "installation", description: "", estimated_revenue: "", material: "", labor: "", equipment: "", subcontractor: "", other: "" });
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
        commitment_id: cost.category === "subcontractor" && cost.commitment_id ? cost.commitment_id : null,
      });
      toast.success(useStock ? "Material pulled from stock & posted to GL" : "Cost logged & posted to GL");
      setCost({ category: "material", description: "", amount: "", hours: "", rate: "", technician_id: "", paid: false, product_id: "", qty: "1", commitment_id: "" });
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
        {isOwner && (
          <div className="flex gap-2">
            <Button data-testid="btn-job-costing-settings" variant="outline" onClick={() => setSettingsOpen(true)} className="border-[#222838]"><Settings2 size={16} className="mr-1" />Job Costing</Button>
            <Button data-testid="btn-new-job" onClick={() => setCreateOpen(true)} className="bg-amber-600 hover:bg-amber-500 text-black font-semibold"><Plus size={16} className="mr-1" />New Job</Button>
          </div>
        )}
      </PageHeader>

      {/* Job costing settings */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Job Costing Settings</DialogTitle></DialogHeader>
          {jc && <JobCostingSettings jc={jc} saveJc={saveJc} suggestion={suggestion} allTeam={allTeam} reloadJc={loadJc} />}
        </DialogContent>
      </Dialog>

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
          {detail && <JobDetail detail={detail} isOwner={isOwner} team={team} advance={advance} jc={jc} saveJc={saveJc}
            reloadDetail={() => openDetail(detail.id)}
            cost={cost} setCost={setCost} addCost={addCost} co={co} setCo={setCo} addCo={addCo} invAmt={invAmt} setInvAmt={setInvAmt} invoice={invoice} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function JobDetail({ detail, isOwner, team, advance, jc, saveJc, reloadDetail, cost, setCost, addCost, co, setCo, addCo, invAmt, setInvAmt, invoice }) {
  const p = detail.profit;
  const estCents = detail.estimated_costs_cents || {};
  const view = jc?.labor_view || "base";
  const budget = detail.budget;
  const [preview, setPreview] = useState(null);
  const [cf, setCf] = useState({ vendor_name: "", description: "", amount: "" });

  // Live burdened-cost preview for the labor line, before it posts.
  useEffect(() => {
    if (cost.category !== "labor" || !(parseFloat(cost.hours) > 0 && parseFloat(cost.rate) > 0)) { setPreview(null); return; }
    const t = setTimeout(() => {
      api.post(`/jobs/${detail.id}/costs/preview`, {
        category: "labor", hours: parseFloat(cost.hours) || 0, rate: parseFloat(cost.rate) || 0,
        technician_id: cost.technician_id || null,
      }).then(setPreview).catch(() => setPreview(null));
    }, 350);
    return () => clearTimeout(t);
  }, [cost.category, cost.hours, cost.rate, cost.technician_id, detail.id]);

  const addCommitment = async () => {
    try {
      await api.post(`/job-costing/jobs/${detail.id}/commitments`, {
        vendor_name: cf.vendor_name, description: cf.description, amount: parseFloat(cf.amount) || 0,
      });
      toast.success("Commitment recorded — it counts against this job's budget");
      setCf({ vendor_name: "", description: "", amount: "" });
      reloadDetail();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const cancelCommitment = async (cid) => {
    try { await api.post(`/job-costing/commitments/${cid}/cancel`, {}); toast.success("Commitment cancelled"); reloadDetail(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  // Labor figures per the tenant's view option (base / burdened / both).
  const laborActual = (cat) => {
    const base = p.actual_by_category_cents[cat] || 0;
    if (cat !== "labor") return money(base);
    const burdened = (p.burdened_by_category_cents || {})[cat] ?? base;
    if (view === "burdened") return money(burdened);
    if (view === "both") return `${money(base)} / ${money(burdened)}`;
    return money(base);
  };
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

      {/* Labor view option — display only, never changes stored numbers */}
      {jc && (
        <div className="flex items-center gap-2 mt-1" data-testid="labor-view-toggle">
          <span className="text-[10px] uppercase tracking-wider text-gray-500">Labor view</span>
          {["base", "burdened", "both"].map((v) => (
            <button key={v} disabled={!isOwner} data-testid={`labor-view-${v}`}
              onClick={() => saveJc({ labor_view: v })}
              className={`px-2 py-0.5 rounded-full text-xs border capitalize ${view === v ? "bg-amber-500/15 text-amber-400 border-amber-500/30" : "text-gray-500 border-[#222838]"} ${isOwner ? "cursor-pointer" : "cursor-default"}`}>
              {v === "base" ? "Base wage" : v === "burdened" ? "Burdened" : "Both"}
            </button>
          ))}
          {view !== "base" && p.labor_burden_cents > 0 && (
            <span className="text-xs text-gray-500">burden on this job: {money(p.labor_burden_cents)}</span>
          )}
        </div>
      )}

      {/* Budget view — committed costs (optional feature) */}
      {budget?.enabled && (
        <div className="mt-2" data-testid="job-budget-view">
          <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Budget — Estimated / Committed / Actual / Remaining</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[["Estimated", money(budget.estimated_cost_cents), "text-gray-100"],
              ["Committed", money(budget.committed_cents), "text-sky-400"],
              ["Actual", money(budget.actual_total_cents), "text-gray-300"],
              ["Remaining", money(budget.remaining_cents), budget.remaining_cents < 0 ? "text-rose-400" : "text-emerald-400"]].map(([l, v, c]) => (
              <div key={l} className="rounded-lg bg-[#0F1218] border border-[#222838] px-3 py-2" data-testid={`budget-${l.toLowerCase()}`}>
                <div className="text-[10px] uppercase tracking-wider text-gray-500">{l}</div>
                <div className={`font-mono text-lg mt-0.5 ${c}`}>{v}</div>
              </div>
            ))}
          </div>
          <div className="text-xs text-gray-500 mt-2 space-y-0.5">
            <div>Committed: purchase orders {money(budget.committed_po_cents)} · subcontracts {money(budget.committed_subcontract_cents)}</div>
            <div>Actual: posted job costs {money(budget.actual_cost_cents)}{budget.billed_commitment_cents > 0 ? ` · billed POs ${money(budget.billed_commitment_cents)}` : ""}</div>
            {budget.purchase_orders?.map((po) => (
              <div key={po.po_id} className="flex justify-between max-w-md">
                <span>{po.number} — {po.vendor} <span className="text-gray-600 capitalize">({po.status.replace("_", " ")})</span></span>
                <span className="font-mono">{po.bucket === "committed" ? "committed " : "actual "}{money(po.amount_cents)}</span>
              </div>
            ))}
          </div>
          {/* Subcontract commitments */}
          <div className="mt-3 p-3 rounded-lg bg-[#0F1218] border border-[#222838]">
            <h5 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Subcontract Commitments</h5>
            {budget.commitments?.filter((c) => c.status !== "cancelled").map((c) => (
              <div key={c.id} className="flex items-center justify-between text-sm py-1 border-b border-[#171c26]">
                <span className="text-gray-300">{c.vendor_name}{c.description ? ` — ${c.description}` : ""}</span>
                <span className="font-mono text-gray-400 text-xs">
                  {money(c.amount_cents)} · fulfilled {money(c.fulfilled_cents || 0)} · open {money(c.amount_cents - (c.fulfilled_cents || 0))}
                  <span className="text-gray-600 capitalize"> · {c.status}</span>
                </span>
                {isOwner && c.status === "approved" && (
                  <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => cancelCommitment(c.id)}>Cancel</Button>
                )}
              </div>
            ))}
            {isOwner && (
              <div className="flex gap-2 mt-2">
                <Input data-testid="commitment-vendor" value={cf.vendor_name} onChange={(e) => setCf({ ...cf, vendor_name: e.target.value })} placeholder="Subcontractor" className="bg-[#14171E] border-[#222838] h-8 text-xs" />
                <Input data-testid="commitment-description" value={cf.description} onChange={(e) => setCf({ ...cf, description: e.target.value })} placeholder="Scope (optional)" className="bg-[#14171E] border-[#222838] h-8 text-xs" />
                <Input data-testid="commitment-amount" value={cf.amount} onChange={(e) => setCf({ ...cf, amount: e.target.value })} placeholder="Amount ($)" className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono w-32" />
                <Button size="sm" data-testid="commitment-save" onClick={addCommitment} disabled={!cf.vendor_name || !cf.amount} className="bg-sky-600 hover:bg-sky-500 text-black h-8">Commit</Button>
              </div>
            )}
          </div>
        </div>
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
              const actShown = c === "labor" && view !== "base" ? ((p.burdened_by_category_cents || {})[c] ?? act) : act;
              const v = actShown - est;
              return (
                <tr key={c} className="border-b border-[#171c26]">
                  <td className="py-1.5 capitalize text-gray-300">{c}{c === "labor" && view === "both" ? " (base / burdened)" : ""}</td>
                  <td className="py-1.5 text-right font-mono text-gray-500">{money(est)}</td>
                  <td className="py-1.5 text-right font-mono text-gray-200">{laborActual(c)}</td>
                  <td className={`py-1.5 text-right font-mono ${v > 0 ? "text-rose-400" : v < 0 ? "text-emerald-400" : "text-gray-500"}`}>{v > 0 ? "+" : ""}{money(v)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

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
            {cost.category === "subcontractor" && budget?.enabled && (
              <div className="sm:col-span-2"><Label className="text-[10px]">Fulfils commitment (optional)</Label>
                <Select value={cost.commitment_id || "none"} onValueChange={(v) => setCost({ ...cost, commitment_id: v === "none" ? "" : v })}>
                  <SelectTrigger data-testid="cost-commitment" className="bg-[#14171E] border-[#222838] h-8 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent className="bg-[#14171E] border-[#222838]">
                    <SelectItem value="none">None</SelectItem>
                    {budget.commitments?.filter((c) => c.status === "approved").map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.vendor_name} — {money(c.amount_cents - (c.fulfilled_cents || 0))} open</SelectItem>
                    ))}
                  </SelectContent>
                </Select></div>
            )}
            <Button size="sm" data-testid="cost-save" onClick={addCost} className="bg-emerald-600 hover:bg-emerald-500 text-black h-8">Log Cost</Button>
          </div>
          {cost.category === "labor" && preview && (
            <div className="mt-2 text-xs" data-testid="labor-cost-preview">
              <span className="text-gray-400">Base wage {money(preview.base_cents)}</span>
              {preview.burden_cents > 0 ? (
                <span className="text-gray-400"> · burden +{preview.burden_pct}%{preview.burden_template_name ? ` (${preview.burden_template_name})` : ""} {money(preview.burden_cents)} · <span className="text-amber-400 font-mono">true cost {money(preview.burdened_cents)}</span></span>
              ) : (
                <span className="text-gray-600"> · no burden rate configured</span>
              )}
              {preview.burden_would_tip_over && (
                <span className="text-rose-400 flex items-center gap-1 mt-1"><AlertTriangle size={12} /> Burdened, this line pushes the job over its estimate — you'll be flagged when it posts.</span>
              )}
            </div>
          )}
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
                  <td className="py-1.5 text-gray-300">{c.description || "—"}
                    {c.category === "labor" && c.burden_cents > 0 && (
                      <span className="block text-[11px] text-gray-500">
                        {view === "base" && <>burden +{c.burden_pct}% = {money(c.burdened_cents)} true cost</>}
                        {view === "burdened" && <>base wage {money(c.amount_cents)} · burden {money(c.burden_cents)}</>}
                        {view === "both" && <>base {money(c.amount_cents)} + burden {money(c.burden_cents)} = {money(c.burdened_cents)}</>}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 font-mono text-amber-400 w-32">{c.entry_number}</td>
                  <td className="py-1.5 text-right font-mono text-gray-200">
                    {c.category === "labor" && view === "burdened" && c.burdened_cents != null ? money(c.burdened_cents) : money(c.amount_cents)}
                  </td>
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

function JobCostingSettings({ jc, saveJc, suggestion, allTeam, reloadJc }) {
  const [defaultPct, setDefaultPct] = useState(String(jc.default_burden_pct ?? 0));
  const [tpl, setTpl] = useState({ name: "", kind: "employee", pct: "", member_user_ids: [] });

  const toggleMember = (id) =>
    setTpl((t) => ({ ...t, member_user_ids: t.member_user_ids.includes(id)
      ? t.member_user_ids.filter((m) => m !== id) : [...t.member_user_ids, id] }));

  const createTemplate = async () => {
    try {
      await api.post("/job-costing/burden-templates", { ...tpl, pct: parseFloat(tpl.pct) || 0 });
      toast.success("Burden template saved");
      setTpl({ name: "", kind: "employee", pct: "", member_user_ids: [] });
      reloadJc();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const deleteTemplate = async (id) => {
    try { await api.del(`/job-costing/burden-templates/${id}`); toast.success("Template deleted"); reloadJc(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="space-y-5 text-sm">
      {/* Committed costs — optional, owner-ruled */}
      <div className="p-3 rounded-lg bg-[#0F1218] border border-[#222838]" data-testid="jc-committed-toggle">
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" className="mt-1" checked={!!jc.committed_costs_enabled}
            onChange={(e) => saveJc({ committed_costs_enabled: e.target.checked })} />
          <span>
            <span className="text-gray-100 font-medium">Committed costs</span>
            <span className="block text-xs text-gray-500 mt-0.5">
              Off by default — not every shop runs purchase orders. When on, approved POs linked to a job and
              signed subcontract commitments count against the job's budget before the bills land
              (estimated / committed / actual / remaining).
            </span>
          </span>
        </label>
      </div>

      {/* Burdened labor */}
      <div className="p-3 rounded-lg bg-[#0F1218] border border-[#222838]">
        <h4 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Burdened Labor — true cost of an hour</h4>
        {suggestion?.suggested_burden_pct != null && (
          <div className="mb-3 p-2 rounded bg-amber-500/10 border border-amber-500/20 text-xs" data-testid="jc-burden-suggestion">
            <span className="text-amber-300">Your real burden from {suggestion.basis} was {suggestion.suggested_burden_pct}%</span>
            <span className="text-gray-400"> — {suggestion.note} </span>
            <button className="text-amber-400 underline" data-testid="jc-burden-apply"
              onClick={() => { setDefaultPct(String(suggestion.suggested_burden_pct)); saveJc({ default_burden_pct: suggestion.suggested_burden_pct }); }}>
              Use {suggestion.suggested_burden_pct}% as the default
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <div><Label className="text-[10px]">Default burden % (taxes, comp, insurance, benefits)</Label>
            <Input data-testid="jc-default-burden" value={defaultPct} onChange={(e) => setDefaultPct(e.target.value)} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono w-32" /></div>
          <Button size="sm" className="h-8 bg-amber-600 hover:bg-amber-500 text-black"
            onClick={() => saveJc({ default_burden_pct: parseFloat(defaultPct) || 0 })}>Save rate</Button>
        </div>

        {/* Templates */}
        <h5 className="text-[11px] uppercase tracking-wider text-gray-500 mt-4 mb-2">Burden templates — per crew or worker</h5>
        {(jc.templates || []).map((t) => (
          <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-[#171c26]">
            <span className="text-gray-200">{t.name} <span className="text-gray-600 capitalize">({t.kind})</span></span>
            <span className="font-mono text-gray-400 text-xs">{t.pct}% · {(t.member_user_ids || []).length} member(s)</span>
            <Button size="sm" variant="ghost" className="h-6" onClick={() => deleteTemplate(t.id)}><Trash2 size={13} className="text-rose-400" /></Button>
          </div>
        ))}
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div><Label className="text-[10px]">Name</Label><Input data-testid="tpl-name" value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} placeholder="Employees" className="bg-[#14171E] border-[#222838] h-8 text-xs" /></div>
          <div><Label className="text-[10px]">Kind</Label>
            <Select value={tpl.kind} onValueChange={(v) => setTpl({ ...tpl, kind: v })}>
              <SelectTrigger className="bg-[#14171E] border-[#222838] h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="bg-[#14171E] border-[#222838]">
                <SelectItem value="employee">Employees</SelectItem>
                <SelectItem value="sub">Subcontractors</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select></div>
          <div><Label className="text-[10px]">Burden %</Label><Input data-testid="tpl-pct" value={tpl.pct} onChange={(e) => setTpl({ ...tpl, pct: e.target.value })} className="bg-[#14171E] border-[#222838] h-8 text-xs font-mono" /></div>
        </div>
        {allTeam.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {allTeam.map((u) => (
              <label key={u.id} className="flex items-center gap-1 text-xs text-gray-400 cursor-pointer">
                <input type="checkbox" checked={tpl.member_user_ids.includes(u.id)} onChange={() => toggleMember(u.id)} /> {u.name}
              </label>
            ))}
          </div>
        )}
        <Button size="sm" data-testid="tpl-save" onClick={createTemplate} disabled={!tpl.name || !tpl.pct} className="mt-3 bg-sky-600 hover:bg-sky-500 text-black h-8">Add template</Button>
      </div>

      <p className="text-[11px] text-gray-600">
        Labor view (base wage / burdened / both, side by side) is set per job from the job detail — it's a display
        choice and never changes stored numbers. Burden is a costing overlay: journal entries still post base wages.
      </p>
    </div>
  );
}
