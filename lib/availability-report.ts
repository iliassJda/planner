import { AVAILABILITY_STYLES, DAY_KEYS } from "@/help_functions";
import type { Availability, DayAvailability } from "@/types";

const HEADERS = [
  "Name",
  "Email",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Hours",
  "Comment",
];

/** One week of replies as a table: headers first, then a row per student. */
export function availabilityTable(
  replies: { name: string; email: string; reply: Availability }[],
): string[][] {
  return [
    HEADERS,
    ...replies.map(({ name, email, reply }) => [
      name,
      email,
      ...DAY_KEYS.map((day) => AVAILABILITY_STYLES[reply[day] as DayAvailability].label),
      String(reply.hours ?? 0),
      reply.comment ?? "",
    ]),
  ];
}

/**
 * Cells are quoted because comments contain commas and line breaks. A leading
 * =, +, - or @ would run as a formula in Excel, so those get an apostrophe. The
 * byte order mark makes Excel read accents correctly.
 */
export function toCsv(table: string[][]): string {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + table.map((row) => row.map(cell).join(",")).join("\r\n");
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

/** A standalone page for printing. Emails are left out to keep it on one sheet. */
export function toPrintHtml(title: string, table: string[][]): string {
  const cells = (row: string[], tag: "th" | "td") =>
    row
      .filter((_, i) => i !== HEADERS.indexOf("Email"))
      .map((value) => `<${tag}>${escapeHtml(value)}</${tag}>`)
      .join("");
  const [head, ...rows] = table;
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      @page { size: landscape; }
      body { font-family: Arial, sans-serif; margin: 12px; color: #111; }
      h1 { margin: 0 0 12px; font-size: 20px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; }
      th, td { border: 1px solid #d4d4d8; padding: 6px 8px; text-align: left; }
      th { background: #f4f4f5; }
      tr { page-break-inside: avoid; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <table>
      <thead><tr>${cells(head, "th")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${cells(row, "td")}</tr>`).join("")}</tbody>
    </table>
  </body>
</html>`;
}
