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
import { Plus, AlertTriangle, ArrowRight, Briefcase, TrendingUp, Camera, History } from "lucide-react";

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

  const [form, setForm] = useState({ customer_name: "", job_type: "installation", description: "", estimated_revenue: "", material: "", labor: "", equipment: "", subcontractor: "", other: "" });
  const [cost, setCost] = useState({ category: "material", description: "", amount: "", hours: "", rate: "", technician_id: "", paid: false, product_id: "", qty: "1" });
  const [co, setCo] = useState({ description: "", revenue_delta: "", cost_delta: "" });
  const [invAmt, setInvAmt] = useState("");

  const load = () => api.get("/jobs").then(setRows).catch(() => setRows([]));
  useEffect(() => {
    load();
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
          {detail && <JobDetail detail={detail} isOwner={isOwner} team={team} advance={advance}
            cost={cost} setCost={setCost} addCost={addCost} co={co} setCo={setCo} addCo={addCo} invAmt={invAmt} setInvAmt={setInvAmt} invoice={invoice} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ForecastPanel({ jobId }) {
  const [fc, setFc] = useState(null);
  const [hist, setHist] = useState(null);
  const [wi, setWi] = useState({});   // category -> remaining $ (what-if sandbox)

  const loadAll = useCallback(() => {
    api.get(`/jobs/${jobId}/forecast`).then(setFc).catch(() => setFc(null));
    api.get(`/jobs/${jobId}/forecast/history`).then(setHist).catch(() => setHist(null));
  }, [jobId]);
  useEffect(() => { setWi({}); loadAll(); }, [loadAll]);

  if (!fc) return null;
  const t = fc.totals;
  const driftCls = (v) => v > 0 ? "text-rose-400" : v < 0 ? "text-emerald-400" : "text-gray-500";

  const applyWhatIf = async () => {
    const remaining = {};
    Object.entries(wi).forEach(([c, v]) => { if (v !== "") remaining[c] = parseFloat(v) || 0; });
    try { setFc(await api.post(`/jobs/${jobId}/forecast/what-if`, { remaining })); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const snapshot = async () => {
    try { await api.post(`/jobs/${jobId}/forecast/snapshot`, {}); toast.success("Forecast snapshot saved"); loadAll(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="mt-3 p-3 rounded-lg bg-[#0F1218] border border-[#222838]" data-testid="forecast-panel">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
          <TrendingUp size={13} className="text-amber-400" /> Baseline vs Forecast
          <span className="normal-case tracking-normal text-gray-600">
            ({fc.baseline.source === "estimate" ? "baseline = original estimate" : "baseline = original job estimate"})
          </span>
        </h4>
        <div className="flex gap-2">
          {fc.what_if && <Button size="sm" variant="outline" className="h-7 border-[#222838] text-xs" data-testid="btn-whatif-reset" onClick={loadAll}>Reset</Button>}
          <Button size="sm" variant="outline" className="h-7 border-[#222838] text-xs" data-testid="btn-snapshot" onClick={snapshot}><Camera size={12} className="mr-1" />Snapshot</Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-2">
        {[["Baseline (original estimate)", money(fc.baseline_total_cents), "text-gray-300"],
          ["Forecast at completion", money(t.forecast_cents), "text-amber-300"],
          ["Drift", `${t.drift_cents > 0 ? "+" : ""}${money(t.drift_cents)}`, driftCls(t.drift_cents)]].map(([l, v, c]) => (
          <div key={l} className="rounded-lg bg-[#14171E] border border-[#222838] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-gray-500">{l}</div>
            <div className={`font-mono text-base mt-0.5 ${c}`}>{v}</div>
          </div>
        ))}
      </div>

      <table className="w-full text-sm" data-testid="table-forecast">
        <thead><tr className="text-[10px] uppercase text-gray-500 border-b border-[#222838]">
          <th className="py-1.5 text-left">Category</th><th className="py-1.5 text-right">Baseline</th>
          <th className="py-1.5 text-right">Actual</th><th className="py-1.5 text-right">Committed</th>
          <th className="py-1.5 text-right">Remaining</th><th className="py-1.5 text-right">Forecast</th>
          <th className="py-1.5 text-right">Drift</th></tr></thead>
        <tbody>
          {fc.rows.map((r) => (
            <tr key={r.category} className="border-b border-[#171c26]">
              <td className="py-1.5 capitalize text-gray-300">{r.category}</td>
              <td className="py-1.5 text-right font-mono text-gray-500">{money(r.baseline_cents)}</td>
              <td className="py-1.5 text-right font-mono text-gray-200">{money(r.actual_cents)}</td>
              <td className="py-1.5 text-right font-mono text-gray-400">{fc.committed_enabled ? money(r.committed_cents) : "—"}</td>
              <td className="py-1.5 text-right">
                <Input data-testid={`whatif-${r.category}`} value={wi[r.category] ?? (r.remaining_cents / 100).toFixed(2)}
                  onChange={(e) => setWi({ ...wi, [r.category]: e.target.value })}
                  className="bg-[#14171E] border-[#222838] h-7 text-xs font-mono text-right w-24 ml-auto" />
              </td>
              <td className="py-1.5 text-right font-mono text-amber-200">{money(r.forecast_cents)}</td>
              <td className={`py-1.5 text-right font-mono ${driftCls(r.drift_cents)}`}>{r.drift_cents > 0 ? "+" : ""}{money(r.drift_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-2 mt-2">
        <Button size="sm" className="bg-amber-600 hover:bg-amber-500 text-black h-7 text-xs" data-testid="btn-whatif-apply" onClick={applyWhatIf}>Preview what-if</Button>
        <span className="text-[11px] text-gray-600">Edit any Remaining figure and preview — nothing is saved unless you log the real cost.</span>
        {!fc.committed_enabled && <span className="text-[11px] text-gray-600 ml-auto">Committed costs are off for this shop.</span>}
      </div>

      {fc.drift_drivers.length > 0 && (
        <div className="mt-2 text-xs" data-testid="drift-drivers">
          <span className="text-gray-500 uppercase tracking-wider text-[10px]">What's driving the drift: </span>
          {fc.drift_drivers.map((d, i) => (
            <span key={d.category} className="text-gray-300 capitalize">{i > 0 ? " • " : ""}{d.category} <span className={`font-mono ${driftCls(d.drift_cents)}`}>{d.drift_cents > 0 ? "+" : ""}{money(d.drift_cents)}</span></span>
          ))}
        </div>
      )}

      {fc.phases.length > 0 && (
        <div className="mt-2 text-xs text-gray-400" data-testid="forecast-phases">
          {fc.phases.map((p) => (
            <div key={p.phase_id} className="flex justify-between border-b border-[#171c26] py-1">
              <span>{p.name}</span>
              <span className="font-mono">baseline {money(p.baseline_cents)} → forecast {money(p.forecast_cents)}</span>
            </div>
          ))}
        </div>
      )}

      {hist && hist.snapshots.length > 0 && (
        <div className="mt-2" data-testid="forecast-history">
          <div className="text-[10px] uppercase tracking-wider text-gray-500 flex items-center gap-1 mb-1"><History size={11} /> Budget evolution</div>
          <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-gray-400">
            <span className="text-gray-300">Baseline {money(hist.baseline_total_cents)}</span>
            {hist.snapshots.map((s) => (
              <span key={s.id}> → <span className="text-amber-200">{money(s.forecast_total_cents)}</span> <span className="text-gray-600">({s.reason})</span></span>
            ))}
            {hist.final_actual_cents !== null && <span> → <span className="text-emerald-300">final actual {money(hist.final_actual_cents)}</span></span>}
          </div>
        </div>
      )}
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
      {detail.budget_adjustment?.accepted && (
        <div className="text-[11px] text-amber-300/80 -mt-1 mb-1" data-testid="budget-adjustment-note">
          Working budget uses your history-adjusted figures (accepted {String(detail.budget_adjustment.accepted_at || "").slice(0, 10)}) — the baseline above stays the original estimate.
        </div>
      )}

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

      {/* Baseline vs forecast (job-costing #10) */}
      <ForecastPanel jobId={detail.id} />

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
