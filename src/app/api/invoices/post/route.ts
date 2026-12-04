import { NextRequest, NextResponse } from "next/server";
import {
  getPostgresInvoicesForExport,
  updatePostgresInvoiceStatus,
} from "@/lib/postgres";
import { getJagoApiConfig, postInvoicesToJagoApi } from "@/lib/jago-api";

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

    // 1. Ambil data lengkap 49 kolom dari PostgreSQL
    const invoices = await getPostgresInvoicesForExport({ invoiceNumbers });

    if (invoices.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Invoice tidak ditemukan di database lokal (${invoiceNumbers.join(", ")})`,
        },
        { status: 404 }
      );
    }

    // 2. Kirim setiap invoice ke JAGO API (multipart/form-data ke /api/invo_dtl_v2)
    const { insertEndpoint } = getJagoApiConfig();
    const apiResults = await postInvoicesToJagoApi(invoices);

    const succeededNumbers = apiResults
      .filter((r) => r.success)
      .map((r) => r.no_invoice);
    const failedResults = apiResults.filter((r) => !r.success);

    // 3. Update status di PostgreSQL ('Y') HANYA untuk invoice yang berhasil terkirim ke JAGO API
    let updatedCount = 0;
    if (succeededNumbers.length > 0) {
      const dbResult = await updatePostgresInvoiceStatus(
        succeededNumbers,
        targetStatus
      );
      updatedCount = dbResult.updatedCount;
    }

    const allSucceeded = failedResults.length === 0 && succeededNumbers.length > 0;
    const partialSuccess = succeededNumbers.length > 0 && failedResults.length > 0;

    let message: string;
    if (allSucceeded) {
      message = `Berhasil mengirim ${succeededNumbers.length} invoice ke JAGO API (${insertEndpoint}) & status diubah menjadi '${targetStatus}'.`;
    } else if (partialSuccess) {
      message = `${succeededNumbers.length} invoice berhasil dikirim ke JAGO API, ${failedResults.length} gagal.`;
    } else {
      const firstErr = failedResults[0]?.error || "Gagal mengirim ke JAGO API";
      message = `Gagal mengirim ${failedResults.length} invoice ke JAGO API: ${firstErr}`;
    }

    return NextResponse.json(
      {
        success: allSucceeded,
        partialSuccess,
        endpoint: insertEndpoint,
        message,
        error: allSucceeded ? undefined : message,
        updatedCount,
        failedCount: failedResults.length,
        invoiceNumbers: succeededNumbers,
        results: apiResults,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
