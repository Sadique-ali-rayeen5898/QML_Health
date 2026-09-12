import { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2, Eye, Download, History, Loader2 } from "lucide-react";
import { toast } from "sonner";

function downloadJson(data, name) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(rows, name) {
  if (!rows?.length) return;
  const keys = ["patient_id", "age", "glucose", "blood_pressure", "bmi", "cholesterol", "insulin", "heart_rate", "smoke", "diabetes_risk", "cardio_risk", "quantum_confidence", "diabetes_level", "cardio_level"];
  const lines = [keys.join(",")].concat(rows.map((r) => keys.map((k) => (r[k] ?? "")).join(",")));
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function HistoryTab({ setResult, refreshKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/history");
      setItems(data);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [refreshKey]);

  const openRun = async (id) => {
    try {
      const { data } = await api.get(`/history/${id}`);
      setResult(data);
      toast.success("Loaded run into Predictions tab");
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const remove = async (id) => {
    try {
      await api.delete(`/history/${id}`);
      setItems((cur) => cur.filter((x) => x.id !== id));
      toast.success("Removed");
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const exportRun = async (id, fmt) => {
    try {
      const { data } = await api.get(`/history/${id}`);
      if (fmt === "json") downloadJson(data, `${data.filename || "run"}.json`);
      else downloadCsv(data.rows, `${data.filename || "run"}_predictions.csv`);
    } catch (e) { toast.error(formatApiError(e)); }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading history…
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="glass rounded-2xl p-10 text-center">
        <History className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold mb-1">No prediction runs yet</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">Upload a CSV or try the demo dataset to see history here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((it) => (
        <Card key={it.id} data-testid={`history-item-${it.id}`} className="glass rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-sm text-slate-500 dark:text-slate-400 mono">{new Date(it.created_at).toLocaleString()}</div>
            <div className="text-lg font-bold mt-0.5">{it.filename}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span className="mono">{it.summary.total_patients}</span> patients ·
              High diabetes <span className="mono text-amber-600 dark:text-amber-400">{it.summary.high_diabetes_risk}</span> ·
              High cardio <span className="mono text-rose-600 dark:text-rose-400">{it.summary.high_cardio_risk}</span> ·
              Avg confidence <span className="mono">{it.summary.avg_quantum_confidence}%</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button data-testid={`history-view-${it.id}`} size="sm" variant="outline" onClick={() => openRun(it.id)}>
              <Eye className="w-3.5 h-3.5 mr-1.5" /> View
            </Button>
            <Button data-testid={`history-csv-${it.id}`} size="sm" variant="outline" onClick={() => exportRun(it.id, "csv")}>
              <Download className="w-3.5 h-3.5 mr-1.5" /> CSV
            </Button>
            <Button data-testid={`history-json-${it.id}`} size="sm" variant="outline" onClick={() => exportRun(it.id, "json")}>
              <Download className="w-3.5 h-3.5 mr-1.5" /> JSON
            </Button>
            <Button data-testid={`history-delete-${it.id}`} size="sm" variant="outline" className="text-rose-600 hover:text-rose-700" onClick={() => remove(it.id)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
