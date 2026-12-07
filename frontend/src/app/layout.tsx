import "@xyflow/react/dist/style.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SimulationBanner } from "@/components/SimulationBanner";

export const metadata: Metadata = {
  title: "IT Career Compass",
  description: "Peta karir berbasis AI untuk mahasiswa Teknologi Informasi",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <SimulationBanner />
        {children}
      </body>
    </html>
  );
}
