import { useRef, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { UploadCloud, FileText, Sparkles, Loader2, Users, Activity, HeartPulse, ClipboardCheck, Stethoscope, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

const EDITABLE_FIELDS = [
  { key: "patient_id", label: "Patient ID", type: "text" },
  { key: "age", label: "Age (yrs)", type: "number" },
  { key: "glucose", label: "Glucose (mg/dL)", type: "number" },
  { key: "blood_pressure", label: "BP (mmHg)", type: "number" },
  { key: "bmi", label: "BMI", type: "number" },
  { key: "cholesterol", label: "Cholesterol (mg/dL)", type: "number" },
  { key: "insulin", label: "Insulin (μU/mL)", type: "number" },
  { key: "heart_rate", label: "Heart rate (bpm)", type: "number" },
];

function levelBadge(level) {
  const cls =
    level === "High" ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" :
    level === "Moderate" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" :
    "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
  return <Badge variant="outline" className={`${cls} font-semibold`}>{level}</Badge>;
}

function MetricCard({ icon: Icon, label, value, tone = "cyan", suffix }) {
  const toneMap = {
    cyan:    "from-cyan-500/20 to-cyan-500/5 text-cyan-700 dark:text-cyan-300",
    sky:     "from-sky-500/20 to-sky-500/5 text-sky-600 dark:text-sky-400",
    rose:    "from-rose-500/20 to-rose-500/5 text-rose-600 dark:text-rose-400",
    amber:   "from-amber-500/20 to-amber-500/5 text-amber-600 dark:text-amber-400",
    emerald: "from-emerald-500/20 to-emerald-500/5 text-emerald-600 dark:text-emerald-400",
  };
  return (
    <div className="glass rounded-2xl p-5 relative overflow-hidden">
      <div className={`absolute -top-6 -right-6 w-24 h-24 rounded-full bg-gradient-to-br ${toneMap[tone]} blur-xl opacity-60`} />
      <div className="relative flex items-start justify-between mb-2">
        <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${toneMap[tone]} flex items-center justify-center`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="text-3xl font-extrabold tracking-tight number-mono">{value}<span className="text-lg text-slate-400 ml-0.5">{suffix}</span></div>
      <div className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-1 font-semibold">{label}</div>
    </div>
  );
}

export default function PredictionsTab({ result, setResult }) {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editRow, setEditRow] = useState(null);      // row object to edit
  const [editForm, setEditForm] = useState({});
  const [editBusy, setEditBusy] = useState(false);
  const [deleteRow, setDeleteRow] = useState(null);  // row object pending delete
  const [deleteBusy, setDeleteBusy] = useState(false);
  const inputRef = useRef(null);

  const openEdit = (row) => {
    setEditRow(row);
    setEditForm({
      patient_id: row.patient_id ?? "",
      age: row.age ?? "",
      glucose: row.glucose ?? "",
      blood_pressure: row.blood_pressure ?? "",
      bmi: row.bmi ?? "",
      cholesterol: row.cholesterol ?? "",
      insulin: row.insulin ?? "",
      heart_rate: row.heart_rate ?? "",
      smoke: (row.smoke ?? 0) > 0,
    });
  };

  const saveEdit = async () => {
    if (!editRow || !result?.id) return;
    setEditBusy(true);
    const payload = { smoke: editForm.smoke ? 1 : 0 };
    for (const f of EDITABLE_FIELDS) {
      const v = editForm[f.key];
      if (v === "" || v == null) continue;
      payload[f.key] = f.type === "number" ? Number(v) : v;
    }
    try {
      const { data } = await api.patch(`/predict/${result.id}/rows/${encodeURIComponent(editRow.patient_id)}`, payload);
      setResult(data);
      toast.success(`Updated ${data.updated_row.patient_id} — D ${data.updated_row.diabetes_risk}% · C ${data.updated_row.cardio_risk}%`);
      setEditRow(null);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteRow || !result?.id) return;
    setDeleteBusy(true);
    try {
      const { data } = await api.delete(`/predict/${result.id}/rows/${encodeURIComponent(deleteRow.patient_id)}`);
      setResult(data);
      toast.success(`Removed ${deleteRow.patient_id}`);
      setDeleteRow(null);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please upload a .csv file");
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const { data } = await api.post("/predict/csv", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data);
      toast.success(`Predicted ${data.summary.total_patients} rows via 4-qubit simulator`);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setUploading(false);
    }
  };

  const loadSample = async () => {
    setUploading(true);
    try {
      const { data } = await api.post("/predict/sample");
      setResult(data);
      toast.success("Loaded demo dataset");
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload card */}
      <Card
        data-testid="csv-upload-dropzone"
        onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragActive(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`glass rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${dragActive ? "dropzone-active" : "border-slate-300 dark:border-slate-700 hover:border-cyan-500"}`}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef} type="file" accept=".csv" className="hidden"
          data-testid="csv-file-input"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-500/10 flex items-center justify-center mb-4">
          <UploadCloud className="w-7 h-7 text-cyan-700 dark:text-cyan-300" />
        </div>
        <h3 className="text-xl font-bold mb-1">Drop your patient CSV here</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          Expected columns: <span className="mono">age, glucose, blood_pressure, bmi, cholesterol, insulin, heart_rate, smoke</span>
        </p>
        <div className="flex justify-center gap-2 flex-wrap">
          <Button
            data-testid="csv-browse-btn"
            variant="outline"
            onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
          >
            <FileText className="w-4 h-4 mr-1.5" /> Browse file
          </Button>
          <Button
            data-testid="sample-data-btn"
            className="bg-cyan-700 hover:bg-cyan-800 text-white"
            onClick={(e) => { e.stopPropagation(); loadSample(); }}
            disabled={uploading}
          >
            {uploading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5" />}
            Try demo dataset
          </Button>
        </div>
      </Card>

      {!result && (
        <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-10 flex flex-col items-center gap-2">
          <Stethoscope className="w-6 h-6 text-cyan-600/60" />
          Upload a patient CSV or load the demo to see per-row risk screening.
        </div>
      )}

      {result && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard icon={Users} label="Patients scanned" value={result.summary.total_patients} tone="cyan" />
            <MetricCard icon={Activity} label="High diabetes risk" value={result.summary.high_diabetes_risk} tone="amber" />
            <MetricCard icon={HeartPulse} label="High cardio risk" value={result.summary.high_cardio_risk} tone="rose" />
            <MetricCard icon={ClipboardCheck} label="Avg quantum confidence" value={result.summary.avg_quantum_confidence} suffix="%" tone="emerald" />
          </div>

          <Card className="glass rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Per-row predictions</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">From <span className="mono">{result.filename}</span> · showing first 100 rows</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table data-testid="predictions-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead>
                    <TableHead className="text-right">Age</TableHead>
                    <TableHead className="text-right">Glucose</TableHead>
                    <TableHead className="text-right">BP</TableHead>
                    <TableHead className="text-right">BMI</TableHead>
                    <TableHead className="text-right">Diabetes Risk</TableHead>
                    <TableHead className="text-right">Cardio Risk</TableHead>
                    <TableHead className="text-right">Confidence</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.slice(0, 100).map((r, i) => (
                    <TableRow key={r.patient_id + i} className="row-in" style={{ animationDelay: `${Math.min(i, 20) * 30}ms` }} data-testid={`row-${r.patient_id}`}>
                      <TableCell className="font-mono font-semibold">{r.patient_id}</TableCell>
                      <TableCell className="text-right number-mono">{r.age ?? "—"}</TableCell>
                      <TableCell className="text-right number-mono">{r.glucose ?? "—"}</TableCell>
                      <TableCell className="text-right number-mono">{r.blood_pressure ?? "—"}</TableCell>
                      <TableCell className="text-right number-mono">{r.bmi ?? "—"}</TableCell>
                      <TableCell className="text-right number-mono font-semibold text-amber-600 dark:text-amber-400">{r.diabetes_risk}%</TableCell>
                      <TableCell className="text-right number-mono font-semibold text-rose-600 dark:text-rose-400">{r.cardio_risk}%</TableCell>
                      <TableCell className="text-right number-mono">{r.quantum_confidence}%</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {levelBadge(r.diabetes_level)}
                          {levelBadge(r.cardio_level)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-1 justify-end">
                          <Button
                            data-testid={`row-edit-${r.patient_id}`}
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                            onClick={() => openEdit(r)}
                            aria-label={`Edit ${r.patient_id}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            data-testid={`row-delete-${r.patient_id}`}
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-rose-600 hover:bg-rose-500/10"
                            onClick={() => setDeleteRow(r)}
                            aria-label={`Delete ${r.patient_id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </>
      )}

      {/* Edit dialog */}
      <Dialog open={!!editRow} onOpenChange={(v) => !v && setEditRow(null)}>
        <DialogContent className="max-w-lg" data-testid="edit-row-dialog">
          <DialogHeader>
            <DialogTitle>Edit patient {editRow?.patient_id}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            {EDITABLE_FIELDS.map((f) => (
              <div key={f.key}>
                <Label htmlFor={`edit-${f.key}`} className="text-xs font-semibold">{f.label}</Label>
                <Input
                  id={`edit-${f.key}`}
                  data-testid={`edit-${f.key}-input`}
                  type={f.type}
                  value={editForm[f.key] ?? ""}
                  onChange={(e) => setEditForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  className="mt-1"
                  step="any"
                />
              </div>
            ))}
            <div className="flex items-center gap-2 col-span-2 pt-2">
              <Switch
                id="edit-smoke"
                data-testid="edit-smoke-switch"
                checked={!!editForm.smoke}
                onCheckedChange={(v) => setEditForm((s) => ({ ...s, smoke: v }))}
              />
              <Label htmlFor="edit-smoke" className="text-sm cursor-pointer">
                {editForm.smoke ? "Smoker" : "Non-smoker"}
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)} data-testid="edit-cancel-btn">Cancel</Button>
            <Button
              data-testid="edit-save-btn"
              disabled={editBusy}
              className="bg-cyan-700 hover:bg-cyan-800 text-white"
              onClick={saveEdit}
            >
              {editBusy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5" />}
              Save &amp; re-score
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteRow} onOpenChange={(v) => !v && setDeleteRow(null)}>
        <AlertDialogContent data-testid="delete-row-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove patient {deleteRow?.patient_id}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete the row from your saved report and update all summary metrics. This action can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="delete-cancel-btn">Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="delete-confirm-btn"
              disabled={deleteBusy}
              className="bg-rose-600 hover:bg-rose-700 text-white"
              onClick={confirmDelete}
            >
              {deleteBusy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1.5" />}
              Delete row
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
