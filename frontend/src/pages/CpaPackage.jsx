import { useEffect, useState } from "react";
import { api, errMsg, downloadCsv } from "@/lib/api";
import { PageHeader, Card, Loading } from "@/components/Page";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Package, CheckCircle2, XCircle, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
export default function CpaPackage() {
  const {
    t
  } = useTranslation();
  const {
    user
  } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [year, setYear] = useState("2026");
  const [check, setCheck] = useState(null);
  useEffect(() => {
    let current = true;
    api.get(`/cpa/checklist?year=${year}`).then(result => {
      if (current) setCheck(result);
    }).catch(() => { if (current) setCheck(null); });
    setLoaded(true);
    return () => { current = false; };
  }, [year]);
  const download = async () => {
    try {
      await downloadCsv(`/cpa/v2/package.zip?year=${year}`, `cpa-package-${year}.zip`);
      toast.success(t("cpapackage.cpaPackageDownloading"));
    } catch (e) {
      toast.error(e.response?.status === 404
        ? "CPA export unavailable during this update. Refresh the page and try again."
        : errMsg(e));
    }
  };
  if (!loaded) return <Loading />;
  const checklist = check?.year === year ? check : null;
  return <div className="space-y-6">
      <PageHeader title={t("cpapackage.cpaPackage")} subtitle="One click — everything your tax preparer needs, organized.">
          <Select value={year} onValueChange={setYear}><SelectTrigger aria-label="Calendar year" className="w-28 bg-[#0F1218] border-[#222838]"><SelectValue /></SelectTrigger>
            <SelectContent>{["2024", "2025", "2026", "2027"].map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent></Select>
          <Button onClick={download} data-testid="cpa-download"><Download size={14} className="me-1" />{t("cpapackage.downloadPackage")}</Button>
      </PageHeader>
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          {!checklist ? <span>Checklist unavailable or loading for {year}</span> : checklist.ready ? <span className="inline-flex items-center gap-1 text-sm text-emerald-400"><CheckCircle2 size={16} /> {t("cpapackage.readyToSend")}</span> : <span className="inline-flex items-center gap-1 text-sm text-amber-400"><XCircle size={16} /> {t("cpapackage.aFewThingsToTidyFirst")}</span>}
        </div>
        <div className="space-y-2">
          {(checklist?.items || []).map((it, i) => <div key={i} className="flex items-center justify-between py-2 border-b border-[#1a2030] text-sm">
              <span className="flex items-center gap-2">
                {it.ok ? <CheckCircle2 size={15} className="text-emerald-400" /> : <XCircle size={15} className="text-amber-400" />}
                {it.label}</span>
              <span className="text-xs text-gray-500">{it.detail}</span>
            </div>)}
        </div>
      </Card>
      <Card className="p-5">
        <div className="text-sm font-medium mb-2 flex items-center gap-2"><Package size={15} /> {t("cpapackage.whatSInsideTheZIP")}</div>
        <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
          <li>{t("cpapackage.profitLossBalanceSheetTrialBalance")}</li>
          <li>{t("cpapackage.generalLedgerEveryPostedLineChronological")}</li>
          <li>{t("cpapackage.chartOfAccountsExpensesInvoices")}</li>
          <li>{t("cpapackage.mileageLogWithIRSRatesApplied")}</li>
          <li>{t("cpapackage.ContractorSummaryWithW9")}</li>
          <li>{t("cpapackage.readmeForYourPreparer")}</li>
        </ul>
      </Card>
    </div>;
}
