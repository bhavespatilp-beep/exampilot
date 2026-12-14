import "./globals.css";

export const metadata = { title: "ExamPilot", description: "Exam तक की उड़ान" };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&family=Mukta:wght@400;600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
