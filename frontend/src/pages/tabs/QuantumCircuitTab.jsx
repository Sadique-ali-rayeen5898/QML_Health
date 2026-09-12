import { useEffect, useMemo, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Atom, RotateCw } from "lucide-react";
import { toast } from "sonner";

const QUBIT_LABELS = [
  { i: 0, label: "Q0", role: "Age / BMI", color: "#10B981" },
  { i: 1, label: "Q1", role: "Glucose / Insulin", color: "#38BDF8" },
  { i: 2, label: "Q2", role: "BP / Cholesterol", color: "#F59E0B" },
  { i: 3, label: "Q3", role: "Smoke / Heart-rate", color: "#F43F5E" },
];

// Little SVG "Bloch sphere" for a qubit given P(|1>)
function BlochSphere({ p1, color, label }) {
  // vector from north pole (|0>) at p1=0 to south pole (|1>) at p1=1
  const cx = 60, cy = 60, r = 46;
  const theta = Math.PI * p1; // 0 -> up, pi -> down
  const vx = cx + Math.sin(theta) * r * 0.9;
  const vy = cy - Math.cos(theta) * r * 0.9;
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="120" height="120" viewBox="0 0 120 120" className="drop-shadow-lg">
        <defs>
          <radialGradient id={`bg-${label}`} cx="35%" cy="30%">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0.05" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r} fill={`url(#bg-${label})`} stroke={color} strokeOpacity="0.4" />
        <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.32} fill="none" stroke={color} strokeOpacity="0.3" />
        <line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke={color} strokeOpacity="0.25" strokeDasharray="3 3" />
        <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke={color} strokeOpacity="0.25" strokeDasharray="3 3" />
        <line x1={cx} y1={cy} x2={vx} y2={vy} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={vx} cy={vy} r="5" fill={color} className="qubit-pulse" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <text x={cx} y={cy - r - 4} fontSize="9" textAnchor="middle" fill={color} fontFamily="JetBrains Mono">|0⟩</text>
        <text x={cx} y={cy + r + 10} fontSize="9" textAnchor="middle" fill={color} fontFamily="JetBrains Mono">|1⟩</text>
      </svg>
      <div className="text-center">
        <div className="mono text-sm font-bold" style={{ color }}>{label}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 number-mono">P(|1⟩) = {(p1 * 100).toFixed(1)}%</div>
      </div>
    </div>
  );
}

function GateBox({ label, color = "#10B981" }) {
  return (
    <div className="mono text-[11px] font-bold px-2 py-1 rounded border" style={{ color, borderColor: color, background: `${color}12` }}>
      {label}
    </div>
  );
}

// Circuit diagram — 4 wires, showing H, RY(θ), RX(θ), CNOTs
function CircuitDiagram({ thetas }) {
  const rowH = 62;
  const wires = 4;
  const w = 780;
  const h = wires * rowH + 30;

  const stages = [
    { x: 90,  label: "H" },
    { x: 200, label: "RY(θ)" },
    { x: 310, label: "RX(θ)" },
  ];
  const cnotX = [430, 520, 610, 700]; // (0,1) (1,2) (2,3) (3,0)

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full">
      {/* wires */}
      {Array.from({ length: wires }).map((_, i) => {
        const y = 30 + i * rowH;
        return (
          <g key={i}>
            <text x={20} y={y + 4} fontSize="12" fontFamily="JetBrains Mono" fill={QUBIT_LABELS[i].color} fontWeight="700">
              {QUBIT_LABELS[i].label}
            </text>
            <line x1={50} y1={y} x2={w - 20} y2={y} stroke={QUBIT_LABELS[i].color} strokeOpacity="0.4" strokeWidth="1.2" />
          </g>
        );
      })}

      {/* Single-qubit stages */}
      {stages.map((stage) =>
        Array.from({ length: wires }).map((_, i) => {
          const y = 30 + i * rowH;
          const color = QUBIT_LABELS[i].color;
          const isTheta = stage.label !== "H";
          const label = isTheta
            ? `${stage.label.split("(")[0]}(${thetas[i * 2 + (stage.label === "RX(θ)" ? 1 : 0)].toFixed(2)})`
            : "H";
          return (
            <g key={`${stage.label}-${i}`} data-testid={`gate-${stage.label}-q${i}`}>
              <rect x={stage.x - 30} y={y - 14} width="60" height="28" rx="6" fill={`${color}22`} stroke={color} />
              <text x={stage.x} y={y + 4} fontSize="10" textAnchor="middle" fill={color} fontFamily="JetBrains Mono" fontWeight="700">
                {label}
              </text>
            </g>
          );
        })
      )}

      {/* CNOTs */}
      {[
        [0, 1, cnotX[0]],
        [1, 2, cnotX[1]],
        [2, 3, cnotX[2]],
        [3, 0, cnotX[3]],
      ].map(([c, t, x], idx) => {
        const y1 = 30 + c * rowH;
        const y2 = 30 + t * rowH;
        return (
          <g key={idx}>
            <line x1={x} y1={y1} x2={x} y2={y2} stroke="#94a3b8" strokeWidth="1.5" />
            <circle cx={x} cy={y1} r="5" fill="#0f172a" stroke="#94a3b8" />
            <circle cx={x} cy={y2} r="10" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
            <line x1={x - 10} y1={y2} x2={x + 10} y2={y2} stroke="#94a3b8" strokeWidth="1.5" />
            <line x1={x} y1={y2 - 10} x2={x} y2={y2 + 10} stroke="#94a3b8" strokeWidth="1.5" />
          </g>
        );
      })}
    </svg>
  );
}

export default function QuantumCircuitTab({ result }) {
  // seed thetas from first row of the result if available, otherwise sensible defaults
  const initial = useMemo(() => {
    const first = result?.rows?.[0];
    if (first?.qubit_probs) {
      // we don't have raw thetas per row stored client-side; use interpretable defaults instead
    }
    return [Math.PI * 0.4, Math.PI * 0.5, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.55, Math.PI * 0.5, Math.PI * 0.2, Math.PI * 0.5];
  }, [result]);
  const [thetas, setThetas] = useState(initial);
  const [sim, setSim] = useState(null);
  const [busy, setBusy] = useState(false);

  const runSim = async (t) => {
    setBusy(true);
    try {
      const { data } = await api.post("/quantum/simulate", { thetas: t });
      setSim(data);
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    runSim(thetas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateTheta = (idx, val) => {
    const next = [...thetas];
    next[idx] = val;
    setThetas(next);
    runSim(next);
  };

  const reset = () => {
    setThetas(initial);
    runSim(initial);
  };

  return (
    <div className="space-y-6">
      <Card className="glass rounded-2xl p-6">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 flex items-center justify-center">
              <Atom className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold">4-Qubit Variational Circuit</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                H → RY(θ) → RX(θ) → CNOT ring · Live re-simulated on every angle change
              </p>
            </div>
          </div>
          <Button data-testid="quantum-reset-btn" variant="outline" size="sm" onClick={reset}>
            <RotateCw className="w-3.5 h-3.5 mr-1.5" /> Reset
          </Button>
        </div>

        <div className="mt-4 flex gap-2 flex-wrap">
          <GateBox label="Hadamard" color="#10B981" />
          <GateBox label="RY(θ)" color="#38BDF8" />
          <GateBox label="RX(θ)" color="#F59E0B" />
          <GateBox label="CNOT × 4" color="#94a3b8" />
        </div>

        <div className="mt-6 overflow-x-auto pb-2">
          <div className="min-w-[780px]">
            <CircuitDiagram thetas={thetas} />
          </div>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="glass rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-1">Bloch spheres · marginal state</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Each vector shows the qubit's likelihood of collapsing to |1⟩ after the circuit.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {QUBIT_LABELS.map((q) => (
              <div key={q.label} data-testid={`bloch-sphere-q${q.i}`}>
                <BlochSphere p1={sim?.qubit_probs?.[q.i] ?? 0.5} color={q.color} label={q.label} />
                <div className="text-[10px] text-center text-slate-400 mono mt-1">{q.role}</div>
              </div>
            ))}
          </div>

          {sim && (
            <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-slate-800/70">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold">Entanglement entropy (Q0)</span>
                <span className="mono font-bold text-emerald-600 dark:text-emerald-400 number-mono">{sim.entanglement_entropy.toFixed(4)}</span>
              </div>
            </div>
          )}
        </Card>

        <Card className="glass rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-1">Rotation angles θ₀..θ₇</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Drag to explore the quantum state space {busy && "· syncing…"}</p>
          <div className="space-y-4">
            {thetas.map((t, i) => {
              const q = Math.floor(i / 2);
              const gate = i % 2 === 0 ? "RY" : "RX";
              return (
                <div key={i}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="mono font-semibold" style={{ color: QUBIT_LABELS[q].color }}>
                      {gate}(θ{i}) · {QUBIT_LABELS[q].label}
                    </span>
                    <span className="mono number-mono text-slate-500">{t.toFixed(3)} rad</span>
                  </div>
                  <Slider
                    data-testid={`theta-slider-${i}`}
                    value={[t]} min={0} max={Math.PI * 2} step={0.01}
                    onValueChange={([v]) => updateTheta(i, v)}
                  />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {sim && (
        <Card className="glass rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-1">|Ψ⟩ Probability distribution</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Probability of measuring each of the 16 computational basis states.</p>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {sim.state_probs.map((p, i) => {
              const bin = i.toString(2).padStart(4, "0");
              const h = Math.max(6, p * 140);
              return (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div className="flex items-end h-[140px] w-full">
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${h}px`,
                        background: `linear-gradient(to top, #10B981, #38BDF8)`,
                        boxShadow: p > 0.05 ? `0 0 8px rgba(16,185,129,0.6)` : "none",
                      }}
                      title={`P(|${bin}⟩) = ${(p * 100).toFixed(2)}%`}
                    />
                  </div>
                  <div className="mono text-[10px] text-slate-500">|{bin}⟩</div>
                  <div className="number-mono text-[9px] text-slate-400">{(p * 100).toFixed(1)}%</div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
