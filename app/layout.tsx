import type { Metadata } from "next";
import "./style.css";

export const metadata: Metadata = {
  title: "Bloomproof — Event Planning Studio",
  description: "Plan beautifully. Be ready for anything.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
