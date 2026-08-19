import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerkAppearance";

// Fraunces carries the editorial voice; its SOFT/WONK axes are dialled in
// via the .font-display rule in globals.css.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  axes: ["SOFT", "WONK", "opsz"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Het's Expenses",
  description: "Personal expense tracker with automatic bank sync",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider appearance={clerkAppearance}>
      <html lang="en">
        <body className={`${inter.variable} ${fraunces.variable} font-sans`}>
          <div className="min-h-screen">
            <Header />
            <main>{children}</main>
          </div>
        </body>
      </html>
    </ClerkProvider>
  );
}
