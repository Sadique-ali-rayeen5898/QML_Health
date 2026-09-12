import { useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { UserPlus, Loader2, Sparkles, Download } from "lucide-react";
import { toast } from "sonner";

const FIELDS = [
  { key: "patient_id", label: "Patient ID (optional)", type: "text", placeholder: "Auto-generated if empty", unit: "" },
  { key: "age", label: "Age", type: "number", placeholder: "18–90", unit: "yrs" },
  { key: "glucose", label: "Glucose", type: "number", placeholder: "60–250", unit: "mg/dL" },
  { key: "blood_pressure", label: "Blood pressure", type: "number", placeholder: "60–200", unit: "mmHg" },
  { key: "bmi", label: "BMI", type: "number", placeholder: "15–45", unit: "" },
  { key: "cholesterol", label: "Cholesterol", type: "number", placeholder: "120–320", unit: "mg/dL" },
  { key: "insulin", label: "Insulin", type: "number", placeholder: "0–300", unit: "μU/mL" },
  { key: "heart_rate", label: "Heart rate", type: "number", placeholder: "40–140", unit: "bpm" },
];

const EMPTY = FIELDS.reduce((a, f) => ({ ...a, [f.key]: "" }), { smoke: false });

function toCsv(rows) {
  const keys = ["patient_id", "age", "glucose", "blood_pressure", "bmi", "cholesterol", "insulin", "heart_rate", "smoke", "diabetes_risk", "cardio_risk", "quantum_confidence", "diabetes_level", "cardio_level"];
  const lines = [keys.join(",")].concat(
    rows.map((r) => keys.map((k) => (r[k] == null ? "" : r[k])).join(","))
  );
  return lines.join("\n");
}

function downloadCsv(rows, filename) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "updated_predictions.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function ManualEntrySection({ result, setResult }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const handleChange = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const payload = { run_id: result?.id || null };
    for (const f of FIELDS) {
      const v = form[f.key];
      if (f.type === "number") payload[f.key] = v === "" ? null : Number(v);
      else payload[f.key] = v === "" ? null : v;
    }
    payload.smoke = form.smoke ? 1 : 0;

    try {
      const { data } = await api.post("/predict/manual", payload);
      setResult(data);
      toast.success(`Added ${data.added_row.patient_id} — D ${data.added_row.diabetes_risk}% · C ${data.added_row.cardio_risk}%`);
      setForm(EMPTY);
      setOpen(false);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="glass rounded-2xl p-6 mt-6" data-testid="manual-entry-section">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-sky-500/10 flex items-center justify-center">
            <UserPlus className="w-5 h-5 text-cyan-700 dark:text-cyan-300" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Add a patient manually</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Missing a row in the CSV? Enter the metrics and we'll score them with the 4-qubit VQC and update your report.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {result && (
            <Button
              data-testid="download-updated-csv-btn"
              variant="outline"
              size="sm"
              onClick={() => downloadCsv(result.rows, (result.filename || "predictions").replace(/\.csv$/i, "") + "_updated.csv")}
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> Download updated CSV
            </Button>
          )}
          <Button
            data-testid="manual-entry-toggle-btn"
            size="sm"
            className="bg-cyan-700 hover:bg-cyan-800 text-white"
            onClick={() => setOpen((o) => !o)}
          >
            <UserPlus className="w-3.5 h-3.5 mr-1.5" />
            {open ? "Close form" : "Add patient"}
          </Button>
        </div>
      </div>

      {open && (
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 fade-up">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <Label htmlFor={`m-${f.key}`} className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {f.label} {f.unit && <span className="text-slate-400 font-normal ml-0.5">({f.unit})</span>}
              </Label>
              <Input
                id={`m-${f.key}`}
                data-testid={`manual-${f.key}-input`}
                type={f.type}
                inputMode={f.type === "number" ? "decimal" : "text"}
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => handleChange(f.key, e.target.value)}
                className="mt-1.5"
                step="any"
              />
            </div>
          ))}
          <div className="flex flex-col justify-center gap-2 sm:col-span-2 lg:col-span-2">
            <Label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Smoker?</Label>
            <div className="flex items-center gap-3 mt-1.5">
              <Switch
                id="m-smoke"
                data-testid="manual-smoke-switch"
                checked={form.smoke}
                onCheckedChange={(v) => handleChange("smoke", v)}
              />
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {form.smoke ? "Yes — smoker" : "No — non-smoker"}
              </span>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setForm(EMPTY)}
              data-testid="manual-reset-btn"
            >
              Reset
            </Button>
            <Button
              type="submit"
              data-testid="manual-submit-btn"
              disabled={busy}
              className="bg-cyan-700 hover:bg-cyan-800 text-white"
            >
              {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5" />}
              Score &amp; add to report
            </Button>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 text-[11px] text-slate-500 dark:text-slate-400">
            Any field can be left blank — the model will use a neutral value (0.5 encoding) for that qubit input.
          </div>
        </form>
      )}
    </Card>
  );
}
