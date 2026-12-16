import "./globals.css";

const SITE_URL = "https://exampilot-alpha.vercel.app";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ExamPilot – JEE, NEET, UPSC की तैयारी का AI साथी",
    template: "%s | ExamPilot",
  },
  description:
    "ExamPilot: JEE, NEET, UPSC और CUET के लिए AI स्टडी प्लेटफॉर्म। बैकलॉग क्लियर करने का डे-वाइज़ प्लानर और फोटो से डाउट सॉल्व। Exam तक की उड़ान।",
  applicationName: "ExamPilot",
  keywords: [
    "ExamPilot",
    "JEE preparation",
    "NEET preparation",
    "UPSC preparation",
    "CUET preparation",
    "AI doubt solver",
    "backlog planner",
    "study planner",
  ],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "ExamPilot",
    title: "ExamPilot – Exam तक की उड़ान",
    description:
      "JEE, NEET, UPSC और CUET के लिए AI बैकलॉग प्लानर और डाउट सॉल्वर।",
    locale: "hi_IN",
  },
  twitter: {
    card: "summary",
    title: "ExamPilot – Exam तक की उड़ान",
    description:
      "JEE, NEET, UPSC और CUET के लिए AI बैकलॉग प्लानर और डाउट सॉल्वर।",
  },
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&family=Mukta:wght@400;600&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
