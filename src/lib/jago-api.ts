import { CargoInvoice } from "@/types/invoice";

export interface JagoPostResultItem {
  no_invoice: string;
  success: boolean;
  httpStatus: number;
  endpoint: string;
  response: unknown;
  error?: string;
}

export function getJagoApiConfig() {
  const baseUrl = (
    process.env.JAGO_API_BASE_URL || "https://lane.angkasapura2.co.id/dev"
  ).replace(/\/+$/, "");
  const usr = process.env.JAGO_API_USR || "";
  const psw = process.env.JAGO_API_PSW || "";

  return {
    baseUrl,
    insertEndpoint: `${baseUrl}/api/invo_dtl_v2`,
    voidEndpoint: `${baseUrl}/api/void_invo_dtl`,
    trackingEndpoint: `${baseUrl}/api/tracking`,
    usr,
    psw,
  };
}

/**
 * Formats invoice timestamp to JAGO API required format: "YYYY-MM-DD HH:mm"
 * Uses UTC getters because Oracle timestamps are stored as wall-clock UTC ISO strings.
 */
export function formatJagoDate(val: string | Date | null | undefined): string {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);

  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function toNumStr(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(Number(val))) return "0";
  return String(Number(val));
}

function toTextStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

/**
 * Builds the multipart/form-data payload matching JAGO API Document v1.0 (invo_dtl_v2)
 */
export function buildJagoInsertFormData(
  invoice: CargoInvoice,
  usr: string,
  psw: string
): FormData {
  const form = new FormData();

  form.append("USR", usr);
  form.append("PSW", psw);
  form.append("NO_INVOICE", toTextStr(invoice.no_invoice));
  form.append("TANGGAL", formatJagoDate(invoice.tanggal));
  form.append("SMU", toTextStr(invoice.smu));
  form.append("KDAIRLINE", toTextStr(invoice.kdairline));
  form.append("FLIGHT_NUMBER", toTextStr(invoice.flight_number));
  form.append("DOM_INT", toTextStr(invoice.dom_int));
  form.append("INC_OUT", toTextStr(invoice.inc_out));
  form.append("ASAL", toTextStr(invoice.asal));
  form.append("TUJUAN", toTextStr(invoice.tujuan));
  form.append("JENIS_KARGO", toTextStr(invoice.jenis_kargo));
  form.append("TARIF_KARGO", toNumStr(invoice.tarif_kargo));
  form.append("KOLI", toNumStr(invoice.koli));
  form.append("BERAT", toNumStr(invoice.berat));
  form.append("VOLUME", toNumStr(invoice.volume));
  form.append("JML_HARI", toNumStr(invoice.jml_hari));
  form.append("CARGO_CHG", toNumStr(invoice.cargo_chg));
  form.append("KADE", toNumStr(invoice.kade));
  form.append(
    "TOTAL_PENDAPATAN_TANPA_PPN",
    toNumStr(invoice.total_pendapatan_tanpa_ppn)
  );
  form.append(
    "TOTAL_PENDAPATAN_DENGAN_PPN",
    toNumStr(invoice.total_pendapatan_dengan_ppn)
  );
  form.append("PJT_HANDLING_FEE", toNumStr(invoice.pjt_handling_fee));
  form.append("RUSH_HANDLING_FEE", toNumStr(invoice.rush_handling_fee));
  form.append("RUSH_SERVICE_FEE", toNumStr(invoice.rush_service_fee));
  form.append("TRANSHIPMENT_FEE", toNumStr(invoice.transhipment_fee));
  form.append("ADMINISTRATION_FEE", toNumStr(invoice.administration_fee));
  form.append("DOCUMENTS_FEE", toNumStr(invoice.documents_fee));
  form.append("PECAH_PU_FEE", toNumStr(invoice.pecah_pu_fee));
  form.append("COOL_COLD_STORAGE_FEE", toNumStr(invoice.cool_cold_storage_fee));
  form.append("STRONG_ROOM_FEE", toNumStr(invoice.strong_room_fee));
  form.append("AC_ROOM_FEE", toNumStr(invoice.ac_room_fee));
  form.append("DG_ROOM_FEE", toNumStr(invoice.dg_room_fee));
  form.append("AVI_ROOM_FEE", toNumStr(invoice.avi_room_fee));
  form.append(
    "DANGEROUS_GOOD_CHECK_FEE",
    toNumStr(invoice.dangerous_good_check_fee)
  );
  form.append("DISCOUNT_FEE", toNumStr(invoice.discount_fee));
  form.append("RKSP_FEE", toNumStr(invoice.rksp_fee));
  form.append("HAWB", toTextStr(invoice.hawb));
  form.append("HAWB_FEE", toNumStr(invoice.hawb_fee));
  form.append("HAWB_MAWB_FEE", toNumStr(invoice.hawb_mawb_fee));
  form.append("CSC_FEE", toNumStr(invoice.csc_fee));
  form.append("ENVIROTAINER_ELEC_FEE", toNumStr(invoice.envirotainer_elec_fee));
  form.append("ADDITIONAL_COSTS", toNumStr(invoice.additional_costs));
  form.append("NAWB_FEE", toNumStr(invoice.nawb_fee));
  form.append("BARCODE_FEE", toNumStr(invoice.barcode_fee));
  form.append("CARGO_DEVELOPMENT_FEE", toNumStr(invoice.cargo_development_fee));
  form.append("DUTIABLE_SHIPMENT_FEE", toNumStr(invoice.dutiable_shipment_fee));
  form.append("FHL_FEE", toNumStr(invoice.fhl_fee));
  form.append("FWB_FEE", toNumStr(invoice.fwb_fee));
  form.append(
    "CARGO_INSPECTION_REPORT_FEE",
    toNumStr(invoice.cargo_inspection_report_fee)
  );
  form.append("MATERAI_FEE", toNumStr(invoice.materai_fee));
  form.append("PPN_FEE", toNumStr(invoice.ppn_fee));

  return form;
}

function isJagoResponseSuccess(httpStatus: number, parsed: unknown): boolean {
  if (httpStatus < 200 || httpStatus >= 300) return false;
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (obj.status !== undefined && obj.status !== null) {
      const statusStr = String(obj.status).trim().toLowerCase();
      if (statusStr === "200" || statusStr === "201" || statusStr === "ok" || statusStr === "success" || statusStr === "true") {
        return true;
      }
      return false;
    }
    if (typeof obj.message === "string") {
      const msgLower = obj.message.toLowerCase();
      if (msgLower.includes("error") || msgLower.includes("fail") || msgLower.includes("invalid") || msgLower.includes("unauthorized")) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Sends a single CargoInvoice to the Angkasa Pura II JAGO API (/api/invo_dtl_v2)
 */
export async function postInvoiceToJagoApi(
  invoice: CargoInvoice
): Promise<JagoPostResultItem> {
  const { insertEndpoint, usr, psw } = getJagoApiConfig();

  if (!usr || !psw) {
    return {
      no_invoice: invoice.no_invoice,
      success: false,
      httpStatus: 0,
      endpoint: insertEndpoint,
      response: null,
      error: "JAGO_API_USR atau JAGO_API_PSW belum diatur di file .env",
    };
  }

  const formData = buildJagoInsertFormData(invoice, usr, psw);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(insertEndpoint, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: unknown = rawText;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = rawText;
    }

    const ok = isJagoResponseSuccess(res.status, parsed);
    const errorMsg = ok
      ? undefined
      : typeof parsed === "object" && parsed !== null && "message" in parsed
      ? String((parsed as Record<string, unknown>).message)
      : typeof parsed === "string" && parsed.trim()
      ? parsed.slice(0, 300)
      : `HTTP ${res.status} ${res.statusText}`;

    return {
      no_invoice: invoice.no_invoice,
      success: ok,
      httpStatus: res.status,
      endpoint: insertEndpoint,
      response: parsed,
      error: errorMsg,
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Request timeout (30s) ke server JAGO API"
        : err instanceof Error
        ? err.message
        : String(err);

    return {
      no_invoice: invoice.no_invoice,
      success: false,
      httpStatus: 0,
      endpoint: insertEndpoint,
      response: null,
      error: msg,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Sends multiple invoices to JAGO API in controlled batches (concurrency = 5)
 */
export async function postInvoicesToJagoApi(
  invoices: CargoInvoice[]
): Promise<JagoPostResultItem[]> {
  const results: JagoPostResultItem[] = [];
  const batchSize = 5;

  for (let i = 0; i < invoices.length; i += batchSize) {
    const batch = invoices.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((inv) => postInvoiceToJagoApi(inv))
    );
    results.push(...batchResults);
  }

  return results;
}
