import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import { Activity, Atom, LineChart, ShieldCheck, ArrowRight, Sparkles, Cpu, HeartPulse } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen quantum-grid">
      <Header />

      {/* Floating quantum orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-24 left-10 w-72 h-72 rounded-full bg-emerald-400/10 blur-3xl float-slow" />
        <div className="absolute bottom-20 right-10 w-96 h-96 rounded-full bg-sky-400/10 blur-3xl float-slow" style={{ animationDelay: "2s" }} />
      </div>

      <main className="relative max-w-[1400px] mx-auto px-6 pt-32 pb-24">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          <div className="fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 mb-6">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest">Powered by 4-Qubit Simulation</span>
            </div>
            <h1 className="text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05] mb-6">
              Quantum-powered<br/>
              <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500 bg-clip-text text-transparent">health risk</span>{" "}
              in seconds.
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed mb-8">
              Upload a simple CSV of health metrics and QuantumPulse maps each patient onto a <span className="font-semibold text-slate-900 dark:text-white mono">4-qubit variational quantum classifier</span> to estimate diabetes &amp; cardiovascular risk — visualised beautifully, made for everyone.
            </p>

            <div className="flex flex-wrap gap-3 mb-10">
              <Button
                data-testid="cta-get-started"
                size="lg"
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-6 shadow-lg shadow-emerald-600/25"
                onClick={() => navigate("/register")}
              >
                Get started — free
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <Button
                data-testid="cta-signin"
                size="lg"
                variant="outline"
                className="rounded-full px-6"
                onClick={() => navigate("/login")}
              >
                Sign in
              </Button>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-500" /> No medical data leaves your session</div>
              <div className="flex items-center gap-1.5"><Cpu className="w-4 h-4 text-sky-500" /> Real 4-qubit state simulator</div>
              <div className="flex items-center gap-1.5"><HeartPulse className="w-4 h-4 text-rose-500" /> Diabetes + Cardio in one pass</div>
            </div>
          </div>

          {/* Right — quantum orbits visual */}
          <div className="relative h-[460px] fade-up" style={{ animationDelay: "0.1s" }}>
            <div className="absolute inset-0 flex items-center justify-center">
              {[180, 140, 100, 60].map((r, i) => (
                <div key={r} className="absolute bloch-ring" style={{ width: r * 2, height: r * 2, color: ["#10B981","#38BDF8","#F59E0B","#F43F5E"][i] }} />
              ))}
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-sky-500 flex items-center justify-center shadow-2xl shadow-emerald-500/40 qubit-pulse">
                <Atom className="w-12 h-12 text-white" />
              </div>
              {/* orbiting qubits */}
              {[
                { r: 180, color: "#10B981", dur: "12s", label: "Q0" },
                { r: 140, color: "#38BDF8", dur: "9s", label: "Q1" },
                { r: 100, color: "#F59E0B", dur: "6s", label: "Q2" },
                { r: 60,  color: "#F43F5E", dur: "4s", label: "Q3" },
              ].map((q) => (
                <div key={q.label} className="absolute top-1/2 left-1/2 orbit-dot"
                     style={{ "--r": `${q.r}px`, "--dur": q.dur, background: q.color, boxShadow: `0 0 16px ${q.color}` }}>
                  <span className="absolute -right-6 top-1 text-[10px] font-mono font-bold" style={{ color: q.color }}>{q.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Feature strip */}
        <div className="mt-24 grid md:grid-cols-3 gap-5">
          {[
            { icon: Activity, title: "Instant CSV predictions", body: "Drop a CSV of age, glucose, BP, BMI etc. — get per-row diabetes &amp; cardio risk in one click." },
            { icon: LineChart, title: "Build your own graphs", body: "Pick any two columns, choose a chart type, and explore correlations across your dataset." },
            { icon: Atom, title: "4-qubit circuit mapper", body: "See exactly how features encode into qubits, gates and Bloch spheres — quantum, but readable." },
          ].map((f, i) => (
            <div key={f.title} className="glass rounded-2xl p-6 fade-up hover:-translate-y-0.5 transition-transform duration-300" style={{ animationDelay: `${0.2 + i * 0.08}s` }}>
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-4">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold mb-1.5">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: f.body }} />
            </div>
          ))}
        </div>
      </main>

      <footer className="relative py-10 text-center text-xs text-slate-500 dark:text-slate-500">
        © QuantumPulse Health · Educational, not a medical device.
      </footer>
    </div>
  );
}
