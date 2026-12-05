import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { getGrievanceForUser } from "@/lib/grievance-service";
import { formatIST } from "@/lib/working-days";

function pdfEscape(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildSimplePdf(lines: string[]): Buffer {
  const textOps = [
    "BT",
    "/F1 16 Tf",
    "50 780 Td",
    `(${pdfEscape(lines[0] || "")}) Tj`,
    "/F1 11 Tf",
    "0 -26 Td",
    ...lines.slice(1).flatMap((line) => [`(${pdfEscape(line)}) Tj`, "0 -18 Td"]),
    "ET",
  ].join("\n");

  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, "utf8")} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(out, "utf8"));
    out += obj;
  }
  const xrefPos = Buffer.byteLength(out, "utf8");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, "utf8");
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const g = await getGrievanceForUser(id, user);
    if (!g) throw new ApiError(404, "NOT_FOUND");

    const lines = [
      "GRIEVANCE ACKNOWLEDGEMENT LETTER",
      `Grievance Number: ${g.grievanceNumber}`,
      `Status: ${g.status} (Level ${g.currentLevel > 3 ? "Breached" : g.currentLevel})`,
      `Company: ${g.company?.name ?? "-"}`,
      `Raised By: ${g.raisedBy?.name ?? "-"} (${g.raisedBy?.email ?? "-"})`,
      `Package: ${g.package ? `${g.package.code} - ${g.package.name}` : "-"}`,
      `Category: ${g.category}`,
      `Subject: ${g.subject.slice(0, 80)}`,
      `Related Reference: ${g.relatedReference ?? "-"}`,
      `Amount Involved: ${g.amountInvolved != null ? String(g.amountInvolved) : "-"}`,
      `Submitted At: ${formatIST(g.submittedAt)}`,
      `Acknowledged At: ${g.acknowledgedAt ? formatIST(g.acknowledgedAt) : "Pending"}`,
      `Acknowledgement SLA Deadline: ${g.ackDeadline ? formatIST(g.ackDeadline) : "-"}`,
      `Original Resolution Deadline: ${formatIST(g.originalDeadline)}`,
      `Current Resolution Deadline: ${formatIST(g.currentDeadline)}`,
      `Assigned Officer: ${g.currentAssignee?.name ?? "-"}`,
    ];

    const pdf = buildSimplePdf(lines);
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${g.grievanceNumber}-acknowledgement.pdf"`,
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
