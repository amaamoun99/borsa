"use client";

/** Last-resort fallback when the root layout itself fails (replaces the whole document). */
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#fff", color: "#0f172a", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, padding: 16 }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 18, fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ color: "#64748b", fontSize: 14 }}>Reloading usually fixes it. Your saved data is safe.</p>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 16, minHeight: 44, padding: "0 16px", borderRadius: 12, border: 0, background: "#16a34a", color: "#fff", fontWeight: 500, cursor: "pointer" }}
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}
