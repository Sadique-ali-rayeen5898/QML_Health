import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import { HeartPulse, Stethoscope, ClipboardList, ShieldCheck, ArrowRight, Sparkles, Activity, Atom, BadgeCheck } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen clinical-grid">
      <Header />

      {/* Ambient orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-24 left-10 w-72 h-72 rounded-full bg-cyan-400/10 blur-3xl float-slow" />
        <div className="absolute bottom-20 right-10 w-96 h-96 rounded-full bg-sky-400/10 blur-3xl float-slow" style={{ animationDelay: "2s" }} />
      </div>

      <main className="relative max-w-[1400px] mx-auto px-6 pt-32 pb-24">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          <div className="fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 mb-6">
              <BadgeCheck className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 uppercase tracking-widest">Clinical AI · 4-Qubit VQC</span>
            </div>
            <h1 className="text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05] mb-6">
              Read your <span className="bg-gradient-to-r from-cyan-600 via-teal-500 to-sky-500 bg-clip-text text-transparent">health report</span><br/>
              like a clinician.
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed mb-8">
              Upload a simple CSV of vitals — QuantumPulse scores each patient for <span className="font-semibold text-slate-900 dark:text-white">diabetes</span> and <span className="font-semibold text-slate-900 dark:text-white">cardiovascular risk</span> through a simulated 4-qubit variational quantum classifier, and lets you chat with <span className="font-semibold">Dr. Pulse</span> to make sense of every number.
            </p>

            <div className="flex flex-wrap gap-3 mb-10">
              <Button
                data-testid="cta-signin"
                size="lg"
                className="bg-cyan-700 hover:bg-cyan-800 text-white rounded-full px-6 shadow-lg shadow-cyan-700/25"
                onClick={() => navigate("/login")}
              >
                Sign in to your dashboard
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-cyan-600" /> Session-only data</div>
              <div className="flex items-center gap-1.5"><Atom className="w-4 h-4 text-sky-500" /> Real 4-qubit simulator</div>
              <div className="flex items-center gap-1.5"><Stethoscope className="w-4 h-4 text-emerald-500" /> Chat with Dr. Pulse</div>
            </div>
          </div>

          {/* Right — clinical / quantum visual */}
          <div className="relative h-[460px] fade-up" style={{ animationDelay: "0.1s" }}>
            <div className="absolute inset-0 flex items-center justify-center">
              {[180, 140, 100, 60].map((r, i) => (
                <div key={r} className="absolute bloch-ring" style={{ width: r * 2, height: r * 2, color: ["#0891B2","#38BDF8","#F59E0B","#F43F5E"][i] }} />
              ))}
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-cyan-600 to-sky-600 flex items-center justify-center shadow-2xl shadow-cyan-500/40 qubit-pulse">
                <HeartPulse className="w-12 h-12 text-white" />
              </div>
              {[
                { r: 180, color: "#0891B2", dur: "12s", label: "Q0" },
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

            {/* ECG line at bottom */}
            <svg viewBox="0 0 400 60" className="absolute bottom-0 left-0 right-0 w-full h-16 text-cyan-500/60">
              <path className="ecg-line" fill="none" stroke="currentColor" strokeWidth="2"
                    d="M0,30 L60,30 L70,15 L80,45 L90,10 L100,50 L110,30 L180,30 L200,8 L220,50 L230,30 L400,30" />
            </svg>
          </div>
        </div>

        {/* Feature strip */}
        <div className="mt-24 grid md:grid-cols-3 gap-5">
          {[
            { icon: ClipboardList, title: "Instant CSV screening", body: "Drop a CSV of age, glucose, BP, BMI etc. — get per-row diabetes &amp; cardio risk with clinical range flags." },
            { icon: Activity, title: "Explore any correlation", body: "Pick any two vitals, plot scatter / bar / histogram, spot the patterns clinicians look for." },
            { icon: Stethoscope, title: "Ask Dr. Pulse anything", body: "Chat with a Claude-powered clinical assistant that already knows your report. 'Explain patient P019' — done." },
          ].map((f, i) => (
            <div key={f.title} className="glass rounded-2xl p-6 fade-up hover:-translate-y-0.5 transition-transform duration-300" style={{ animationDelay: `${0.2 + i * 0.08}s` }}>
              <div className="w-11 h-11 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-700 dark:text-cyan-300 mb-4">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold mb-1.5">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: f.body }} />
            </div>
          ))}
        </div>

        <div className="mt-16 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-5 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-3">
          <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400 mt-0.5" />
          <div>
            <b className="text-slate-900 dark:text-white">Educational tool, not a medical device.</b> QuantumPulse Health helps you learn what health metrics mean and how machine learning can flag risk — always consult a qualified clinician before making health decisions.
          </div>
        </div>
      </main>

      <footer className="relative py-10 text-center text-xs text-slate-500 dark:text-slate-500">
        © QuantumPulse Health · Educational, not a medical device.
      </footer>
    </div>
  );
}
