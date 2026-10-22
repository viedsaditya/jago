import { NextRequest, NextResponse } from "next/server";
import { getPostgresInvoices, getPostgresStats } from "@/lib/postgres";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const status = searchParams.get("status") || "ALL";
    const invoiceType = searchParams.get("invoiceType") || "ALL";
    const domInt = searchParams.get("domInt") || "ALL";
    const incOut = searchParams.get("incOut") || "ALL";
    const date = searchParams.get("date") || undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "20", 10);

    const [invoicesResult, statsResult] = await Promise.allSettled([
      getPostgresInvoices({
        search,
        status,
        invoiceType,
        domInt,
        incOut,
        date,
        startDate,
        endDate,
        page,
        limit
      }),
      getPostgresStats()
    ]);

    const invoices = invoicesResult.status === "fulfilled" ? invoicesResult.value : { invoices: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 0 } };
    const stats = statsResult.status === "fulfilled" ? statsResult.value : null;
    const error = invoicesResult.status === "rejected" ? (invoicesResult.reason?.message || "Failed to query invoices") : null;

    return NextResponse.json({
      success: !error,
      data: invoices.invoices,
      pagination: invoices.pagination,
      stats,
      error
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
