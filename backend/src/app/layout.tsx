import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ALEN — አለን",
  description: "ALEN (\"we are here\"): preventing gender-based violence together — Amharic, Afaan Oromo, English.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Ethiopic:wght@400;600;700&display=swap"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
