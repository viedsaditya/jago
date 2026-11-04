import { NextRequest, NextResponse } from "next/server";
import { getPostgresInvoicesForExport } from "@/lib/postgres";
import { generateInvoicesExcelBuffer } from "@/lib/excel";

interface ExportFilters {
  search?: string;
  status?: string;
  invoiceType?: string;
  domInt?: string;
  incOut?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  invoiceNumbers?: string[];
}

/**
 * Human-readable label for the active tab filter
 * (All / Standard / Credit Note / Pending (N) / Posted (Y))
 */
function getFilterLabel(f: ExportFilters): string {
  const parts: string[] = [];
  if (f.invoiceType === "STANDARD") parts.push("Standard");
  else if (f.invoiceType === "CREDIT_NOTE") parts.push("Credit Note");
  if (f.status === "N") parts.push("Pending");
  else if (f.status === "Y") parts.push("Posted");
  return parts.length > 0 ? parts.join(" ") : "All";
}

function sanitizeForFileName(val: string): string {
  return val.replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
}

/** Local (server timezone) date as YYYY-MM-DD — avoids UTC day shift */
function getLocalDateString(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function buildExportResponse(f: ExportFilters) {
  const status = f.status || "ALL";
  const invoiceType = f.invoiceType || "ALL";
  const hasSelection = Array.isArray(f.invoiceNumbers) && f.invoiceNumbers.length > 0;

  const invoices = await getPostgresInvoicesForExport({
    search: f.search || undefined,
    status,
    invoiceType,
    domInt: f.domInt || "ALL",
    incOut: f.incOut || "ALL",
    date: f.date || undefined,
    startDate: f.startDate || undefined,
    endDate: f.endDate || undefined,
    invoiceNumbers: hasSelection ? f.invoiceNumbers : undefined,
  });

  const filterLabel = getFilterLabel({ status, invoiceType });
  const sheetName = hasSelection
    ? `${filterLabel} - Selected`
    : `${filterLabel} Invoices`;

  const buffer = generateInvoicesExcelBuffer(invoices, { sheetName });

  // File name follows the filtered date:
  //   JAGO_Invoices_<Filter>_<YYYY-MM-DD>.xlsx              (single date filter)
  //   JAGO_Invoices_<Filter>_<YYYY-MM-DD>_sd_<YYYY-MM-DD>.xlsx (date range filter)
  //   JAGO_Invoices_<Filter>_Semua_Tanggal_<today>.xlsx      (no date filter)
  const cleanDate = (d?: string) => (d ? d.split("T")[0] : undefined);
  const start = cleanDate(f.date || f.startDate);
  const end = cleanDate(f.date || f.endDate);

  let datePart: string;
  if (start && end && start !== end) datePart = `${start}_sd_${end}`;
  else if (start || end) datePart = (start || end) as string;
  else datePart = `Semua_Tanggal_${getLocalDateString()}`;

  const nameParts = ["JAGO_Invoices", sanitizeForFileName(filterLabel), datePart];
  if (f.search) nameParts.push("Search");
  if (hasSelection) nameParts.push(`Selected_${invoices.length}`);
  const fileName = `${nameParts.join("_")}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "X-Export-Count": String(invoices.length),
      "X-Export-Filter": filterLabel,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idsParam = searchParams.get("ids") || "";
    return await buildExportResponse({
      search: searchParams.get("search") || undefined,
      status: searchParams.get("status") || "ALL",
      invoiceType: searchParams.get("invoiceType") || "ALL",
      domInt: searchParams.get("domInt") || "ALL",
      incOut: searchParams.get("incOut") || "ALL",
      date: searchParams.get("date") || undefined,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      invoiceNumbers: idsParam
        ? idsParam.split(",").map((s) => s.trim()).filter(Boolean)
        : undefined,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ExportFilters;
    return await buildExportResponse(body);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
