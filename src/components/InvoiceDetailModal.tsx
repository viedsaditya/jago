"use client";

import React, { useState } from "react";
import { CargoInvoice } from "@/types/invoice";
import { X, Copy, Check, FileText, CheckCircle2, AlertOctagon, Send, Loader2 } from "lucide-react";

interface InvoiceDetailModalProps {
  invoice: CargoInvoice | null;
  onClose: () => void;
  onPostSuccess?: () => void;
}

function formatRupiah(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Rp 0";
  const num = Number(val);
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(abs);
  return isNeg ? `-${formatted}` : formatted;
}

function formatDate(val: string | Date | null | undefined): string {
  if (!val) return "-";
  try {
    const d = new Date(val);
    return d.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return String(val);
  }
}

function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(Number(val))) return "0";
  return new Intl.NumberFormat("id-ID").format(Number(val));
}

interface FieldItem {
  title: string;
  sqlKey?: string;
  val: string | number;
  copyable?: boolean;
  badge?: boolean;
  highlight?: boolean;
  isCN?: boolean;
}

interface SectionItem {
  title: string;
  fields: FieldItem[];
}

export function InvoiceDetailModal({ invoice, onClose, onPostSuccess }: InvoiceDetailModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  if (!invoice) return null;

  const handlePostThisInvoice = async () => {
    setIsPosting(true);
    setPostError(null);
    try {
      const res = await fetch("/api/invoices/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceNumbers: [invoice.no_invoice], status: "Y" }),
      });
      const data = await res.json();
      if (data.success) {
        if (onPostSuccess) onPostSuccess();
        onClose();
      } else {
        setPostError(data.error || "Gagal memproses post invoice.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPostError(msg);
    } finally {
      setIsPosting(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1200);
  };

  const isCN = invoice.invoice_type === "CREDIT_NOTE";

  const sections: SectionItem[] = [
    {
      title: "1. Identitas Invoice & Status",
      fields: [
        { title: "No. Invoice", sqlKey: "NO_INVOICE", val: invoice.no_invoice, copyable: true },
        { title: "Tanggal Transaksi", sqlKey: "TANGGAL", val: formatDate(invoice.tanggal) },
        { title: "SMU / Air Waybill", sqlKey: "SMU", val: invoice.smu || "-", copyable: true },
        { title: "House AWB", sqlKey: "HAWB", val: invoice.hawb || "-", copyable: true },
        { title: "Maskapai", sqlKey: "KDAIRLINE", val: invoice.kdairline || "-" },
        { title: "Nomor Flight", sqlKey: "FLIGHT_NUMBER", val: invoice.flight_number || "-" },
        { title: "Status Posting", sqlKey: "STATUS", val: invoice.status === "Y" ? "Y (Terposting)" : "N (Pending)", badge: true },
        { title: "Tipe Transaksi", sqlKey: "INVOICE_TYPE", val: isCN ? "Credit Note (-)" : "Standar (+)", isCN },
      ],
    },
    {
      title: "2. Data Penerbangan & Kargo",
      fields: [
        { title: "Asal (Origin)", sqlKey: "ASAL", val: invoice.asal || "-" },
        { title: "Tujuan (Destination)", sqlKey: "TUJUAN", val: invoice.tujuan || "-" },
        { title: "Tipe Rute", sqlKey: "DOM_INT", val: invoice.dom_int === "I" ? "International" : invoice.dom_int === "D" ? "Domestic" : invoice.dom_int || "-" },
        { title: "Arah Muatan", sqlKey: "INC_OUT", val: invoice.inc_out === "I" ? "Inbound" : invoice.inc_out === "O" || invoice.inc_out === "E" ? "Outbound / Export" : invoice.inc_out || "-" },
        { title: "Jenis Kargo", sqlKey: "JENIS_KARGO", val: invoice.jenis_kargo || "-" },
        { title: "Jumlah Koli", sqlKey: "KOLI", val: `${formatNumber(invoice.koli)} pcs` },
        { title: "Berat Bersih (CWT)", sqlKey: "BERAT", val: `${formatNumber(invoice.berat)} kg` },
        { title: "Volume (Volumetric)", sqlKey: "VOLUME", val: invoice.volume !== null ? `${invoice.volume} m³` : "-" },
        { title: "Lama Hari Simpan", sqlKey: "JML_HARI", val: `${invoice.jml_hari} Hari` },
      ],
    },
    {
      title: "3. Rincian Pendapatan Utama",
      fields: [
        { title: "Pendapatan Bersih (Net)", sqlKey: "TOTAL_PENDAPATAN_TANPA_PPN", val: formatRupiah(invoice.total_pendapatan_tanpa_ppn), highlight: true, isCN },
        { title: "Total Bruto (Gross)", sqlKey: "TOTAL_PENDAPATAN_DENGAN_PPN", val: formatRupiah(invoice.total_pendapatan_dengan_ppn), highlight: true, isCN },
        { title: "Jasa Gudang (Cargo Chg)", sqlKey: "CARGO_CHG", val: formatRupiah(invoice.cargo_chg) },
        { title: "Tarif Kargo Dasar", sqlKey: "TARIF_KARGO", val: formatRupiah(invoice.tarif_kargo) },
        { title: "Kade", sqlKey: "KADE", val: formatRupiah(invoice.kade) },
        { title: "Pajak PPN (Fee)", sqlKey: "PPN_FEE", val: formatRupiah(invoice.ppn_fee) },
        { title: "Bea Materai", sqlKey: "MATERAI_FEE", val: formatRupiah(invoice.materai_fee) },
        { title: "Diskon / Waive", sqlKey: "DISCOUNT_FEE", val: formatRupiah(invoice.discount_fee) },
      ],
    },
    {
      title: "4. Jasa Penanganan & Ruangan Khusus",
      fields: [
        { title: "Rush Handling", sqlKey: "RUSH_HANDLING_FEE", val: formatRupiah(invoice.rush_handling_fee) },
        { title: "Rush Service", sqlKey: "RUSH_SERVICE_FEE", val: formatRupiah(invoice.rush_service_fee) },
        { title: "Fee Dokumen", sqlKey: "DOCUMENTS_FEE", val: formatRupiah(invoice.documents_fee) },
        { title: "Cool / Cold Storage", sqlKey: "COOL_COLD_STORAGE_FEE", val: formatRupiah(invoice.cool_cold_storage_fee) },
        { title: "Strong Room Fee", sqlKey: "STRONG_ROOM_FEE", val: formatRupiah(invoice.strong_room_fee) },
        { title: "AC Room Fee", sqlKey: "AC_ROOM_FEE", val: formatRupiah(invoice.ac_room_fee) },
        { title: "DG Room Fee", sqlKey: "DG_ROOM_FEE", val: formatRupiah(invoice.dg_room_fee) },
        { title: "AVI Room Fee (Hewan)", sqlKey: "AVI_ROOM_FEE", val: formatRupiah(invoice.avi_room_fee) },
        { title: "Pemeriksaan DG", sqlKey: "DANGEROUS_GOOD_CHECK_FEE", val: formatRupiah(invoice.dangerous_good_check_fee) },
        { title: "PJT Handling Fee", sqlKey: "PJT_HANDLING_FEE", val: formatRupiah(invoice.pjt_handling_fee) },
        { title: "Transhipment Fee", sqlKey: "TRANSHIPMENT_FEE", val: formatRupiah(invoice.transhipment_fee) },
        { title: "Administrasi", sqlKey: "ADMINISTRATION_FEE", val: formatRupiah(invoice.administration_fee) },
        { title: "Pecah PU Fee", sqlKey: "PECAH_PU_FEE", val: formatRupiah(invoice.pecah_pu_fee) },
        { title: "RKSP Fee", sqlKey: "RKSP_FEE", val: formatRupiah(invoice.rksp_fee) },
      ],
    },
    {
      title: "5. Dokumen Elektronik & Biaya Lainnya",
      fields: [
        { title: "HAWB Fee (Split MAWB)", sqlKey: "HAWB_FEE", val: formatRupiah(invoice.hawb_fee) },
        { title: "HAWB / MAWB Fee", sqlKey: "HAWB_MAWB_FEE", val: formatRupiah(invoice.hawb_mawb_fee) },
        { title: "Cargo Service Chg (CSC)", sqlKey: "CSC_FEE", val: formatRupiah(invoice.csc_fee) },
        { title: "Envirotainer Electricity", sqlKey: "ENVIROTAINER_ELEC_FEE", val: formatRupiah(invoice.envirotainer_elec_fee) },
        { title: "Additional Costs (ACC)", sqlKey: "ADDITIONAL_COSTS", val: formatRupiah(invoice.additional_costs) },
        { title: "NAWB Fee", sqlKey: "NAWB_FEE", val: formatRupiah(invoice.nawb_fee) },
        { title: "Barcode Fee", sqlKey: "BARCODE_FEE", val: formatRupiah(invoice.barcode_fee) },
        { title: "Cargo Development", sqlKey: "CARGO_DEVELOPMENT_FEE", val: formatRupiah(invoice.cargo_development_fee) },
        { title: "Dutiable Shipment (PVG)", sqlKey: "DUTIABLE_SHIPMENT_FEE", val: formatRupiah(invoice.dutiable_shipment_fee) },
        { title: "FHL Message Fee", sqlKey: "FHL_FEE", val: formatRupiah(invoice.fhl_fee) },
        { title: "FWB Message Fee", sqlKey: "FWB_FEE", val: formatRupiah(invoice.fwb_fee) },
        { title: "Cargo Inspection Report", sqlKey: "CARGO_INSPECTION_REPORT_FEE", val: formatRupiah(invoice.cargo_inspection_report_fee) },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl border flex items-center justify-center ${
                isCN
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
                  : "bg-blue-500/15 border-blue-500/40 text-blue-300"
              }`}
            >
              {isCN ? <AlertOctagon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white font-mono">{invoice.no_invoice}</h3>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    isCN
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                      : "bg-blue-500/15 text-blue-300 border-blue-500/40"
                  }`}
                >
                  {isCN ? "Credit Note (-)" : "Invoice Standar"}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    invoice.status === "Y"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/40"
                  }`}
                >
                  Status: {invoice.status || "N"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-medium">
                SMU: <span className="font-mono text-white font-semibold">{invoice.smu || "-"}</span> • Tanggal: {formatDate(invoice.tanggal)}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Highlight KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 border-b border-slate-800 bg-slate-950/80 text-xs shrink-0">
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-xs text-slate-400 font-medium block mb-1">Pendapatan Net:</span>
            <span
              className={`font-mono text-base sm:text-lg font-bold block truncate ${
                isCN ? "text-rose-400" : "text-emerald-400"
              }`}
            >
              {formatRupiah(invoice.total_pendapatan_tanpa_ppn)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-xs text-slate-400 font-medium block mb-1">Total Gross (PPN):</span>
            <span
              className={`font-mono text-base sm:text-lg font-bold block truncate ${
                isCN ? "text-rose-400" : "text-cyan-300"
              }`}
            >
              {formatRupiah(invoice.total_pendapatan_dengan_ppn)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-xs text-slate-400 font-medium block mb-1">Jasa Gudang (CGO):</span>
            <span className="font-mono text-base sm:text-lg font-bold text-white block truncate">
              {formatRupiah(invoice.cargo_chg)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-xs text-slate-400 font-medium block mb-1">Koli & Berat:</span>
            <span className="font-mono text-base sm:text-lg font-bold text-white block truncate">
              {formatNumber(invoice.koli)} pcs • {formatNumber(invoice.berat)} kg
            </span>
          </div>
        </div>

        {/* Scrollable Detail Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-xs">
          {sections.map((sec, secIdx) => (
            <div key={secIdx} className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40">
              <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/90 font-bold text-slate-200 text-xs sm:text-sm">
                {sec.title}
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sec.fields.map((f, fIdx) => {
                  const isZeroRupiah = f.val === "Rp 0";
                  return (
                    <div
                      key={fIdx}
                      className="p-3 rounded-lg border border-slate-800 bg-slate-900/70 flex flex-col justify-between hover:border-slate-700 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-semibold text-slate-300 truncate">
                          {f.title}
                        </span>
                        {f.sqlKey && (
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-950 px-1.5 py-0.2 rounded border border-slate-800 shrink-0">
                            {f.sqlKey}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-1">
                        <span
                          className={`text-sm font-mono truncate ${
                            f.highlight
                              ? f.isCN
                                ? "text-rose-400 font-bold text-base"
                                : "text-emerald-400 font-bold text-base"
                              : isZeroRupiah
                              ? "text-slate-500 font-medium"
                              : "text-white font-semibold"
                          }`}
                        >
                          {String(f.val)}
                        </span>
                        {f.copyable && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(String(f.val), f.title)}
                            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                            title={`Salin ${f.title}`}
                          >
                            {copiedKey === f.title ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-slate-300 text-xs font-medium">
              49 Field Mapping Oracle ACC_BIL_INV / INV_NEW_TAB → PostgreSQL cargo_invoices
            </span>
            {postError && (
              <span className="text-rose-400 font-medium">({postError})</span>
            )}
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            {invoice.status === "N" && (
              <button
                type="button"
                onClick={handlePostThisInvoice}
                disabled={isPosting}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer border border-emerald-400/40"
                title="Post invoice ini (status N akan berubah menjadi Y)"
              >
                {isPosting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Memposting...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Post Invoice (Ubah ke Status Y)</span>
                  </>
                )}
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-all cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
