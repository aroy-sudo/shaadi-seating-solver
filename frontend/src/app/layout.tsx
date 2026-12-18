import type { Metadata } from "next";
import { JetBrains_Mono, Manrope } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { ResolverProvider } from "@/context/ResolverProvider";
import { ShaadiProvider } from "@/context/ShaadiProvider";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Shaadi Seating Solver — Winter Wedding Banquet Planner",
  description:
    "OR-Tools CP-SAT + AWS Step Functions seating optimizer for 400 guests across thermal zones, wheelchair accessibility, family cohesion, and late-RSVP chaos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased min-h-screen font-sans bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <ResolverProvider>
          <ShaadiProvider>
            <AppShell>{children}</AppShell>
          </ShaadiProvider>
        </ResolverProvider>
      </body>
    </html>
  );
}
