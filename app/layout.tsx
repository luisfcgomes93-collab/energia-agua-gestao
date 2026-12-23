import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Consumos & Contadores — Eletricidade e Água para Armazéns e Casas',
  description:
    'Sistema simples e rigoroso para gestão de contadores de eletricidade (kWh) e água (m³) em armazéns, casas e apartamentos, com notas de cobrança em PDF e conta corrente.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" className="dark">
      <body className={`${inter.className} bg-slate-950 text-slate-100 antialiased min-h-screen`}>
        {children}
      </body>
    </html>
  );
}
