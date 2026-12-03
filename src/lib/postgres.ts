import { prisma } from "@/lib/prisma";
import { CargoInvoice } from "@/types/invoice";
import { Prisma } from "@prisma/client";

/**
 * Ensures database tables exist in PostgreSQL using Prisma
 */
export async function initPostgresTable(): Promise<{ success: boolean; message: string }> {
  try {
    // Quick probe to verify connection and table existence
    await prisma.$queryRaw`SELECT 1 FROM cargo_invoices LIMIT 1`;
    return { success: true, message: "Prisma schema is ready and connected." };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    // If table doesn't exist yet, we can create it via raw SQL fallback if needed
    if (msg.includes("does not exist") || msg.includes("cargo_invoices")) {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS cargo_invoices (
            no_invoice VARCHAR(50) PRIMARY KEY,
            tanggal TIMESTAMP(6),
            smu VARCHAR(50),
            kdairline VARCHAR(20),
            flight_number VARCHAR(30),
            dom_int VARCHAR(10),
            inc_out VARCHAR(10),
            asal VARCHAR(20),
            tujuan VARCHAR(20),
            jenis_kargo VARCHAR(150),
            tarif_kargo DECIMAL(18,2) DEFAULT 0,
            koli DECIMAL(14,2) DEFAULT 0,
            berat DECIMAL(18,2) DEFAULT 0,
            volume DECIMAL(18,2),
            jml_hari INTEGER DEFAULT 0,
            cargo_chg DECIMAL(18,2) DEFAULT 0,
            kade DECIMAL(18,2) DEFAULT 0,
            total_pendapatan_tanpa_ppn DECIMAL(18,2) DEFAULT 0,
            total_pendapatan_dengan_ppn DECIMAL(18,2) DEFAULT 0,
            pjt_handling_fee DECIMAL(18,2) DEFAULT 0,
            rush_handling_fee DECIMAL(18,2) DEFAULT 0,
            rush_service_fee DECIMAL(18,2) DEFAULT 0,
            transhipment_fee DECIMAL(18,2) DEFAULT 0,
            administration_fee DECIMAL(18,2) DEFAULT 0,
            documents_fee DECIMAL(18,2) DEFAULT 0,
            pecah_pu_fee DECIMAL(18,2) DEFAULT 0,
            cool_cold_storage_fee DECIMAL(18,2) DEFAULT 0,
            strong_room_fee DECIMAL(18,2) DEFAULT 0,
            ac_room_fee DECIMAL(18,2) DEFAULT 0,
            dg_room_fee DECIMAL(18,2) DEFAULT 0,
            avi_room_fee DECIMAL(18,2) DEFAULT 0,
            dangerous_good_check_fee DECIMAL(18,2) DEFAULT 0,
            discount_fee DECIMAL(18,2) DEFAULT 0,
            rksp_fee DECIMAL(18,2) DEFAULT 0,
            hawb VARCHAR(50),
            hawb_fee DECIMAL(18,2) DEFAULT 0,
            hawb_mawb_fee DECIMAL(18,2) DEFAULT 0,
            csc_fee DECIMAL(18,2) DEFAULT 0,
            envirotainer_elec_fee DECIMAL(18,2) DEFAULT 0,
            additional_costs DECIMAL(18,2) DEFAULT 0,
            nawb_fee DECIMAL(18,2) DEFAULT 0,
            barcode_fee DECIMAL(18,2) DEFAULT 0,
            cargo_development_fee DECIMAL(18,2) DEFAULT 0,
            dutiable_shipment_fee DECIMAL(18,2) DEFAULT 0,
            fhl_fee DECIMAL(18,2) DEFAULT 0,
            fwb_fee DECIMAL(18,2) DEFAULT 0,
            cargo_inspection_report_fee DECIMAL(18,2) DEFAULT 0,
            materai_fee DECIMAL(18,2) DEFAULT 0,
            ppn_fee DECIMAL(18,2) DEFAULT 0,
            status VARCHAR(10) DEFAULT 'N',
            invoice_type VARCHAR(20) DEFAULT 'STANDARD',
            created_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP
          );

          CREATE TABLE IF NOT EXISTS cargo_sync_logs (
            id SERIAL PRIMARY KEY,
            trigger_type VARCHAR(20) NOT NULL,
            total_fetched INTEGER DEFAULT 0,
            standard_count INTEGER DEFAULT 0,
            credit_note_count INTEGER DEFAULT 0,
            inserted_count INTEGER DEFAULT 0,
            skipped_count INTEGER DEFAULT 0,
            duration_ms INTEGER DEFAULT 0,
            status VARCHAR(20) DEFAULT 'SUCCESS',
            error_message TEXT,
            created_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_cargo_invoices_tanggal ON cargo_invoices(tanggal);
          CREATE INDEX IF NOT EXISTS idx_cargo_invoices_status ON cargo_invoices(status);
          CREATE INDEX IF NOT EXISTS idx_cargo_invoices_invoice_type ON cargo_invoices(invoice_type);
          CREATE INDEX IF NOT EXISTS idx_cargo_invoices_smu ON cargo_invoices(smu);
          CREATE INDEX IF NOT EXISTS idx_cargo_invoices_kdairline ON cargo_invoices(kdairline);
        `);
        return { success: true, message: "Table initialized via Prisma." };
      } catch (innerError: unknown) {
        return { success: false, message: innerError instanceof Error ? innerError.message : String(innerError) };
      }
    }
    return { success: false, message: msg };
  }
}

/**
 * Inserts invoices into PostgreSQL with Prisma ORM:
 * Uses createMany({ skipDuplicates: true }) which generates ON CONFLICT DO NOTHING.
 * If invoice exists, it is skipped without error.
 */
export async function insertInvoices(invoices: CargoInvoice[]): Promise<{ insertedCount: number; skippedCount: number }> {
  if (!invoices || invoices.length === 0) {
    return { insertedCount: 0, skippedCount: 0 };
  }

  await initPostgresTable();

  // Deduplicate array by no_invoice before batch insert to ensure unique keys
  const uniqueInvoicesMap = new Map<string, CargoInvoice>();
  for (const inv of invoices) {
    if (inv && inv.no_invoice) {
      uniqueInvoicesMap.set(inv.no_invoice.trim(), inv);
    }
  }
  const uniqueInvoices = Array.from(uniqueInvoicesMap.values());

  // Map to Prisma CreateManyInput
  const data: Prisma.CargoInvoiceCreateManyInput[] = uniqueInvoices.map((inv) => ({
    no_invoice: inv.no_invoice,
    tanggal: inv.tanggal ? new Date(inv.tanggal) : null,
    smu: inv.smu,
    kdairline: inv.kdairline,
    flight_number: inv.flight_number,
    dom_int: inv.dom_int,
    inc_out: inv.inc_out,
    asal: inv.asal,
    tujuan: inv.tujuan,
    jenis_kargo: inv.jenis_kargo,
    tarif_kargo: inv.tarif_kargo || 0,
    koli: inv.koli || 0,
    berat: inv.berat || 0,
    volume: inv.volume,
    jml_hari: inv.jml_hari || 0,
    cargo_chg: inv.cargo_chg || 0,
    kade: inv.kade || 0,
    total_pendapatan_tanpa_ppn: inv.total_pendapatan_tanpa_ppn || 0,
    total_pendapatan_dengan_ppn: inv.total_pendapatan_dengan_ppn || 0,
    pjt_handling_fee: inv.pjt_handling_fee || 0,
    rush_handling_fee: inv.rush_handling_fee || 0,
    rush_service_fee: inv.rush_service_fee || 0,
    transhipment_fee: inv.transhipment_fee || 0,
    administration_fee: inv.administration_fee || 0,
    documents_fee: inv.documents_fee || 0,
    pecah_pu_fee: inv.pecah_pu_fee || 0,
    cool_cold_storage_fee: inv.cool_cold_storage_fee || 0,
    strong_room_fee: inv.strong_room_fee || 0,
    ac_room_fee: inv.ac_room_fee || 0,
    dg_room_fee: inv.dg_room_fee || 0,
    avi_room_fee: inv.avi_room_fee || 0,
    dangerous_good_check_fee: inv.dangerous_good_check_fee || 0,
    discount_fee: inv.discount_fee || 0,
    rksp_fee: inv.rksp_fee || 0,
    hawb: inv.hawb,
    hawb_fee: inv.hawb_fee || 0,
    hawb_mawb_fee: inv.hawb_mawb_fee || 0,
    csc_fee: inv.csc_fee || 0,
    envirotainer_elec_fee: inv.envirotainer_elec_fee || 0,
    additional_costs: inv.additional_costs || 0,
    nawb_fee: inv.nawb_fee || 0,
    barcode_fee: inv.barcode_fee || 0,
    cargo_development_fee: inv.cargo_development_fee || 0,
    dutiable_shipment_fee: inv.dutiable_shipment_fee || 0,
    fhl_fee: inv.fhl_fee || 0,
    fwb_fee: inv.fwb_fee || 0,
    cargo_inspection_report_fee: inv.cargo_inspection_report_fee || 0,
    materai_fee: inv.materai_fee || 0,
    ppn_fee: inv.ppn_fee || 0,
    status: inv.status || "N", // Default 'N'
    invoice_type: inv.invoice_type || "STANDARD",
  }));

  // Prisma createMany with skipDuplicates: true in batches of 500 to prevent parameter limit overflow
  // In PostgreSQL, this generates: INSERT INTO cargo_invoices ... ON CONFLICT (no_invoice) DO NOTHING
  let insertedCount = 0;
  const chunkSize = 500;
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    const result = await prisma.cargoInvoice.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    insertedCount += result.count;
  }

  const skippedCount = uniqueInvoices.length - insertedCount;

  return {
    insertedCount,
    skippedCount,
  };
}

/**
 * Record a sync log entry in PostgreSQL using Prisma ORM
 */
export async function logSyncResult(params: {
  triggerType: "MANUAL" | "CRON" | "WEBHOOK";
  totalFetched: number;
  standardCount: number;
  creditNoteCount: number;
  insertedCount: number;
  skippedCount: number;
  durationMs: number;
  status: "SUCCESS" | "FAILED";
  errorMessage?: string;
}) {
  try {
    await prisma.cargoSyncLog.create({
      data: {
        trigger_type: params.triggerType,
        total_fetched: params.totalFetched,
        standard_count: params.standardCount,
        credit_note_count: params.creditNoteCount,
        inserted_count: params.insertedCount,
        skipped_count: params.skippedCount,
        duration_ms: params.durationMs,
        status: params.status,
        error_message: params.errorMessage || null,
      },
    });
  } catch (err) {
    console.error("[Prisma] Error writing sync log:", err);
  }
}

export interface InvoiceFilterOptions {
  search?: string;
  status?: string;
  invoiceType?: string;
  domInt?: string;
  incOut?: string;
  date?: string; // Single date filter (per date) e.g. YYYY-MM-DD
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

/**
 * Helper to build Prisma CargoInvoice where clause based on filter options
 */
export function buildInvoiceWhereClause(options?: InvoiceFilterOptions): Prisma.CargoInvoiceWhereInput {
  const where: Prisma.CargoInvoiceWhereInput = {};

  if (!options) return where;

  if (options.search) {
    const rawSearch = options.search;
    // Split by comma, semicolon, or newline to support multi-item search
    const tokens = rawSearch
      .split(/[,;\n]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    if (tokens.length === 1) {
      const s = tokens[0];
      where.OR = [
        { no_invoice: { contains: s, mode: "insensitive" } },
        { smu: { contains: s, mode: "insensitive" } },
        { kdairline: { contains: s, mode: "insensitive" } },
        { flight_number: { contains: s, mode: "insensitive" } },
        { hawb: { contains: s, mode: "insensitive" } },
      ];
    } else if (tokens.length > 1) {
      // Multiple items separated by comma: match ANY of the items across the fields
      where.OR = tokens.flatMap((token) => [
        { no_invoice: { contains: token, mode: "insensitive" } },
        { smu: { contains: token, mode: "insensitive" } },
        { kdairline: { contains: token, mode: "insensitive" } },
        { flight_number: { contains: token, mode: "insensitive" } },
        { hawb: { contains: token, mode: "insensitive" } },
      ]);
    }
  }

  if (options.status && options.status !== "ALL") {
    where.status = options.status;
  }

  if (options.invoiceType && options.invoiceType !== "ALL") {
    where.invoice_type = options.invoiceType;
  }

  if (options.domInt && options.domInt !== "ALL") {
    where.dom_int = options.domInt;
  }

  if (options.incOut && options.incOut !== "ALL") {
    where.inc_out = options.incOut;
  }

  const sDate = options.date || options.startDate;
  const eDate = options.date || options.endDate;

  if (sDate || eDate) {
    where.tanggal = {};
    if (sDate) {
      const cleanStart = sDate.split("T")[0];
      where.tanggal.gte = new Date(`${cleanStart}T00:00:00.000Z`);
    }
    if (eDate) {
      const cleanEnd = eDate.split("T")[0];
      const end = new Date(`${cleanEnd}T00:00:00.000Z`);
      end.setDate(end.getDate() + 1);
      where.tanggal.lt = end;
    }
  }

  return where;
}

/**
 * Query invoices stored in PostgreSQL using Prisma ORM
 */
export async function getPostgresInvoices(options?: InvoiceFilterOptions) {
  await initPostgresTable();

  const where = buildInvoiceWhereClause(options);

  const page = Math.max(1, options?.page || 1);
  const limit = Math.max(1, Math.min(100, options?.limit || 20));
  const skip = (page - 1) * limit;

  const [invoices, total] = await Promise.all([
    prisma.cargoInvoice.findMany({
      where,
      orderBy: [{ tanggal: "desc" }, { no_invoice: "desc" }],
      skip,
      take: limit,
    }),
    prisma.cargoInvoice.count({ where }),
  ]);

  // Convert Prisma Decimal to number for JSON response
  const serializedInvoices: CargoInvoice[] = invoices.map((inv) => ({
    no_invoice: inv.no_invoice,
    tanggal: inv.tanggal,
    smu: inv.smu,
    kdairline: inv.kdairline,
    flight_number: inv.flight_number,
    dom_int: inv.dom_int,
    inc_out: inv.inc_out,
    asal: inv.asal,
    tujuan: inv.tujuan,
    jenis_kargo: inv.jenis_kargo,
    tarif_kargo: Number(inv.tarif_kargo),
    koli: Number(inv.koli),
    berat: Number(inv.berat),
    volume: inv.volume !== null ? Number(inv.volume) : null,
    jml_hari: inv.jml_hari,
    cargo_chg: Number(inv.cargo_chg),
    kade: Number(inv.kade),
    total_pendapatan_tanpa_ppn: Number(inv.total_pendapatan_tanpa_ppn),
    total_pendapatan_dengan_ppn: Number(inv.total_pendapatan_dengan_ppn),
    pjt_handling_fee: Number(inv.pjt_handling_fee),
    rush_handling_fee: Number(inv.rush_handling_fee),
    rush_service_fee: Number(inv.rush_service_fee),
    transhipment_fee: Number(inv.transhipment_fee),
    administration_fee: Number(inv.administration_fee),
    documents_fee: Number(inv.documents_fee),
    pecah_pu_fee: Number(inv.pecah_pu_fee),
    cool_cold_storage_fee: Number(inv.cool_cold_storage_fee),
    strong_room_fee: Number(inv.strong_room_fee),
    ac_room_fee: Number(inv.ac_room_fee),
    dg_room_fee: Number(inv.dg_room_fee),
    avi_room_fee: Number(inv.avi_room_fee),
    dangerous_good_check_fee: Number(inv.dangerous_good_check_fee),
    discount_fee: Number(inv.discount_fee),
    rksp_fee: Number(inv.rksp_fee),
    hawb: inv.hawb,
    hawb_fee: Number(inv.hawb_fee),
    hawb_mawb_fee: Number(inv.hawb_mawb_fee),
    csc_fee: Number(inv.csc_fee),
    envirotainer_elec_fee: Number(inv.envirotainer_elec_fee),
    additional_costs: Number(inv.additional_costs),
    nawb_fee: Number(inv.nawb_fee),
    barcode_fee: Number(inv.barcode_fee),
    cargo_development_fee: Number(inv.cargo_development_fee),
    dutiable_shipment_fee: Number(inv.dutiable_shipment_fee),
    fhl_fee: Number(inv.fhl_fee),
    fwb_fee: Number(inv.fwb_fee),
    cargo_inspection_report_fee: Number(inv.cargo_inspection_report_fee),
    materai_fee: Number(inv.materai_fee),
    ppn_fee: Number(inv.ppn_fee),
    status: inv.status,
    invoice_type: inv.invoice_type as "STANDARD" | "CREDIT_NOTE",
    created_at: inv.created_at,
    updated_at: inv.updated_at,
  }));

  return {
    invoices: serializedInvoices,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Query all matching invoices for Excel export (no 100-row pagination cap)
 */
export async function getPostgresInvoicesForExport(
  options?: InvoiceFilterOptions & { invoiceNumbers?: string[] }
): Promise<CargoInvoice[]> {
  await initPostgresTable();

  const where = buildInvoiceWhereClause(options);
  if (options?.invoiceNumbers && options.invoiceNumbers.length > 0) {
    where.no_invoice = { in: options.invoiceNumbers };
  }

  const invoices = await prisma.cargoInvoice.findMany({
    where,
    orderBy: [{ tanggal: "desc" }, { no_invoice: "desc" }],
    take: 50000,
  });

  return invoices.map((inv) => ({
    no_invoice: inv.no_invoice,
    tanggal: inv.tanggal,
    smu: inv.smu,
    kdairline: inv.kdairline,
    flight_number: inv.flight_number,
    dom_int: inv.dom_int,
    inc_out: inv.inc_out,
    asal: inv.asal,
    tujuan: inv.tujuan,
    jenis_kargo: inv.jenis_kargo,
    tarif_kargo: Number(inv.tarif_kargo),
    koli: Number(inv.koli),
    berat: Number(inv.berat),
    volume: inv.volume !== null ? Number(inv.volume) : null,
    jml_hari: inv.jml_hari,
    cargo_chg: Number(inv.cargo_chg),
    kade: Number(inv.kade),
    total_pendapatan_tanpa_ppn: Number(inv.total_pendapatan_tanpa_ppn),
    total_pendapatan_dengan_ppn: Number(inv.total_pendapatan_dengan_ppn),
    pjt_handling_fee: Number(inv.pjt_handling_fee),
    rush_handling_fee: Number(inv.rush_handling_fee),
    rush_service_fee: Number(inv.rush_service_fee),
    transhipment_fee: Number(inv.transhipment_fee),
    administration_fee: Number(inv.administration_fee),
    documents_fee: Number(inv.documents_fee),
    pecah_pu_fee: Number(inv.pecah_pu_fee),
    cool_cold_storage_fee: Number(inv.cool_cold_storage_fee),
    strong_room_fee: Number(inv.strong_room_fee),
    ac_room_fee: Number(inv.ac_room_fee),
    dg_room_fee: Number(inv.dg_room_fee),
    avi_room_fee: Number(inv.avi_room_fee),
    dangerous_good_check_fee: Number(inv.dangerous_good_check_fee),
    discount_fee: Number(inv.discount_fee),
    rksp_fee: Number(inv.rksp_fee),
    hawb: inv.hawb,
    hawb_fee: Number(inv.hawb_fee),
    hawb_mawb_fee: Number(inv.hawb_mawb_fee),
    csc_fee: Number(inv.csc_fee),
    envirotainer_elec_fee: Number(inv.envirotainer_elec_fee),
    additional_costs: Number(inv.additional_costs),
    nawb_fee: Number(inv.nawb_fee),
    barcode_fee: Number(inv.barcode_fee),
    cargo_development_fee: Number(inv.cargo_development_fee),
    dutiable_shipment_fee: Number(inv.dutiable_shipment_fee),
    fhl_fee: Number(inv.fhl_fee),
    fwb_fee: Number(inv.fwb_fee),
    cargo_inspection_report_fee: Number(inv.cargo_inspection_report_fee),
    materai_fee: Number(inv.materai_fee),
    ppn_fee: Number(inv.ppn_fee),
    status: inv.status,
    invoice_type: inv.invoice_type as "STANDARD" | "CREDIT_NOTE",
    created_at: inv.created_at,
    updated_at: inv.updated_at,
  }));
}

/**
 * Update the status of one or more invoices in PostgreSQL (e.g. from 'N' to 'Y' when posted)
 */
export async function updatePostgresInvoiceStatus(
  invoiceNumbers: string[],
  newStatus: string = "Y"
): Promise<{ updatedCount: number; invoiceNumbers: string[] }> {
  await initPostgresTable();

  if (!invoiceNumbers || invoiceNumbers.length === 0) {
    return { updatedCount: 0, invoiceNumbers: [] };
  }

  const result = await prisma.cargoInvoice.updateMany({
    where: {
      no_invoice: { in: invoiceNumbers },
    },
    data: {
      status: newStatus,
      updated_at: new Date(),
    },
  });

  return {
    updatedCount: result.count,
    invoiceNumbers,
  };
}

/**
 * Get comprehensive statistics from PostgreSQL using Prisma ORM, matching active filters
 */
export async function getPostgresStats(options?: InvoiceFilterOptions) {
  await initPostgresTable();

  const isFiltered = Boolean(
    (options?.search && options.search.trim() !== "") ||
    (options?.date && options.date !== "") ||
    (options?.startDate && options.startDate !== "") ||
    (options?.endDate && options.endDate !== "") ||
    (options?.status && options.status !== "ALL") ||
    (options?.invoiceType && options.invoiceType !== "ALL") ||
    (options?.domInt && options.domInt !== "ALL") ||
    (options?.incOut && options.incOut !== "ALL")
  );

  const where = buildInvoiceWhereClause(options);

  // Where without invoice_type filter for breakdown cards
  const whereWithoutType = { ...where };
  delete whereWithoutType.invoice_type;

  // Where without status filter for breakdown cards
  const whereWithoutStatus = { ...where };
  delete whereWithoutStatus.status;

  const [
    totalInvoices,
    pendingNCount,
    processedYCount,
    standardCount,
    creditNoteCount,
    aggregations,
    recentSyncLogs,
  ] = await Promise.all([
    prisma.cargoInvoice.count({ where }),
    prisma.cargoInvoice.count({ where: { ...whereWithoutStatus, status: "N" } }),
    prisma.cargoInvoice.count({ where: { ...whereWithoutStatus, status: "Y" } }),
    prisma.cargoInvoice.count({ where: { ...whereWithoutType, invoice_type: "STANDARD" } }),
    prisma.cargoInvoice.count({ where: { ...whereWithoutType, invoice_type: "CREDIT_NOTE" } }),
    prisma.cargoInvoice.aggregate({
      where,
      _sum: {
        total_pendapatan_tanpa_ppn: true,
        total_pendapatan_dengan_ppn: true,
        cargo_chg: true,
        berat: true,
        koli: true,
      },
      _max: {
        tanggal: true,
      },
    }),
    prisma.cargoSyncLog.findMany({
      orderBy: { created_at: "desc" },
      take: 5,
    }),
  ]);

  return {
    isFiltered,
    totalInvoices,
    pendingNCount,
    processedYCount,
    standardCount,
    creditNoteCount,
    totalRevenueNet: Number(aggregations._sum.total_pendapatan_tanpa_ppn || 0),
    totalRevenueGross: Number(aggregations._sum.total_pendapatan_dengan_ppn || 0),
    totalCargoChg: Number(aggregations._sum.cargo_chg || 0),
    totalWeight: Number(aggregations._sum.berat || 0),
    totalPieces: Number(aggregations._sum.koli || 0),
    latestInvoiceDate: aggregations._max.tanggal,
    recentSyncLogs,
  };
}

/**
 * Test PostgreSQL connectivity using Prisma ORM
 */
export async function testPostgresConnection(): Promise<{ success: boolean; message: string; version?: string }> {
  try {
    const res = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version()`;
    return {
      success: true,
      message: "PostgreSQL Connected (Prisma ORM)",
      version: res?.[0]?.version,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, message: msg };
  }
}
