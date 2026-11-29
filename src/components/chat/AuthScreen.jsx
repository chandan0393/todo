import { useEffect, useState } from "react";
import { ArrowRight, Check, Eye, EyeOff, Lock, LogIn, Mail, ShieldCheck, User, UserPlus } from "lucide-react";
import { clearSavedCredentials, getSavedCredentials, saveCredentials } from "../../services/localBackend";

export default function AuthScreen({ api, onError }) {
  const saved = getSavedCredentials();

  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState(saved?.email || "");
  const [password, setPassword] = useState(saved?.password || "");
  const [displayName, setDisplayName] = useState(saved?.displayName || "");
  const [remember, setRemember] = useState(saved ? Boolean(saved.remember) : true);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");

  // Auto-fill from saved credentials if email is updated or on initial load
  useEffect(() => {
    if (saved?.email && !email) {
      setEmail(saved.email);
    }
    if (saved?.password && !password) {
      setPassword(saved.password);
    }
    if (saved?.displayName && !displayName) {
      setDisplayName(saved.displayName);
    }
  }, []);

  async function performAuth(authMode, targetEmail, targetPassword, targetName) {
    setBusy(true);
    setLocalError("");
    try {
      if (authMode === "register") {
        await api.register({
          email: targetEmail.trim(),
          password: targetPassword,
          displayName: targetName.trim(),
        });
      } else {
        await api.login({
          email: targetEmail.trim(),
          password: targetPassword,
        });
      }

      // Persist login details if remember is checked
      if (remember) {
        saveCredentials({
          email: targetEmail.trim(),
          password: targetPassword,
          displayName: targetName.trim() || saved?.displayName || "",
          remember: true,
        });
      } else {
        clearSavedCredentials();
      }
    } catch (err) {
      const msg = err.message || "Authentication failed";
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    performAuth(mode, email, password, displayName);
  }

  function handleQuickLogin() {
    if (!saved?.email || !saved?.password) return;
    performAuth("login", saved.email, saved.password, saved.displayName);
  }

  return (
    <div className="flex min-h-full flex-col bg-wa-teal text-white">
      {/* Top Banner */}
      <div className="px-8 pb-6 pt-12 md:pt-16">
        <div className="flex items-center gap-2 text-white/80">
          <ShieldCheck className="h-5 w-5 text-emerald-300" />
          <p className="text-xs font-semibold uppercase tracking-wider">Dayline Secure Workspace</p>
        </div>
        <h2 className="mt-2 font-chat text-3xl font-light">Keep your conversations nearby</h2>
        <p className="mt-1 text-xs text-white/70">
          Your credentials and messages are stored locally on this device.
        </p>
      </div>

      {/* Main Auth Form Container */}
      <div className="flex-1 rounded-t-3xl bg-[#111b21] p-6 text-[#e9edef] shadow-2xl">
        {/* Saved Account Quick Login Card */}
        {saved?.email && (
          <div className="mb-6 rounded-2xl border border-wa-green/30 bg-wa-green/10 p-4 transition-all">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-wa-green font-bold text-[#111b21] shadow">
                  {(saved.displayName || saved.email)[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-wa-green/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Saved Account
                  </span>
                  <p className="truncate font-semibold text-sm text-white">
                    {saved.displayName || saved.email.split("@")[0]}
                  </p>
                  <p className="truncate text-xs text-[#8696a0]">{saved.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleQuickLogin}
                className="flex items-center gap-1.5 rounded-xl bg-wa-green px-4 py-2 text-xs font-bold text-[#111b21] shadow-md transition-transform hover:bg-[#00a884] active:scale-95 disabled:opacity-50"
              >
                <span>{busy ? "Signing in…" : "1-Click Sign In"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Tab Switcher: Sign In vs Create Account */}
        <div className="mb-5 flex rounded-xl bg-[#202c33] p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setLocalError("");
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 transition-all ${
              mode === "login"
                ? "bg-wa-green text-[#111b21] font-bold shadow"
                : "text-[#8696a0] hover:text-[#e9edef]"
            }`}
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("register");
              setLocalError("");
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 transition-all ${
              mode === "register"
                ? "bg-wa-green text-[#111b21] font-bold shadow"
                : "text-[#8696a0] hover:text-[#e9edef]"
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>Create Account</span>
          </button>
        </div>

        {/* In-form error banner */}
        {localError && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
            {localError}
          </div>
        )}

        {/* Main form */}
        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-[#8696a0]">
                Your Name / Display Name
              </label>
              <div className="relative mt-1">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8696a0]" />
                <input
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Chandan"
                  className="w-full rounded-xl bg-[#202c33] pl-10 pr-3.5 py-2.5 text-sm text-[#e9edef] placeholder:text-[#8696a0] outline-none ring-1 ring-white/5 focus:ring-2 focus:ring-wa-green"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required={mode === "register"}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#8696a0]">
              Email Address
            </label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8696a0]" />
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                className="w-full rounded-xl bg-[#202c33] pl-10 pr-3.5 py-2.5 text-sm text-[#e9edef] placeholder:text-[#8696a0] outline-none ring-1 ring-white/5 focus:ring-2 focus:ring-wa-green"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8696a0]">
              Password
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8696a0]" />
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="At least 6 characters"
                className="w-full rounded-xl bg-[#202c33] pl-10 pr-10 py-2.5 text-sm text-[#e9edef] placeholder:text-[#8696a0] outline-none ring-1 ring-white/5 focus:ring-2 focus:ring-wa-green"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8696a0] hover:text-[#e9edef]"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Remember Me Checkbox */}
          <div className="pt-1">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-[#8696a0] hover:text-[#e9edef] select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded accent-wa-green"
              />
              <span>Remember login and sign up details on this device</span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-wa-green py-3 font-semibold text-[#111b21] shadow-lg transition-transform hover:bg-[#00a884] active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? "Please wait…" : mode === "register" ? "Create Account & Sign In" : "Sign In"}
          </button>

          {/* Mode switch link */}
          <div className="pt-2 text-center">
            <button
              type="button"
              className="text-xs text-wa-green hover:underline"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setLocalError("");
              }}
            >
              {mode === "login"
                ? "First time? Click here to create an account"
                : "Already have an account? Click here to sign in"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
