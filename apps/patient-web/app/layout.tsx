import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppearanceProvider } from "../components/appearance-provider";
import { PatientShell } from "../components/patient-shell";
import { PwaRegistration } from "../components/pwa-registration";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SwasthyaSetu Patient",
    template: "%s | SwasthyaSetu",
  },
  description: "A clear, privacy-conscious starting point for the SwasthyaSetu patient journey.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <AppearanceProvider>
          <PwaRegistration />
          <PatientShell>{children}</PatientShell>
        </AppearanceProvider>
      </body>
    </html>
  );
}
