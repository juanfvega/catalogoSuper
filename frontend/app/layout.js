import "./globals.css";

export const metadata = {
  title: "Catálogo | Supermercado",
  description: "Consultá los productos disponibles en nuestro catálogo.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
