import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { quorumLabel, quorumStatus, type QuorumCounts } from "@/lib/quorum";

/** Todo lo que lleva el acta de una asamblea (la ruta `/api/asambleas/[id]/acta` lo reúne y este archivo lo dibuja). */
export type ActaData = {
  title: string;
  kind: string;
  when: string;
  location: string | null;
  meetingUrl: string | null;
  description: string | null;
  chair: string | null;
  secretary: string | null;
  minutes: string | null;
  quorum: QuorumCounts;
  attendees: { unit: string; name: string; mode: string }[];
  proxies: { grantor: string; holder: string }[];
  polls: {
    question: string;
    description: string | null;
    mode: "secreta" | "nominal";
    open: boolean;
    closesAt: string | null;
    options: { label: string; votes: number }[];
    voted: number;
    totalUnits: number;
    voters: { unit: string; option: string }[];
  }[];
  generatedAt: string;
};

const MARGIN = 48;

/** El PDF usa la fuente estándar (Latin-1): se cambian los símbolos que no incluye. */
const safe = (s: string) =>
  s
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, "...");

/** Acta de asamblea en PDF (A4 vertical): datos, quórum, asistencia, poderes, votaciones, notas y firmas. */
export function buildActaPdf(a: ActaData): Buffer {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const textWidth = width - MARGIN * 2;
  let y = MARGIN;

  const ensure = (needed: number) => {
    if (y + needed > height - 50) {
      doc.addPage();
      y = MARGIN;
    }
  };
  const heading = (text: string) => {
    ensure(40);
    y += 8;
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(29, 78, 216);
    doc.text(safe(text), MARGIN, y);
    doc.setDrawColor(210).line(MARGIN, y + 4, width - MARGIN, y + 4);
    doc.setTextColor(0);
    y += 20;
  };
  const paragraph = (text: string, opts: { size?: number; bold?: boolean; color?: number } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal").setFontSize(opts.size ?? 10).setTextColor(opts.color ?? 0);
    for (const line of doc.splitTextToSize(safe(text), textWidth) as string[]) {
      ensure(14);
      doc.text(line, MARGIN, y);
      y += 13;
    }
    doc.setTextColor(0);
  };
  const table = (head: string[], body: string[][]) => {
    autoTable(doc, {
      head: [head],
      body,
      startY: y,
      margin: { left: MARGIN, right: MARGIN, bottom: 50 },
      styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
      headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [244, 247, 252] },
      showHead: "everyPage",
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  };

  // Encabezado
  doc.setFont("helvetica", "bold").setFontSize(18);
  doc.text("ACTA DE ASAMBLEA", MARGIN, y);
  y += 22;
  doc.setFontSize(13);
  for (const line of doc.splitTextToSize(safe(a.title), textWidth) as string[]) {
    doc.text(line, MARGIN, y);
    y += 16;
  }
  paragraph(`Asamblea ${a.kind}  ·  ${a.when}`, { color: 90 });
  if (a.location) paragraph(`Lugar: ${a.location}`, { color: 90 });
  if (a.meetingUrl) paragraph(`Enlace virtual: ${a.meetingUrl}`, { color: 90 });

  // Quórum
  const status = quorumStatus(a.quorum);
  heading("Quórum");
  paragraph(
    `${status.represented} de ${a.quorum.total} unidades representadas (${status.pct}%): ${a.quorum.present} presentes` +
      `${a.quorum.byProxy > 0 ? ` y ${a.quorum.byProxy} por poder` : ""}. Se exige más del ${a.quorum.requiredPct}%.`,
  );
  paragraph(quorumLabel(status) + ".", { bold: true });

  // Orden del día
  if (a.description) {
    heading("Orden del día");
    paragraph(a.description);
  }

  // Asistencia
  heading("Asistencia");
  if (a.attendees.length === 0) paragraph("No se registró asistencia.", { color: 90 });
  else table(["Unidad", "Asistente", "Modalidad"], a.attendees.map((r) => [r.unit, r.name, r.mode === "virtual" ? "Virtual" : "Presencial"]));

  if (a.proxies.length > 0) {
    heading("Poderes");
    table(["Unidad que otorga", "Apoderado"], a.proxies.map((p) => [p.grantor, p.holder]));
  }

  // Votaciones
  heading("Votaciones");
  if (a.polls.length === 0) paragraph("No hubo votaciones.", { color: 90 });
  a.polls.forEach((p, i) => {
    ensure(70);
    paragraph(`${i + 1}. ${p.question}`, { bold: true, size: 11 });
    if (p.description) paragraph(p.description, { color: 90 });
    paragraph(
      `${p.mode === "secreta" ? "Voto secreto" : "Voto nominal"} · ${p.open ? "Abierta" : "Cerrada"} · participaron ${p.voted} de ${p.totalUnits} unidades`,
      { color: 90, size: 9 },
    );
    const total = p.options.reduce((s, o) => s + o.votes, 0);
    table(["Opción", "Votos", "%"], p.options.map((o) => [o.label, String(o.votes), `${total ? Math.round((o.votes / total) * 100) : 0}%`]));
    if (p.mode === "nominal" && p.voters.length > 0) {
      paragraph("Voto de cada unidad:", { bold: true, size: 9 });
      table(["Unidad", "Voto"], p.voters.map((v) => [v.unit, v.option]));
    }
  });

  // Notas y decisiones
  if (a.minutes) {
    heading("Notas y decisiones");
    paragraph(a.minutes);
  }

  // Firmas
  ensure(110);
  y += 50;
  const half = (width - MARGIN * 2) / 2;
  doc.setDrawColor(0).line(MARGIN, y, MARGIN + half - 30, y).line(MARGIN + half + 30, y, width - MARGIN, y);
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.text(safe(a.chair || "Presidente de la asamblea"), MARGIN, y + 13);
  doc.text(safe(a.secretary || "Secretario(a)"), MARGIN + half + 30, y + 13);
  doc.setTextColor(120);
  doc.text("Presidente de la asamblea", MARGIN, y + 25);
  doc.text("Secretario(a)", MARGIN + half + 30, y + 25);

  // Pie con numeración
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(120);
    doc.text(`Nexum · generada el ${a.generatedAt}`, MARGIN, height - 24);
    doc.text(`Página ${i} de ${pages}`, width - MARGIN, height - 24, { align: "right" });
  }
  return Buffer.from(doc.output("arraybuffer"));
}
