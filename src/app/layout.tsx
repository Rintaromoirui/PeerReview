import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '演習実験相互評価フォーム | Interactive Evaluation',
  description: 'Unity授業用 演習実験相互評価フォーム',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>
        <main className="container">
          {children}
        </main>
      </body>
    </html>
  );
}
