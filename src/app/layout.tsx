import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, DynaPuff, Fraunces } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const titulo = Fraunces({ variable: "--font-titulo", subsets: ["latin"], axes: ["SOFT", "opsz"] });
// DynaPuff só no quintal 3D (classe .ludico em globals.css).
const ludica = DynaPuff({ variable: "--font-ludica", subsets: ["latin"] });
const corpo = Atkinson_Hyperlegible_Next({ variable: "--font-corpo", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Adote",
  description: "Cães e gatos resgatados procurando um lar.",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${ludica.variable} ${corpo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        {modal}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
