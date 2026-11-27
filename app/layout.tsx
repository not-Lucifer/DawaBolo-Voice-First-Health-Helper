import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

const notoDeva = Noto_Sans_Devanagari({
  variable: "--font-noto-deva",
  subsets: ["devanagari", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DawaBol — Voice First Health Helper",
  description:
    "दवा बोल: दवा का पत्ता या रिपोर्ट दिखाइए, बोलकर पूछिए, और जवाब सुनिए।",
};

export const viewport: Viewport = {
  themeColor: "#14122b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi" className={`${notoSans.variable} ${notoDeva.variable}`}>
      <body>{children}</body>
    </html>
  );
}
