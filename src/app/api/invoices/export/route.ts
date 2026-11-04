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

  // File name: JAGO_Invoices_<Filter>[_<Date>|_Selected_N]_<Today>.xlsx
  const today = new Date().toISOString().slice(0, 10);
  const nameParts = ["JAGO_Invoices", sanitizeForFileName(filterLabel)];
  const dateFilter = f.date || (f.startDate && f.startDate === f.endDate ? f.startDate : undefined);
  if (dateFilter) nameParts.push(`Tgl_${dateFilter.split("T")[0]}`);
  if (f.search) nameParts.push("Search");
  if (hasSelection) nameParts.push(`Selected_${invoices.length}`);
  nameParts.push(today);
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
