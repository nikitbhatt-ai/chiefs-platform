import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, AlertCircle } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/login", { username, password });
      if (!res.ok) {
        const data = await res.json();
        setError(data.message || "Invalid credentials");
        return;
      }
      const user = await res.json();
      login(user);
    } catch {
      setError("Connection error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#080810]">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <svg aria-label="Chiefs Pursuit Surplus" viewBox="0 0 32 32" width="48" height="48" fill="none">
            <polygon points="16,2 30,28 2,28" stroke="#F59E0B" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
            <line x1="16" y1="10" x2="16" y2="19" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round"/>
            <circle cx="16" cy="23" r="1.5" fill="#F59E0B"/>
          </svg>
          <div className="text-center mt-3">
            <div className="text-sm font-bold tracking-widest text-amber-400 uppercase font-display">Chiefs</div>
            <div className="text-xs text-zinc-500 tracking-wider uppercase font-body">Pursuit Surplus</div>
          </div>
          <div className="text-xs text-zinc-600 font-body mt-2">Fleet Upfitting Operations Platform</div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="bg-[#161624] border border-white/5 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Shield size={15} className="text-amber-400" />
            <span className="text-sm font-semibold font-display text-white">Sign In</span>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2 font-body">
              <AlertCircle size={13} />
              {error}
            </div>
          )}

          <div>
            <Label className="text-xs text-zinc-400 font-body">Username</Label>
            <Input
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              autoFocus
              data-testid="input-username"
            />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Password</Label>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              data-testid="input-password"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold"
            data-testid="button-login"
          >
            {loading ? "Signing in..." : "Sign In"}
          </Button>

          <div className="pt-2 border-t border-white/5">
            <div className="text-[10px] text-zinc-600 font-body">Demo accounts:</div>
            <div className="grid grid-cols-2 gap-1 mt-1">
              {[
                { user: "admin", label: "Admin", color: "text-amber-400" },
                { user: "mike", label: "Sales", color: "text-blue-400" },
                { user: "warehouse", label: "Warehouse", color: "text-emerald-400" },
                { user: "carlos", label: "Tech", color: "text-violet-400" },
              ].map(d => (
                <button
                  key={d.user}
                  type="button"
                  className="text-[10px] text-zinc-500 hover:text-white bg-white/5 rounded px-2 py-1 font-body transition-colors text-left"
                  onClick={() => { setUsername(d.user); setPassword(d.user + "123"); }}
                  data-testid={`demo-${d.user}`}
                >
                  <span className={d.color}>{d.label}</span> · {d.user}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
