import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS } from "@/lib/legal";

type Props = { params: Promise<{ document: string }> };
const find = async ({ params }: Props) => {
  const path = `/legal/${(await params).document}`;
  return LEGAL_DOCUMENTS.find((d) => d.path === path)?.id;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const id = await find(props);
  return id ? legalMetadata(id) : {};
}

export default async function LegalDocumentPage(props: Props) {
  const id = await find(props);
  if (!id) notFound();
  return <LegalPage id={id} />;
}
