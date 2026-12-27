import type { Metadata } from "next";
import { HelpGuide } from "@/components/helpGuide";

export const metadata: Metadata = {
  title: "Help",
};

export default function HelpPage() {
  return <HelpGuide />;
}
