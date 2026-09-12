import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import { HeartPulse, LogOut, Moon, Sun, User, Stethoscope } from "lucide-react";

export default function Header({ tabs }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  return (
    <header className="glass fixed top-0 left-0 right-0 z-50">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between px-6 py-3.5">
        <Link to="/" data-testid="header-logo" className="flex items-center gap-2.5 group">
          <div className="relative w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-600 to-sky-600 flex items-center justify-center shadow-lg shadow-cyan-600/25">
            <HeartPulse className="w-5 h-5 text-white qubit-pulse" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-extrabold text-lg tracking-tight">QuantumPulse</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
              <Stethoscope className="w-2.5 h-2.5" /> Clinical AI · 4-Qubit VQC
            </span>
          </div>
        </Link>

        {tabs && <div className="hidden md:flex items-center">{tabs}</div>}

        <div className="flex items-center gap-2">
          <Button
            data-testid="theme-toggle-btn"
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
          {user && user._id ? (
            <>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-50 dark:bg-cyan-900/20 border border-cyan-500/20">
                <User className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
                <span className="text-xs font-semibold">{user.name || user.email}</span>
              </div>
              <Button
                data-testid="logout-btn"
                variant="outline"
                size="sm"
                onClick={async () => { await logout(); navigate("/login"); }}
              >
                <LogOut className="w-3.5 h-3.5 mr-1.5" />
                Sign out
              </Button>
            </>
          ) : (
            <Button
              data-testid="login-trigger-btn"
              size="sm"
              className="bg-cyan-700 hover:bg-cyan-800 text-white"
              onClick={() => navigate("/login")}
            >
              Sign in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
