import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "DEADZONE — Enter. Fight. Survive.",
  description:
    "Competitive 3D Tactical Multiplayer First-Person & Third-Person Arena Shooter powered by WebGL2 PBR and Server-Authoritative PostgreSQL Networking.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#07090E] text-slate-100 antialiased selection:bg-rose-600 selection:text-white">
        {children}
      </body>
    </html>
  );
}
