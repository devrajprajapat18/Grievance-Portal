export const CATEGORY_LABELS: Record<string, string> = {
  PAYMENT_DELAY: "Payment Delay",
  RFI_INSPECTION_DELAY: "RFI / Inspection Delay",
  DRAWING_APPROVAL_DELAY: "Drawing Approval Delay",
  LAND_SITE_HINDRANCE: "Land / Site Hindrance",
  UTILITY_SHIFTING: "Utility Shifting",
  EXTENSION_OF_TIME: "Extension of Time",
  OTHER: "Other",
};

export const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  ACKNOWLEDGED: "Acknowledged",
  UNDER_REVIEW: "Under Review",
  AWAITING_CONTRACTOR: "Awaiting Contractor",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REOPENED: "Reopened",
  BREACHED: "Breached",
};

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrator",
  CONTRACTOR: "Contractor",
  L1_OFFICER: "L1 · Package Engineer",
  L2_OFFICER: "L2 · Project Director",
  L3_OFFICER: "L3 · Chief Engineer",
};

export function fmtIST(val: string | Date | null | undefined): string {
  if (!val) return "-";
  return (
    new Date(val).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }) + " IST"
  );
}

export function fmtINR(val: string | number | null | undefined): string {
  if (val == null || val === "") return "-";
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case "SUBMITTED":
      return "badge badge-blue";
    case "ACKNOWLEDGED":
      return "badge badge-indigo";
    case "UNDER_REVIEW":
      return "badge badge-cyan";
    case "AWAITING_CONTRACTOR":
      return "badge badge-amber";
    case "RESOLVED":
      return "badge badge-emerald";
    case "CLOSED":
      return "badge badge-slate";
    case "REOPENED":
      return "badge badge-orange";
    case "BREACHED":
      return "badge badge-red";
    default:
      return "badge";
  }
}

export function levelBadgeClass(level: number): string {
  if (level > 3) return "badge badge-red";
  if (level === 3) return "badge badge-orange";
  if (level === 2) return "badge badge-amber";
  return "badge badge-slate";
}
