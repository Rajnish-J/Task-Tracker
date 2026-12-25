import type { Metadata } from "next";
import { Poppins, Ubuntu } from "next/font/google";

import { FontProvider } from "@/components/font-provider";
import { ChatProvider } from "@/components/chat/chat-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./globals.css";

const ubuntu = Ubuntu({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-ubuntu",
  display: "swap",
});

// Optional app font (Settings → Appearance). Not preloaded: the browser only
// downloads it once a user selects it and data-font="poppins" is applied.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Task Tracker",
  description: "Project-based task tracking with customizable Kanban boards.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${ubuntu.variable} ${poppins.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <FontProvider>
            <TooltipProvider>
              <ChatProvider>{children}</ChatProvider>
            </TooltipProvider>
            <Toaster />
          </FontProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
