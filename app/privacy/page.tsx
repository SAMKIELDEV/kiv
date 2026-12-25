"use client";

import { AppNav } from "@/app/components/AppNav";

const sections = [
  {
    title: "Who runs Kiv",
    body: "Kiv is made by SAMKIEL Technologies Limited (RC 9540139), the data controller for your Kiv data. Questions: hello@samkiel.tech.",
  },
  {
    title: "What we collect",
    body: "Your SAMKIEL ID account details (name and email), the check-ins you write (mood, prompt response, note and factors), your reminder settings and timezone, and a push subscription if you enable notifications. We do not collect your location.",
  },
  {
    title: "Where it goes",
    body: "Sign-in is handled by SAMKIEL ID (accounts.samkiel.tech). Entries are stored in a Postgres database hosted by Neon. The app is hosted on Vercel, which also provides privacy-friendly page analytics. Reminder and weekly emails, only if you turn them on, are sent through Resend and never quote your journal text. The optional weekly AI reflection sends your recent moods and entry text to Groq to generate it; it is labelled as AI-generated in the app.",
  },
  {
    title: "Email is opt-in",
    body: "Email reminders and the weekly summary are off by default. You can turn each one on or off in Settings, and every email links back there.",
  },
  {
    title: "No data selling",
    body: "We never sell, rent or trade your personal data or journal entries. The processors above only handle data to run Kiv for you.",
  },
  {
    title: "Security",
    body: "Data is encrypted in transit (HTTPS) and at rest by our hosting and database providers. Journal pages and API responses are never stored in the service worker cache.",
  },
  {
    title: "Your rights",
    body: "Export everything Kiv holds about you as JSON from Settings at any time. Delete your Kiv data from Settings and it is removed from our database, including push subscriptions. Deleting Kiv data does not delete your SAMKIEL ID account; that is managed at accounts.samkiel.tech.",
  },
];

export default function PrivacyPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "var(--bg)",
        color: "var(--text-primary)",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
      }}
    >
      <AppNav variant="auth" />

      <main
        style={{
          maxWidth: "680px",
          margin: "0 auto",
          padding: "100px 24px 80px",
        }}
      >
        <h1
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontWeight: 800,
            fontSize: "34px",
            color: "var(--text-primary)",
            letterSpacing: "-0.5px",
            marginBottom: "8px",
          }}
        >
          Privacy Policy
        </h1>
        <p
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: "13px",
            color: "var(--text-secondary)",
            marginBottom: "48px",
          }}
        >
          Last updated: December 2026
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
          {sections.map((s) => (
            <section key={s.title}>
              <h2
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontWeight: 700,
                  fontSize: "16px",
                  color: "var(--text-primary)",
                  marginBottom: "10px",
                }}
              >
                {s.title}
              </h2>
              <p
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontSize: "15px",
                  color: "var(--text-secondary)",
                  lineHeight: 1.7,
                }}
              >
                {s.body}
              </p>
            </section>
          ))}
        </div>

        <div
          style={{
            marginTop: "64px",
            paddingTop: "24px",
            borderTop: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: "12px",
            color: "var(--text-secondary)",
          }}
        >
          <a
            href="/terms"
            style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}
          >
            Terms of Service →
          </a>
          <span>© {new Date().getFullYear()} SAMKIEL Technologies Limited, RC 9540139</span>
        </div>
      </main>
    </div>
  );
}
