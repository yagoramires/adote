import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, DynaPuff } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const titulo = DynaPuff({ variable: "--font-titulo", subsets: ["latin"] });
const corpo = Atkinson_Hyperlegible_Next({ variable: "--font-corpo", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Adote",
  description: "Cães e gatos resgatados procurando um lar.",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${corpo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        {modal}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
