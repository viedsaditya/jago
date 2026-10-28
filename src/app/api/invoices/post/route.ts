import { NextRequest, NextResponse } from "next/server";
import { updatePostgresInvoiceStatus } from "@/lib/postgres";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const invoiceNumbers: string[] = Array.isArray(body.invoiceNumbers)
      ? body.invoiceNumbers
      : body.no_invoice
      ? [body.no_invoice]
      : [];
    const targetStatus = body.status || "Y";

    if (invoiceNumbers.length === 0) {
      return NextResponse.json(
        { success: false, error: "Tidak ada invoice yang dipilih untuk di-post" },
        { status: 400 }
      );
    }

    const result = await updatePostgresInvoiceStatus(invoiceNumbers, targetStatus);

    return NextResponse.json({
      success: true,
      message: `Berhasil mem-post ${result.updatedCount} invoice (status berubah menjadi ${targetStatus})`,
      updatedCount: result.updatedCount,
      invoiceNumbers: result.invoiceNumbers,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
