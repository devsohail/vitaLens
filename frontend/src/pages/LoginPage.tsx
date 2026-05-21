import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signupDone, setSignupDone] = useState(false);

  const handleSubmit = async () => {
    if (!email || !password) return;
    setLoading(true);
    setError(null);

    const err = mode === "signin"
      ? await signInWithEmail(email, password)
      : await signUpWithEmail(email, password);

    setLoading(false);
    if (err) {
      setError(err);
    } else if (mode === "signup") {
      setSignupDone(true);
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #f0fdf4 0%, #f0f9ff 100%)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif",
    }}>
      <div style={{
        background: "#fff",
        borderRadius: 20,
        border: "1px solid #e5e7eb",
        padding: "40px 36px",
        width: "100%",
        maxWidth: 420,
        boxShadow: "0 4px 24px rgba(0,0,0,0.07)",
      }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: "2.2rem", marginBottom: 8 }}>🫀</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "#111827", letterSpacing: "-0.02em" }}>
            VitalLens
          </div>
          <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginTop: 4 }}>
            Your AI health dashboard
          </div>
        </div>

        {signupDone ? (
          <div style={{ textAlign: "center", color: "#059669", fontSize: "0.9rem", padding: "16px 0" }}>
            ✓ Check your email to confirm your account, then sign in.
          </div>
        ) : (
          <>
            {/* Tab switcher */}
            <div style={{ display: "flex", background: "#f3f4f6", borderRadius: 10, padding: 3, marginBottom: 24 }}>
              {(["signin", "signup"] as const).map((m) => (
                <button key={m} onClick={() => { setMode(m); setError(null); }} style={{
                  flex: 1,
                  padding: "7px 0",
                  borderRadius: 8,
                  border: "none",
                  background: mode === m ? "#fff" : "transparent",
                  color: mode === m ? "#111827" : "#6b7280",
                  fontWeight: mode === m ? 600 : 400,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  boxShadow: mode === m ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  transition: "all 0.15s",
                }}>
                  {m === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>

            {/* Google OAuth */}
            <button onClick={signInWithGoogle} style={{
              width: "100%",
              padding: "11px 0",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              background: "#fff",
              color: "#374151",
              fontSize: "0.875rem",
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              marginBottom: 18,
            }}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
                <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
                <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"/>
                <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
              </svg>
              Continue with Google
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
              <div style={{ flex: 1, height: 1, background: "#e5e7eb" }} />
              <span style={{ fontSize: "0.75rem", color: "#9ca3af" }}>or</span>
              <div style={{ flex: 1, height: 1, background: "#e5e7eb" }} />
            </div>

            {/* Email / password */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                style={inputStyle}
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                style={inputStyle}
              />
              {error && (
                <div style={{ fontSize: "0.78rem", color: "#dc2626", background: "#fff5f5", padding: "8px 12px", borderRadius: 8 }}>
                  {error}
                </div>
              )}
              <button onClick={handleSubmit} disabled={loading} style={{
                padding: "11px 0",
                borderRadius: 10,
                border: "none",
                background: loading ? "#e5e7eb" : "#111827",
                color: loading ? "#9ca3af" : "#fff",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: loading ? "not-allowed" : "pointer",
                marginTop: 4,
              }}>
                {loading ? "…" : mode === "signin" ? "Sign in" : "Create account"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  padding: "10px 14px",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
  fontSize: "0.875rem",
  outline: "none",
  color: "#111827",
  width: "100%",
};