/**
 * Branded PDF/Print export utility for Chiefs Pursuit Surplus ERP
 * 
 * Uses browser print dialog for physical printing and Blob download for PDF saving.
 * All documents include the Chiefs logo, Times New Roman 12pt font, and professional layout.
 */

import { LOGO_SRC } from "./logo";

export interface ExportOptions {
  title: string;
  subtitle?: string;
  /** Extra info rows: [{label, value}] shown in the header meta block */
  meta?: { label: string; value: string }[];
  /** HTML table or content to render in the body */
  bodyHtml: string;
  /** Footer text */
  footer?: string;
  /** If true, triggers browser print dialog. If false (default), downloads as HTML file */
  print?: boolean;
  filename?: string;
}

const BASE_CSS = `
  @page { size: letter; margin: 0.75in; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    color: #1a1a1a;
    background: #fff;
    line-height: 1.5;
  }
  h1 { font-size: 18pt; font-weight: bold; }
  h2 { font-size: 14pt; font-weight: bold; margin-top: 14pt; margin-bottom: 6pt; }
  h3 { font-size: 12pt; font-weight: bold; margin-top: 10pt; margin-bottom: 4pt; }
  p { margin-bottom: 6pt; }
  .header { display: flex; align-items: flex-start; justify-content: space-between; border-bottom: 2pt solid #1A2744; padding-bottom: 12pt; margin-bottom: 16pt; }
  .header-left { display: flex; align-items: center; gap: 14pt; }
  .logo { height: 60pt; width: auto; }
  .company-name { font-size: 16pt; font-weight: bold; color: #1A2744; }
  .company-tagline { font-size: 9pt; color: #666; }
  .doc-title { text-align: right; }
  .doc-title h1 { font-size: 20pt; color: #1A2744; }
  .doc-title .doc-number { font-size: 11pt; color: #555; margin-top: 3pt; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24pt; border: 1pt solid #ccc; padding: 10pt 14pt; margin-bottom: 16pt; background: #f9f9f9; }
  .meta-item { display: flex; gap: 8pt; align-items: baseline; padding: 2pt 0; }
  .meta-label { font-weight: bold; color: #555; white-space: nowrap; min-width: 100pt; }
  .meta-value { color: #1a1a1a; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16pt; font-size: 11pt; }
  th { background: #1A2744; color: #fff; text-align: left; padding: 6pt 8pt; font-weight: bold; }
  th.right { text-align: right; }
  td { padding: 5pt 8pt; border-bottom: 0.5pt solid #ddd; vertical-align: top; }
  td.right { text-align: right; }
  tr:nth-child(even) td { background: #f5f5f5; }
  .totals-block { margin-left: auto; width: 260pt; border: 1pt solid #ccc; padding: 10pt 14pt; margin-bottom: 16pt; }
  .totals-row { display: flex; justify-content: space-between; padding: 3pt 0; border-bottom: 0.5pt solid #eee; font-size: 11pt; }
  .totals-row:last-child { border-bottom: none; font-weight: bold; font-size: 13pt; border-top: 1.5pt solid #1A2744; padding-top: 6pt; margin-top: 4pt; }
  .totals-label { color: #444; }
  .totals-value { font-weight: bold; }
  .grand-total .totals-value { color: #1A2744; font-size: 14pt; }
  .section-header { background: #f0f0f0; border-left: 3pt solid #1A2744; padding: 5pt 10pt; margin-bottom: 8pt; font-weight: bold; font-size: 11pt; }
  .notes-box { border: 1pt solid #ddd; padding: 8pt 12pt; font-size: 11pt; color: #333; margin-bottom: 12pt; min-height: 40pt; }
  .upfit-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4pt; }
  .upfit-item { background: #eef; border: 0.5pt solid #99b; padding: 3pt 6pt; font-size: 10pt; }
  .badge { display: inline-block; padding: 1pt 5pt; border-radius: 2pt; font-size: 10pt; font-weight: bold; }
  .badge-approved { background: #d1fae5; color: #065f46; }
  .badge-pending { background: #fef3c7; color: #92400e; }
  .badge-sent { background: #dbeafe; color: #1e40af; }
  .badge-rejected { background: #fee2e2; color: #991b1b; }
  .payment-section { margin-bottom: 14pt; }
  .payment-row { display: flex; justify-content: space-between; padding: 3pt 0; font-size: 11pt; border-bottom: 0.5pt solid #eee; }
  .footer { margin-top: 24pt; padding-top: 8pt; border-top: 0.5pt solid #ccc; font-size: 9pt; color: #888; text-align: center; }
  .page-break { page-break-before: always; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
  }
`;

function buildHtml(opts: ExportOptions): string {
  const statusBadge = (status: string) => {
    const cls = { approved: "badge-approved", pending_review: "badge-pending", sent: "badge-sent", rejected: "badge-rejected" }[status] || "badge-pending";
    return `<span class="badge ${cls}">${status?.replace(/_/g, " ")?.toUpperCase() || ""}</span>`;
  };

  const metaRows = (opts.meta || []).map(m =>
    `<div class="meta-item"><span class="meta-label">${m.label}:</span><span class="meta-value">${m.value || "—"}</span></div>`
  ).join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${opts.title}</title>
<style>${BASE_CSS}</style>
</head>
<body>
  <div class="header">
    <div class="header-left">
      <img src="${LOGO_SRC}" class="logo" alt="Chiefs Pursuit Surplus" />
      <div>
        <div class="company-name">Chiefs Pursuit Surplus</div>
        <div class="company-tagline">Fleet Upfitting Operations</div>
      </div>
    </div>
    <div class="doc-title">
      <h1>${opts.title}</h1>
      ${opts.subtitle ? `<div class="doc-number">${opts.subtitle}</div>` : ""}
    </div>
  </div>
  ${metaRows ? `<div class="meta-grid">${metaRows}</div>` : ""}
  ${opts.bodyHtml}
  <div class="footer">${opts.footer || `Generated by Chiefs Pursuit Surplus ERP · ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`}</div>
</body>
</html>`;
}

/** Open print dialog for physical printing */
export function printDocument(opts: ExportOptions): void {
  const html = buildHtml(opts);
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site.");
    return;
  }
  win.document.write(html);
  win.document.close();
  win.onload = () => { win.focus(); win.print(); };
}

/** Download as HTML file (opens in browser as print-ready document) */
export function downloadDocument(opts: ExportOptions): void {
  const html = buildHtml(opts);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${opts.filename || opts.title.replace(/\s+/g, "_")}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Helper: format currency */
export function fmtCurrency(n: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
}

/** Build a standard line-items table HTML */
export function buildLineItemsTable(
  items: {
    partNumber?: string;
    description: string;
    qty: number;
    unitPrice: number;
    discount?: number;
    discountType?: string;
    lineTotal: number;
    techNotes?: string;
  }[],
  showTechNotes = false,
  hidePrices = false,
): string {
  const cols = showTechNotes
    ? `<th>Part #</th><th>Description</th><th class="right">Qty</th>${!hidePrices ? `<th class="right">Unit Price</th><th class="right">Discount</th><th class="right">Total</th>` : ""}<th>Tech Notes</th>`
    : `<th>Part #</th><th>Description</th><th class="right">Qty</th>${!hidePrices ? `<th class="right">Unit Price</th><th class="right">Discount</th><th class="right">Total</th>` : ""}`;

  const rows = items.map(item => {
    const discStr = item.discount
      ? item.discountType === "pct" ? `${item.discount}%` : fmtCurrency(item.discount)
      : "—";
    return `<tr>
      <td style="font-family:monospace;font-size:10pt;">${item.partNumber || "—"}</td>
      <td>${item.description}</td>
      <td class="right">${item.qty}</td>
      ${!hidePrices ? `<td class="right">${fmtCurrency(item.unitPrice)}</td><td class="right">${discStr}</td><td class="right"><strong>${fmtCurrency(item.lineTotal)}</strong></td>` : ""}
      ${showTechNotes ? `<td style="color:#555;font-style:italic;">${item.techNotes || "—"}</td>` : ""}
    </tr>`;
  }).join("");

  return `<table><thead><tr>${cols}</tr></thead><tbody>${rows}</tbody></table>`;
}

/** Build totals block HTML */
export function buildTotalsBlock(rows: { label: string; value: number; isGrandTotal?: boolean }[]): string {
  const rowsHtml = rows.map(r =>
    `<div class="totals-row${r.isGrandTotal ? " grand-total" : ""}">
      <span class="totals-label">${r.label}</span>
      <span class="totals-value">${fmtCurrency(r.value)}</span>
    </div>`
  ).join("");
  return `<div class="totals-block">${rowsHtml}</div>`;
}
