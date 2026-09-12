import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Atom, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function AuthPage({ mode }) {
  const isLogin = mode === "login";
  const { login, register, error, setError } = useAuth();
  const [email, setEmail] = useState(isLogin ? "admin@quantumpulse.health" : "");
  const [password, setPassword] = useState(isLogin ? "Admin123!" : "");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const ok = isLogin ? await login(email, password) : await register(email, password, name);
    setBusy(false);
    if (ok) {
      toast.success(isLogin ? "Welcome back!" : "Account created — welcome!");
      navigate("/app");
    }
  };

  return (
    <div className="min-h-screen quantum-grid">
      <Header />
      <div className="max-w-md mx-auto pt-32 px-6">
        <div className="glass rounded-3xl p-8 fade-up">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-emerald-500 to-sky-500 flex items-center justify-center">
              <Atom className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{isLogin ? "Welcome back" : "Create your account"}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{isLogin ? "Sign in to run quantum predictions." : "Start predicting health risk in seconds."}</p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {!isLogin && (
              <div>
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name" data-testid="auth-name-input"
                  value={name} onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace" className="mt-1.5"
                />
              </div>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email" data-testid="auth-email-input" type="email" required
                value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@quantum.health" className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password" data-testid="auth-password-input" type="password" required minLength={6}
                value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters" className="mt-1.5"
              />
            </div>

            {error && (
              <div data-testid="auth-error" className="text-sm text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <Button
              data-testid="auth-submit-btn"
              type="submit" disabled={busy}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg h-11"
            >
              {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {isLogin ? "Sign in" : "Create account"}
            </Button>
          </form>

          <div className="mt-6 text-sm text-center text-slate-600 dark:text-slate-400">
            {isLogin ? (
              <>New here? <Link data-testid="auth-switch-link" to="/register" className="text-emerald-600 dark:text-emerald-400 font-semibold">Create an account</Link></>
            ) : (
              <>Already have one? <Link data-testid="auth-switch-link" to="/login" className="text-emerald-600 dark:text-emerald-400 font-semibold">Sign in</Link></>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
