/**
 * pages/MissingEnvPage.tsx — Shown when .env is missing or incomplete.
 * Much better than a white page or cryptic crash.
 */

export function MissingEnvPage() {
  return (
    <div style={{
      minHeight: "100vh",
      background: "#f9fafb",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif",
      padding: 24,
    }}>
      <div style={{
        background: "#fff",
        border: "1px solid #fecaca",
        borderRadius: 16,
        padding: "36px 32px",
        maxWidth: 480,
        width: "100%",
      }}>
        <div style={{ fontSize: "2rem", marginBottom: 12 }}>⚙️</div>
        <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#111827", marginBottom: 8 }}>
          Missing environment variables
        </div>
        <div style={{ fontSize: "0.875rem", color: "#6b7280", lineHeight: 1.7, marginBottom: 20 }}>
          VitalLens needs your Supabase keys to run. Create a <code style={{ background: "#f3f4f6", padding: "1px 6px", borderRadius: 4 }}>.env</code> file inside the <code style={{ background: "#f3f4f6", padding: "1px 6px", borderRadius: 4 }}>frontend/</code> folder:
        </div>
        <pre style={{
          background: "#1e293b",
          color: "#e2e8f0",
          borderRadius: 10,
          padding: "14px 16px",
          fontSize: "0.8rem",
          lineHeight: 1.8,
          overflowX: "auto",
        }}>
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGci...`}
        </pre>
        <div style={{ fontSize: "0.8rem", color: "#9ca3af", marginTop: 16 }}>
          Get these from: Supabase Dashboard → Project Settings → API
        </div>
        <button
          onClick={() => window.location.reload()}
          style={{
            marginTop: 20,
            padding: "9px 20px",
            borderRadius: 8,
            border: "none",
            background: "#111827",
            color: "#fff",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Reload after adding .env
        </button>
      </div>
    </div>
  );
}