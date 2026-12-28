import type { Metadata } from "next";
import { legalDocument, type LegalId, OPERATOR } from "@/lib/legal";
import { LEGAL_TEXTS, type LegalBlock } from "@/lib/legal-texts";

/** A draft is kept out of search engines. */
export function legalMetadata(id: LegalId): Metadata {
  const { title, summary, approved } = legalDocument(id);
  return { title: `${title}${approved ? "" : " (draft)"} | GoTradeBuddies`, description: summary, robots: approved ? undefined : { index: false } };
}

const anchor = (index: number) => `section-${index + 1}`;

/** Until a text is approved and has a date from which it applies, the page says that it is a draft and not in force. */
export function LegalPage({ id }: { id: LegalId }) {
  const { title, summary, version, approved, effective, future } = legalDocument(id);
  const sections = LEGAL_TEXTS[id];
  const inForce = approved && effective;
  return (
    <article className="legal-text">
      <h1>{title}</h1>
      <p className="legal-summary">{summary}</p>
      <dl className="legal-facts">
        <div><dt>Status</dt><dd>{inForce ? "In force" : <span className="legal-draft">{future ? "Future draft" : "Draft"}, not in force</span>}</dd></div>
        <div><dt>Version</dt><dd>{version}</dd></div>
        <div><dt>Effective date</dt><dd>{inForce ? effective : "None yet"}</dd></div>
        <div><dt>Operator</dt><dd>{OPERATOR.legalName || "To be confirmed"}, {OPERATOR.country}</dd></div>
        <div><dt>Contact</dt><dd><a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></dd></div>
      </dl>
      {!inForce && (
        <p className="legal-notice" role="note">
          <strong>This is a draft awaiting legal review.</strong> It has not been approved and does not apply yet. {future ? "It describes plans, not something you can buy." : "You will be asked to accept the final text where that is needed."}
        </p>
      )}
      <details className="legal-contents">
        <summary>Contents</summary>
        <ol>{sections.map((s, i) => <li key={s.heading}><a href={`#${anchor(i)}`}>{s.heading}</a></li>)}</ol>
      </details>
      {sections.map((s, i) => (
        <section key={s.heading} id={anchor(i)} aria-labelledby={`${anchor(i)}-title`}>
          <h2 id={`${anchor(i)}-title`}>{i + 1}. {s.heading}</h2>
          {s.body.map((block, n) => <Block key={n} block={block} label={s.heading} />)}
        </section>
      ))}
    </article>
  );
}

function Block({ block, label }: { block: LegalBlock; label: string }) {
  if (typeof block === "string") return <p>{block}</p>;
  if ("list" in block) return <ul>{block.list.map((item) => <li key={item}>{item}</li>)}</ul>;
  // On a phone each row becomes a card, and every cell carries the heading of its column.
  return (
    <table aria-label={label}>
      <thead><tr>{block.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{block.rows.map((row) => <tr key={row[0]}>{row.map((cell, i) => <td key={i} data-label={block.head[i]}>{cell}</td>)}</tr>)}</tbody>
    </table>
  );
}
