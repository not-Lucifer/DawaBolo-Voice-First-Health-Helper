import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import "./globals.css";

// Mukta: an Indian type family drawn for Devanagari and Latin together,
// open and round enough to stay readable for older eyes at large sizes.
const mukta = Mukta({
  variable: "--font-mukta",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DawaBol — Voice First Health Helper",
  description: "दवा बोल: दवा का पत्ता या रिपोर्ट दिखाइए, बोलकर पूछिए, और जवाब सुनिए।",
};

export const viewport: Viewport = {
  themeColor: "#06402f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi" className={mukta.variable}>
      <body>{children}</body>
    </html>
  );
}
