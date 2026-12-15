import type { Metadata } from "next";
import "./globals.css";
import "./logo-fix.css";
import "./phase-one.css";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "/operaciones/tiendaspropias";

export const metadata: Metadata = {
  title: "Mi Gusto · Tiendas Propias",
  description: "Tablero de gestión para supervisores de Tiendas Propias",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: `${BASE_PATH}/favicon.svg`,
    shortcut: `${BASE_PATH}/favicon.svg`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}
