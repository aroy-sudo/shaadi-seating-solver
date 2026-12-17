import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="en">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
