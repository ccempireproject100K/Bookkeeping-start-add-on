import { useCallback, useEffect, useState } from "react";
import { api, errMsg } from "@/lib/api";
import { PageHeader, Card } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { Activity, Clock, RefreshCw } from "lucide-react";

// ActivityWatch (adopted 2026-11-17 for bookkeeping): a status + summary
// surface over the user's own local ActivityWatch server, proxied by
// GET /activitywatch/*. Everything degrades honestly — the integration
// being off, or the local server not running, each render their own
// plain-language state. No activity is ever shown that ActivityWatch
// itself did not report. Mirrors the AI Office ActivityWatch page,
// adapted to this tree's flat pages/ layout and api/Page helpers.

const STATE_CLS = {
  connected: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  not_configured: "bg-gray-500/10 text-gray-400 border-gray-500/20",
  unavailable: "bg-amber-500/10 text-amber-400 border-amber-500/20"
};
const STATE_LABEL = {
  connected: "Connected",
  not_configured: "Not configured",
  unavailable: "Unavailable"
};

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export default function ActivityWatch() {
  const { t } = useTranslation();
  const [status, setStatus] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await api.get("/activitywatch/status");
      setStatus(s);
      if (s?.state === "connected") {
        try {
          const r = await api.get("/activitywatch/summary");
          setSummary(r);
        } catch (e) {
          if (e?.response?.status !== 503) toast.error(errMsg(e));
          setSummary(null);
        }
      } else {
        setSummary(null);
      }
    } catch (e) {
      toast.error(errMsg(e));
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const state = status?.state || "unavailable";

  return (
    <div className="animate-rise" data-testid="activitywatch-page">
      <PageHeader
        title={t("activityWatch.title", "ActivityWatch")}
        subtitle={t("activityWatch.subtitle", "See where computer time actually goes, from your own local ActivityWatch server")}
        testid="activitywatch-header"
      >
        <Button variant="outline" onClick={load} disabled={loading} data-testid="activitywatch-refresh">
          <RefreshCw size={16} className="me-1" /> {t("activityWatch.refresh", "Refresh")}
        </Button>
      </PageHeader>

      <Card className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Activity size={18} className="text-gray-300" />
          <span className="text-sm font-medium text-gray-100">{t("activityWatch.connection", "Connection")}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs border capitalize ${STATE_CLS[state] || STATE_CLS.unavailable}`}>
            {t(`activityWatch.state_${state}`, STATE_LABEL[state] || STATE_LABEL.unavailable)}
          </span>
        </div>

        {status?.base_url && (
          <p className="text-sm text-gray-500">
            {t("activityWatch.server", "Server")}: {status.base_url}
            {status.info?.version ? ` · ActivityWatch ${status.info.version}` : ""}
            {status.info?.hostname ? ` · ${status.info.hostname}` : ""}
          </p>
        )}

        {state === "not_configured" && (
          <p className="text-sm text-gray-500 mt-2" data-testid="activitywatch-not-configured">
            {t("activityWatch.not_configured", "ActivityWatch is not switched on for this workspace yet. When it is enabled on the server, this page shows the activity your own ActivityWatch has recorded — nothing is tracked or invented here in the meantime.")}
          </p>
        )}
        {state === "unavailable" && status && (
          <p className="text-sm text-gray-500 mt-2" data-testid="activitywatch-unavailable">
            {t("activityWatch.unavailable", "ActivityWatch is enabled, but its local server did not answer. It may not be installed or running on the machine yet — no activity is shown until it responds.")}
            {status?.detail ? ` (${status.detail})` : ""}
          </p>
        )}
      </Card>

      {state === "connected" && summary && (
        <Card data-testid="activitywatch-summary">
          <div className="flex items-center gap-2 mb-3">
            <Clock size={18} className="text-gray-300" />
            <span className="text-sm font-medium text-gray-100">{t("activityWatch.tracked", "Tracked time")}</span>
            <span className="px-2 py-0.5 rounded-full text-xs border bg-amber-500/10 text-amber-400 border-amber-500/20 font-mono">
              {formatDuration(summary.total_seconds)}
            </span>
          </div>
          {summary.buckets?.length === 0 ? (
            <p className="text-sm text-gray-500">
              {t("activityWatch.no_buckets", "ActivityWatch answered, but it has no watcher buckets yet — nothing has been recorded.")}
            </p>
          ) : (
            <ul className="divide-y divide-[#171c26]">
              {summary.buckets.map((b) => (
                <li key={b.bucket_id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-mono text-gray-300">{b.bucket_id}</span>
                  <span className="text-gray-500">
                    {b.event_count} {t("activityWatch.events", "events")} · {formatDuration(b.total_seconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
