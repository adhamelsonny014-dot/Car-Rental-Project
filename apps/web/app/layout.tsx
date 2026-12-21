import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import { Nav } from "@/components/nav";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Car Rental", template: "%s | Car Rental" },
  description: "CS425 Car Rental Services Platform",
};

// Info pages (SSG) of every member, linked here so nobody needs to edit this file.
const FOOTER = [
  ["/fleet/categories", "Car categories"], // Member 1
  ["/bookings/cancellation-policy", "Cancellation policy"], // Member 2
  ["/payments/faq", "Payments FAQ"], // Member 3
  ["/billing/tax-rates", "Tax rates"], // Member 3
  ["/maintenance/inspection-checklist", "Inspection checklist"], // Member 4
  ["/insurance/coverage-guide", "Coverage guide"], // Member 5
  ["/loyalty/how-it-works", "Loyalty program"], // Member 6
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <Nav />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-line">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
              <nav aria-label="Information" className="flex flex-wrap gap-x-5 gap-y-2">
                {FOOTER.map(([href, label]) => (
                  <Link key={href} href={href} className="text-muted hover:text-foreground">
                    {label}
                  </Link>
                ))}
              </nav>
              <p className="text-xs text-muted">CS425 Car Rental · Cairo</p>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
