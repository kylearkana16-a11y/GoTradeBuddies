import { legalDocument, type LegalId } from "@/lib/legal";

/** Opens the full text in a new tab, so nothing already typed is lost. */
export function LegalLink({ id }: { id: LegalId }) {
  const { path, title } = legalDocument(id);
  return <a href={path} target="_blank" rel="noopener" className="text-foreground underline underline-offset-4">{title}</a>;
}
