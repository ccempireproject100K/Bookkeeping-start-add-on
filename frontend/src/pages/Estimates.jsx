import { useEffect, useState } from "react";
import { api, errMsg } from "@/lib/api";
import { money, fmtDate } from "@/lib/format";
import { PageHeader, Card, Loading } from "@/components/Page";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, FilePlus, ArrowRightLeft, RefreshCw, Briefcase, Lightbulb } from "lucide-react";

const COST_CATS = ["material", "labor", "equipment", "subcontractor", "other"];

const STATUS_CLS = {
  draft: "bg-gray-500/10 text-gray-400 border-gray-500/20",
  sent: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  accepted: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  converted: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  declined: "bg-rose-500/10 text-rose-400 border-rose-500/20",
};

export default function Estimates() {
  const { user } = useAuth();
  const canManage = user?.role === "owner";
  const [estimates, setEstimates] = useState([]);
  const [recurring, setRecurring] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [client, setClient] = useState("");
  const [tax, setTax] = useState("");
  const [lines, setLines] = useState([{ name: "", revenue_code: "4300", amount: "" }]);
  const [jobPrompt, setJobPrompt] = useState(null);   // {est, suggestion} — feature B
  const [recForm, setRecForm] = useState({ client_name: "", frequency: "monthly", lines: [{ name: "", revenue_code: "4300", amount: "" }] });

  const load = () => Promise.all([
    api.get("/estimates").then(setEstimates).catch(() => {}),
    api.get("/estimates/recurring/list").then(setRecurring).catch(() => {}),
  ]).then(() => setLoaded(true));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try { await api.post("/estimates", { client_name: client, tax: parseFloat(tax) || 0, lines: lines.filter((l) => l.name && l.amount).map((l) => ({ kind: "service", name: l.name, revenue_code: l.revenue_code, amount: parseFloat(l.amount) || 0, category: l.cost_amount ? (l.category || "other") : null, cost_amount: l.cost_amount ? parseFloat(l.cost_amount) : null, phase: l.phase || null })) }); toast.success("Estimate created"); setOpen(false); setClient(""); setTax(""); setLines([{ name: "", revenue_code: "4300", amount: "" }]); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const convertToJob = async (est, applySuggestion) => {
    try { const job = await api.post(`/estimates/${est.id}/convert-to-job`, { apply_suggestion: !!applySuggestion }); toast.success(`Job ${job.job_number} created with its budget from this estimate`); setJobPrompt(null); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const startCreateJob = async (est) => {
    try {
      const sugg = await api.get(`/estimates/${est.id}/budget-suggestion`);
      if (sugg.available) setJobPrompt({ est, suggestion: sugg });
      else convertToJob(est, false);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const setStatus = async (id, status) => { try { await api.patch(`/estimates/${id}`, { status }); load(); } catch (e) { toast.error(errMsg(e)); } };
  const convert = async (id) => { try { await api.post(`/estimates/${id}/convert`); toast.success("Converted to invoice"); load(); } catch (e) { toast.error(errMsg(e)); } };
  const createRecurring = async () => {
    try { await api.post("/estimates/recurring", { client_name: recForm.client_name, frequency: recForm.frequency, tax: 0, lines: recForm.lines.filter((l) => l.name && l.amount).map((l) => ({ kind: "service", name: l.name, revenue_code: l.revenue_code, amount: parseFloat(l.amount) || 0 })) }); toast.success("Recurring template created"); setRecOpen(false); setRecForm({ client_name: "", frequency: "monthly", lines: [{ name: "", revenue_code: "4300", amount: "" }] }); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const generate = async (id) => { try { await api.post(`/estimates/recurring/${id}/generate`); toast.success("Invoice generated"); load(); } catch (e) { toast.error(errMsg(e)); } };

  if (!loaded) return <Loading />;

  return (
    <div className="animate-rise">
      <PageHeader title="Estimates & Recurring" subtitle="Quotes, estimate→invoice conversion & recurring invoices" testid="estimates-page" />
      <Tabs defaultValue="estimates">
        <TabsList className="bg-[#14171E] border border-[#222838]">
          <TabsTrigger value="estimates" data-testid="tab-estimates">Estimates</TabsTrigger>
          <TabsTrigger value="recurring" data-testid="tab-recurring">Recurring Invoices</TabsTrigger>
        </TabsList>

        <TabsContent value="estimates" className="mt-4">
          {canManage && <div className="mb-3 flex justify-end"><Button data-testid="btn-new-estimate" onClick={() => setOpen(true)} className="bg-amber-600 hover:bg-amber-500 text-black font-semibold"><Plus size={16} className="mr-1" />New Estimate</Button></div>}
          <Card className="p-0 overflow-hidden">
            <table className="w-full text-sm" data-testid="table-estimates">
              <thead><tr className="text-xs uppercase tracking-wider text-gray-500 border-b border-[#222838]">
                <th className="px-4 py-3 text-left font-medium">Number</th><th className="px-4 py-3 text-left font-medium">Client</th>
                <th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 text-left font-medium">Status</th>
                {canManage && <th className="px-4 py-3 text-right font-medium">Actions</th>}</tr></thead>
              <tbody>
                {estimates.map((e) => (
                  <tr key={e.id} className="border-b border-[#171c26] hover:bg-[#161b25]">
                    <td className="px-4 py-3 font-mono text-amber-400">{e.number}</td>
                    <td className="px-4 py-3 text-gray-100">{e.client_name}</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-200">{money(e.total_cents)}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs border capitalize ${STATUS_CLS[e.status] || ""}`}>{e.status}</span></td>
                    {canManage && <td className="px-4 py-3 text-right space-x-2">
                      {e.status === "draft" && <Button size="sm" variant="outline" className="h-7 border-[#222838]" data-testid={`send-${e.id}`} onClick={() => setStatus(e.id, "sent")}>Mark Sent</Button>}
                      {(e.status === "draft" || e.status === "sent") && <Button size="sm" variant="outline" className="h-7 border-[#222838]" onClick={() => setStatus(e.id, "accepted")}>Accept</Button>}
                      {e.status !== "converted" && e.status !== "declined" && <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-500 text-black" data-testid={`convert-${e.id}`} onClick={() => convert(e.id)}><ArrowRightLeft size={13} className="mr-1" />Convert</Button>}
                      {!e.job_id && e.status !== "declined" && <Button size="sm" variant="outline" className="h-7 border-[#222838]" data-testid={`create-job-${e.id}`} onClick={() => startCreateJob(e)}><Briefcase size={13} className="mr-1" />Create Job</Button>}
                      {e.job_id && <span className="text-[11px] text-gray-500 font-mono">{e.job_number || "job created"}</span>}
                    </td>}
                  </tr>
                ))}
                {estimates.length === 0 && <tr><td colSpan={canManage ? 5 : 4} className="px-5 py-12 text-center text-gray-500">No estimates yet.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="recurring" className="mt-4">
          {canManage && <div className="mb-3 flex justify-end"><Button data-testid="btn-new-recurring" onClick={() => setRecOpen(true)} className="bg-amber-600 hover:bg-amber-500 text-black font-semibold"><Plus size={16} className="mr-1" />New Template</Button></div>}
          <Card className="p-0 overflow-hidden">
            <table className="w-full text-sm" data-testid="table-recurring">
              <thead><tr className="text-xs uppercase tracking-wider text-gray-500 border-b border-[#222838]">
                <th className="px-4 py-3 text-left font-medium">Client</th><th className="px-4 py-3 text-left font-medium">Frequency</th>
                <th className="px-4 py-3 text-left font-medium">Last Generated</th><th className="px-4 py-3 text-right font-medium">Count</th>
                {canManage && <th className="px-4 py-3 text-right font-medium">Action</th>}</tr></thead>
              <tbody>
                {recurring.map((r) => (
                  <tr key={r.id} className="border-b border-[#171c26]">
                    <td className="px-4 py-3 text-gray-100">{r.client_name}</td><td className="px-4 py-3 text-gray-400 capitalize">{r.frequency}</td>
                    <td className="px-4 py-3 text-gray-400">{r.last_generated ? fmtDate(r.last_generated) : "—"}</td>
                    <td className="px-4 py-3 text-right text-gray-300">{r.generated_count}</td>
                    {canManage && <td className="px-4 py-3 text-right"><Button size="sm" className="h-7 bg-amber-600 hover:bg-amber-500 text-black" data-testid={`generate-${r.id}`} onClick={() => generate(r.id)}><RefreshCw size={13} className="mr-1" />Generate</Button></td>}
                  </tr>
                ))}
                {recurring.length === 0 && <tr><td colSpan={canManage ? 5 : 4} className="px-5 py-12 text-center text-gray-500">No recurring templates.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-lg">
          <DialogHeader><DialogTitle>New Estimate</DialogTitle></DialogHeader>
          <div><Label className="text-xs">Client</Label><Input data-testid="est-client" value={client} onChange={(e) => setClient(e.target.value)} className="bg-[#0F1218] border-[#222838]" /></div>
          <div className="space-y-2"><Label className="text-xs">Line items</Label>
            {lines.map((l, i) => (
              <div key={i} className="space-y-1">
                <div className="flex gap-2 items-center">
                  <Input placeholder="Description" value={l.name} onChange={(e) => { const c = [...lines]; c[i].name = e.target.value; setLines(c); }} className="bg-[#0F1218] border-[#222838] flex-1" data-testid={`est-line-name-${i}`} />
                  <Input placeholder="0.00" value={l.amount} onChange={(e) => { const c = [...lines]; c[i].amount = e.target.value; setLines(c); }} className="bg-[#0F1218] border-[#222838] w-28 font-mono text-right" data-testid={`est-line-amount-${i}`} />
                  {lines.length > 1 && <button onClick={() => setLines(lines.filter((_, x) => x !== i))} className="text-gray-600 hover:text-rose-400"><Trash2 size={14} /></button>}
                </div>
                <div className="flex gap-2 items-center pl-1">
                  <span className="text-[10px] text-gray-600 w-14">est. cost</span>
                  <Input placeholder="cost $" value={l.cost_amount || ""} onChange={(e) => { const c = [...lines]; c[i].cost_amount = e.target.value; setLines(c); }} className="bg-[#0F1218] border-[#222838] w-24 h-7 text-xs font-mono text-right" data-testid={`est-line-cost-${i}`} />
                  <select value={l.category || "other"} onChange={(e) => { const c = [...lines]; c[i].category = e.target.value; setLines(c); }} className="bg-[#0F1218] border border-[#222838] rounded h-7 text-xs capitalize px-1" data-testid={`est-line-cat-${i}`}>
                    {COST_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <Input placeholder="phase (optional)" value={l.phase || ""} onChange={(e) => { const c = [...lines]; c[i].phase = e.target.value; setLines(c); }} className="bg-[#0F1218] border-[#222838] flex-1 h-7 text-xs" data-testid={`est-line-phase-${i}`} />
                </div>
              </div>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setLines([...lines, { name: "", revenue_code: "4300", amount: "" }])} className="text-amber-400 hover:bg-amber-500/10"><FilePlus size={14} className="mr-1" />Add line</Button>
          </div>
          <div><Label className="text-xs">Tax ($)</Label><Input data-testid="est-tax" value={tax} onChange={(e) => setTax(e.target.value)} className="bg-[#0F1218] border-[#222838] w-32 font-mono" /></div>
          <DialogFooter><Button data-testid="est-save" onClick={create} className="bg-amber-600 hover:bg-amber-500 text-black">Create Estimate</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History-smart suggestion (job-costing #10, feature B) */}
      <Dialog open={!!jobPrompt} onOpenChange={(o) => !o && setJobPrompt(null)}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Lightbulb size={17} className="text-amber-400" />Your history suggests a budget tweak</DialogTitle></DialogHeader>
          {jobPrompt && (
            <div className="space-y-2 text-sm" data-testid="suggestion-card">
              <p className="text-gray-400">From your own completed jobs — the estimate itself stays untouched either way; the baseline on the job is always the original estimate.</p>
              {Object.entries(jobPrompt.suggestion.per_category).map(([cat, s]) => (
                <div key={cat} className="flex items-center justify-between rounded-lg bg-[#0F1218] border border-[#222838] px-3 py-2">
                  <span className="capitalize text-gray-200">{cat}</span>
                  <span className="text-xs text-gray-400">usually lands <span className={s.avg_variance_pct > 0 ? "text-rose-400" : "text-emerald-400"}>{s.avg_variance_pct > 0 ? "+" : ""}{s.avg_variance_pct}%</span> vs estimate · {s.jobs} jobs</span>
                  <span className="font-mono text-gray-500 line-through">{money(s.estimate_cents)}</span>
                  <span className="font-mono text-amber-300">{money(s.suggested_cents)}</span>
                </div>
              ))}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" className="border-[#222838]" data-testid="suggestion-keep" onClick={() => jobPrompt && convertToJob(jobPrompt.est, false)}>Use estimate as-is</Button>
            <Button className="bg-amber-600 hover:bg-amber-500 text-black" data-testid="suggestion-accept" onClick={() => jobPrompt && convertToJob(jobPrompt.est, true)}>Use suggested budget</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={recOpen} onOpenChange={setRecOpen}>
        <DialogContent className="bg-[#14171E] border-[#222838] max-w-lg">
          <DialogHeader><DialogTitle>New Recurring Invoice</DialogTitle></DialogHeader>
          <div><Label className="text-xs">Client</Label><Input data-testid="rec-client" value={recForm.client_name} onChange={(e) => setRecForm({ ...recForm, client_name: e.target.value })} className="bg-[#0F1218] border-[#222838]" /></div>
          <div className="space-y-2"><Label className="text-xs">Line items</Label>
            {recForm.lines.map((l, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input placeholder="Description" value={l.name} onChange={(e) => { const c = [...recForm.lines]; c[i].name = e.target.value; setRecForm({ ...recForm, lines: c }); }} className="bg-[#0F1218] border-[#222838] flex-1" data-testid={`recinv-name-${i}`} />
                <Input placeholder="0.00" value={l.amount} onChange={(e) => { const c = [...recForm.lines]; c[i].amount = e.target.value; setRecForm({ ...recForm, lines: c }); }} className="bg-[#0F1218] border-[#222838] w-28 font-mono text-right" data-testid={`recinv-amount-${i}`} />
              </div>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setRecForm({ ...recForm, lines: [...recForm.lines, { name: "", revenue_code: "4300", amount: "" }] })} className="text-amber-400 hover:bg-amber-500/10"><FilePlus size={14} className="mr-1" />Add line</Button>
          </div>
          <DialogFooter><Button data-testid="rec-save" onClick={createRecurring} className="bg-amber-600 hover:bg-amber-500 text-black">Create Template</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
