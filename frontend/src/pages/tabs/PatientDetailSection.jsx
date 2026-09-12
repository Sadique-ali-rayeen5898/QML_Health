import { useMemo, useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import { User, Activity, HeartPulse, Zap, Search, TrendingUp } from "lucide-react";

const QUBIT_LABELS = [
  { i: 0, label: "Q0", role: "Age / BMI", color: "#10B981" },
  { i: 1, label: "Q1", role: "Glucose / Insulin", color: "#38BDF8" },
  { i: 2, label: "Q2", role: "BP / Cholesterol", color: "#F59E0B" },
  { i: 3, label: "Q3", role: "Smoke / Heart-rate", color: "#F43F5E" },
];

const METRICS = [
  { key: "age", label: "Age", unit: "yrs", healthy: "18–60" },
  { key: "glucose", label: "Glucose", unit: "mg/dL", healthy: "70–140" },
  { key: "blood_pressure", label: "Blood pressure", unit: "mmHg", healthy: "90–120" },
  { key: "bmi", label: "BMI", unit: "", healthy: "18.5–24.9" },
  { key: "cholesterol", label: "Cholesterol", unit: "mg/dL", healthy: "<200" },
  { key: "insulin", label: "Insulin", unit: "μU/mL", healthy: "2–25" },
  { key: "heart_rate", label: "Heart rate", unit: "bpm", healthy: "60–100" },
  { key: "smoke", label: "Smoker", unit: "", healthy: "No" },
];

function levelBadge(level) {
  const cls =
    level === "High" ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" :
    level === "Moderate" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" :
    "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
  return <Badge variant="outline" className={`${cls} font-semibold`}>{level}</Badge>;
}

function healthyForMetric(m, v) {
  if (v == null) return null;
  switch (m.key) {
    case "age": return v <= 60;
    case "glucose": return v >= 70 && v <= 140;
    case "blood_pressure": return v >= 90 && v <= 120;
    case "bmi": return v >= 18.5 && v <= 24.9;
    case "cholesterol": return v < 200;
    case "insulin": return v >= 2 && v <= 25;
    case "heart_rate": return v >= 60 && v <= 100;
    case "smoke": return v <= 0;
    default: return null;
  }
}

function RiskGauge({ value, color, label }) {
  const data = [{ name: label, value, fill: color }];
  return (
    <div className="relative">
      <div style={{ width: "100%", height: 160 }}>
        <ResponsiveContainer width="100%" height="100%" debounce={40}>
          <RadialBarChart innerRadius="70%" outerRadius="100%" data={data} startAngle={220} endAngle={-40}>
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar dataKey="value" cornerRadius={12} background={{ fill: "rgba(148,163,184,0.15)" }} />
          </RadialBarChart>
        </ResponsiveContainer>
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="text-3xl font-extrabold number-mono" style={{ color }}>{value.toFixed(1)}<span className="text-base opacity-70">%</span></div>
        <div className="text-[10px] uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 mt-0.5">{label}</div>
      </div>
    </div>
  );
}

function personalTips(row) {
  const tips = [];
  if (row.glucose != null && row.glucose > 140) tips.push("Glucose is elevated — a doctor may want to check HbA1c.");
  if (row.blood_pressure != null && row.blood_pressure > 130) tips.push("Blood pressure trends high — daily walks and lower sodium help.");
  if (row.bmi != null && row.bmi >= 30) tips.push("BMI is in the obese range — small lifestyle nudges compound quickly.");
  if (row.cholesterol != null && row.cholesterol >= 240) tips.push("Cholesterol is high — consider more fibre and fewer trans fats.");
  if (row.smoke != null && row.smoke > 0) tips.push("Smoking cessation is the single highest-impact change here.");
  if (row.heart_rate != null && (row.heart_rate < 55 || row.heart_rate > 105)) tips.push("Resting heart rate is outside the typical band — worth a follow-up.");
  if (!tips.length) tips.push("This profile looks broadly healthy — keep up the routine and re-check periodically.");
  return tips;
}

export default function PatientDetailSection({ result, visible }) {
  const rows = result?.rows || [];
  const [selected, setSelected] = useState(rows[0]?.patient_id || "");
  const [query, setQuery] = useState("");
  const [mountKey, setMountKey] = useState(0);

  useEffect(() => {
    // Reset selection whenever a new result loads
    if (rows.length && !rows.find((r) => r.patient_id === selected)) {
      setSelected(rows[0].patient_id);
    }
  }, [rows, selected]);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setMountKey((k) => k + 1), 60);
      return () => clearTimeout(t);
    }
  }, [visible, selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.patient_id.toLowerCase().includes(q));
  }, [rows, query]);

  const patient = useMemo(() => rows.find((r) => r.patient_id === selected), [rows, selected]);

  if (!result) return null;
  if (!patient) return null;

  const qubitData = patient.qubit_probs?.map((p, i) => ({
    qubit: QUBIT_LABELS[i].label,
    probability: +(p * 100).toFixed(2),
    color: QUBIT_LABELS[i].color,
    role: QUBIT_LABELS[i].role,
  })) || [];

  return (
    <Card className="glass rounded-2xl p-6 mt-6" data-testid="patient-detail-section">
      <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/20 to-emerald-500/10 flex items-center justify-center">
            <User className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Individual patient view</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pick one patient to inspect their metrics and personal quantum state.</p>
          </div>
        </div>

        <div className="flex gap-2 items-center">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              data-testid="patient-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient id…"
              className="h-9 pl-8 pr-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-sm w-44 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
          </div>
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger data-testid="patient-select" className="w-52">
              <SelectValue placeholder="Choose patient" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {filtered.slice(0, 200).map((r) => (
                <SelectItem key={r.patient_id} value={r.patient_id} data-testid={`patient-option-${r.patient_id}`}>
                  <span className="mono font-semibold mr-2">{r.patient_id}</span>
                  <span className="text-xs text-slate-500">D {r.diabetes_risk}% · C {r.cardio_risk}%</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Top summary */}
      <div className="grid md:grid-cols-4 gap-5 items-center mb-6">
        <div className="text-center">
          <div className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold">Patient</div>
          <div className="text-3xl font-extrabold mono mt-1" data-testid="patient-detail-id">{patient.patient_id}</div>
          <div className="flex gap-1.5 justify-center mt-2">
            {levelBadge(patient.diabetes_level)}
            {levelBadge(patient.cardio_level)}
          </div>
        </div>
        <RiskGauge value={patient.diabetes_risk} color="#F59E0B" label="Diabetes risk" />
        <RiskGauge value={patient.cardio_risk} color="#EF4444" label="Cardio risk" />
        <RiskGauge value={patient.quantum_confidence} color="#10B981" label="Q-confidence" />
      </div>

      {/* Metrics grid + qubit chart */}
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3">
          <div className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold mb-3 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Clinical metrics
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {METRICS.map((m) => {
              const v = patient[m.key];
              const ok = healthyForMetric(m, v);
              const val = v == null ? "—" : m.key === "smoke" ? (v > 0 ? "Yes" : "No") : v;
              return (
                <div key={m.key} className="rounded-lg border border-slate-200/70 dark:border-slate-800/70 px-3 py-2.5 flex items-center justify-between bg-white/40 dark:bg-slate-900/30" data-testid={`metric-${m.key}`}>
                  <div>
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{m.label}</div>
                    <div className="text-lg font-bold mono number-mono">
                      {val}{v != null && m.unit && <span className="text-xs text-slate-400 ml-1">{m.unit}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-[10px] font-bold ${ok === true ? "text-emerald-600 dark:text-emerald-400" : ok === false ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
                      {ok === true ? "IN RANGE" : ok === false ? "OUT OF RANGE" : "—"}
                    </div>
                    <div className="text-[10px] text-slate-400 mono">{m.healthy}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold mb-3 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Individual qubit state
          </div>
          <div style={{ width: "100%", height: 220 }}>
            {visible && (
              <ResponsiveContainer key={`q-${patient.patient_id}-${mountKey}`} width="100%" height="100%" debounce={40}>
                <BarChart data={qubitData} margin={{ top: 5, right: 10, bottom: 20, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="qubit" tick={{ fill: 'currentColor', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: 'currentColor', opacity: 0.2 }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'currentColor', fontSize: 11, opacity: 0.7 }} axisLine={{ stroke: 'currentColor', opacity: 0.2 }} tickLine={false} label={{ value: 'P(|1⟩) %', angle: -90, position: 'insideLeft', fontSize: 11, fill: 'currentColor', opacity: 0.6 }} />
                  <Tooltip
                    contentStyle={{ background: 'rgba(17,24,39,0.96)', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9', fontSize: 12 }}
                    formatter={(v, _n, item) => [`${v}%`, item.payload.role]}
                  />
                  <Bar dataKey="probability" radius={[8, 8, 0, 0]}>
                    {qubitData.map((d, i) => (
                      <Cell key={i} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-1">
            {QUBIT_LABELS.map((q) => (
              <div key={q.label} className="text-center">
                <div className="text-[10px] mono font-bold" style={{ color: q.color }}>{q.label}</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{q.role}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
            Entanglement entropy · <span className="mono number-mono font-bold text-emerald-600 dark:text-emerald-400">{patient.entanglement_entropy?.toFixed(4) ?? "—"}</span>
          </div>
        </div>
      </div>

      {/* Personal tips */}
      <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
        <div className="flex items-center gap-2 mb-2">
          <HeartPulse className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700 dark:text-emerald-400">Personal notes</div>
        </div>
        <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
          {personalTips(patient).map((t, i) => (
            <li key={i} className="flex gap-2" data-testid={`patient-tip-${i}`}>
              <span className="text-emerald-500 mt-0.5">•</span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <p className="text-[10px] text-slate-500 mt-3 italic">Educational only — not a medical device.</p>
      </div>
    </Card>
  );
}
