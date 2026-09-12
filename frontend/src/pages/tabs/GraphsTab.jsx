import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BarChart, Bar, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell } from "recharts";
import { LineChart as LineChartIcon, ScatterChart as ScatterIcon, BarChart3 } from "lucide-react";

const NUMERIC_COLS = ["age", "glucose", "blood_pressure", "bmi", "cholesterol", "insulin", "heart_rate", "diabetes_risk", "cardio_risk", "quantum_confidence"];

function histogram(rows, key, bins = 10) {
  const values = rows.map((r) => r[key]).filter((v) => v != null && !Number.isNaN(v));
  if (!values.length) return [];
  const min = Math.min(...values), max = Math.max(...values);
  const step = (max - min) / bins || 1;
  const buckets = Array.from({ length: bins }, (_, i) => ({
    bin: `${(min + i * step).toFixed(0)}–${(min + (i + 1) * step).toFixed(0)}`,
    count: 0,
  }));
  values.forEach((v) => {
    const idx = Math.min(bins - 1, Math.floor((v - min) / step));
    buckets[idx].count += 1;
  });
  return buckets;
}

export default function GraphsTab({ result }) {
  const [chartType, setChartType] = useState("scatter");
  const [xKey, setXKey] = useState("glucose");
  const [yKey, setYKey] = useState("diabetes_risk");

  const data = useMemo(() => (result?.rows || []).filter((r) => r[xKey] != null && r[yKey] != null), [result, xKey, yKey]);
  const histData = useMemo(() => histogram(result?.rows || [], xKey, 10), [result, xKey]);

  if (!result) {
    return (
      <div className="glass rounded-2xl p-10 text-center">
        <BarChart3 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold mb-1">Upload data to explore graphs</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">Head to <b>Predictions</b> and load a CSV or the demo dataset.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="glass rounded-2xl p-5">
        <div className="grid md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">X-Axis</label>
            <Select value={xKey} onValueChange={setXKey}>
              <SelectTrigger data-testid="graph-x-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                {NUMERIC_COLS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">Y-Axis</label>
            <Select value={yKey} onValueChange={setYKey}>
              <SelectTrigger data-testid="graph-y-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                {NUMERIC_COLS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">Chart type</label>
            <ToggleGroup
              type="single" value={chartType}
              onValueChange={(v) => v && setChartType(v)}
              data-testid="chart-type-toggle"
              className="justify-start"
            >
              <ToggleGroupItem value="scatter" data-testid="chart-scatter"><ScatterIcon className="w-4 h-4 mr-1.5" />Scatter</ToggleGroupItem>
              <ToggleGroupItem value="bar" data-testid="chart-bar"><BarChart3 className="w-4 h-4 mr-1.5" />Bar</ToggleGroupItem>
              <ToggleGroupItem value="hist" data-testid="chart-hist"><LineChartIcon className="w-4 h-4 mr-1.5" />Hist</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      </Card>

      <Card className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold">{chartType === "hist" ? `Distribution of ${xKey}` : `${yKey} vs ${xKey}`}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{data.length} data points</p>
          </div>
        </div>
        <div className="h-[420px]">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === "scatter" ? (
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" dataKey={xKey} name={xKey} stroke="currentColor" opacity={0.6} />
                <YAxis type="number" dataKey={yKey} name={yKey} stroke="currentColor" opacity={0.6} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ background: 'rgba(17,24,39,0.95)', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Legend />
                <Scatter name="Patients" data={data} fill="#10B981">
                  {data.map((r, i) => (
                    <Cell key={i} fill={r.cardio_risk >= 70 ? "#EF4444" : r.diabetes_risk >= 70 ? "#F59E0B" : "#10B981"} />
                  ))}
                </Scatter>
              </ScatterChart>
            ) : chartType === "bar" ? (
              <BarChart data={data.slice(0, 30)}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="patient_id" stroke="currentColor" opacity={0.6} />
                <YAxis stroke="currentColor" opacity={0.6} />
                <Tooltip contentStyle={{ background: 'rgba(17,24,39,0.95)', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Legend />
                <Bar dataKey={yKey} fill="#10B981" radius={[4,4,0,0]} />
                <Bar dataKey={xKey} fill="#38BDF8" radius={[4,4,0,0]} />
              </BarChart>
            ) : (
              <BarChart data={histData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="bin" stroke="currentColor" opacity={0.6} />
                <YAxis stroke="currentColor" opacity={0.6} />
                <Tooltip contentStyle={{ background: 'rgba(17,24,39,0.95)', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Bar dataKey="count" fill="#10B981" radius={[4,4,0,0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          <b className="text-slate-900 dark:text-white">Insight:</b>{" "}
          {xKey === "glucose" && yKey === "diabetes_risk"
            ? "Glucose is mapped to qubit Q1, which dominates diabetes-risk weighting — expect a strong positive slope."
            : xKey === "blood_pressure" && yKey === "cardio_risk"
            ? "Blood pressure lives on Q2 which drives cardiovascular risk — steeper trends here mean higher entanglement."
            : "Pick two variables and see how they interact through the 4-qubit encoding."}
        </div>
      </Card>
    </div>
  );
}
