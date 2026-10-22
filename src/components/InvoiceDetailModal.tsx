"use client";

import React, { useState } from "react";
import { CargoInvoice } from "@/types/invoice";
import { X, Copy, Check, FileText, CheckCircle2, AlertOctagon } from "lucide-react";

interface InvoiceDetailModalProps {
  invoice: CargoInvoice | null;
  onClose: () => void;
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

interface FieldItem {
  label: string;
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

export function InvoiceDetailModal({ invoice, onClose }: InvoiceDetailModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!invoice) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1200);
  };

  const isCN = invoice.invoice_type === "CREDIT_NOTE";

  const sections: SectionItem[] = [
    {
      title: "Identitas Invoice & Status",
      fields: [
        { label: "NO_INVOICE", val: invoice.no_invoice, copyable: true },
        { label: "TANGGAL", val: formatDate(invoice.tanggal) },
        { label: "SMU (AWB)", val: invoice.smu || "-", copyable: true },
        { label: "HAWB", val: invoice.hawb || "-", copyable: true },
        { label: "KDAIRLINE", val: invoice.kdairline || "-" },
        { label: "FLIGHT_NUMBER", val: invoice.flight_number || "-" },
        { label: "STATUS", val: invoice.status || "N", badge: true },
        { label: "INVOICE_TYPE", val: isCN ? "CREDIT_NOTE" : "STANDARD", isCN },
      ],
    },
    {
      title: "Data Penerbangan & Kargo",
      fields: [
        { label: "ASAL (ORI)", val: invoice.asal || "-" },
        { label: "TUJUAN (DES)", val: invoice.tujuan || "-" },
        { label: "DOM_INT", val: invoice.dom_int === "I" ? "International" : invoice.dom_int === "D" ? "Domestic" : invoice.dom_int || "-" },
        { label: "INC_OUT", val: invoice.inc_out === "I" ? "Inbound" : invoice.inc_out === "O" || invoice.inc_out === "E" ? "Outbound / Export" : invoice.inc_out || "-" },
        { label: "JENIS_KARGO", val: invoice.jenis_kargo || "-" },
        { label: "KOLI (PCS)", val: invoice.koli },
        { label: "BERAT (CWT)", val: `${invoice.berat} kg` },
        { label: "VOLUME (VOL)", val: invoice.volume !== null ? `${invoice.volume} m³` : "-" },
        { label: "JML_HARI", val: `${invoice.jml_hari} Hari` },
      ],
    },
    {
      title: "Rincian Pendapatan Utama",
      fields: [
        { label: "TOTAL_PENDAPATAN_TANPA_PPN", val: formatRupiah(invoice.total_pendapatan_tanpa_ppn), highlight: true, isCN },
        { label: "TOTAL_PENDAPATAN_DENGAN_PPN", val: formatRupiah(invoice.total_pendapatan_dengan_ppn), highlight: true, isCN },
        { label: "CARGO_CHG (Jasa Gudang + CGO)", val: formatRupiah(invoice.cargo_chg) },
        { label: "TARIF_KARGO", val: formatRupiah(invoice.tarif_kargo) },
        { label: "KADE", val: formatRupiah(invoice.kade) },
        { label: "PPN_FEE", val: formatRupiah(invoice.ppn_fee) },
        { label: "MATERAI_FEE", val: formatRupiah(invoice.materai_fee) },
        { label: "DISCOUNT_FEE (WAIVE)", val: formatRupiah(invoice.discount_fee) },
      ],
    },
    {
      title: "Handling & Ruangan Khusus",
      fields: [
        { label: "RUSH_HANDLING_FEE", val: formatRupiah(invoice.rush_handling_fee) },
        { label: "RUSH_SERVICE_FEE (Jasa Gud Rus)", val: formatRupiah(invoice.rush_service_fee) },
        { label: "DOCUMENTS_FEE", val: formatRupiah(invoice.documents_fee) },
        { label: "COOL_COLD_STORAGE_FEE", val: formatRupiah(invoice.cool_cold_storage_fee) },
        { label: "STRONG_ROOM_FEE", val: formatRupiah(invoice.strong_room_fee) },
        { label: "AC_ROOM_FEE", val: formatRupiah(invoice.ac_room_fee) },
        { label: "DG_ROOM_FEE", val: formatRupiah(invoice.dg_room_fee) },
        { label: "AVI_ROOM_FEE", val: formatRupiah(invoice.avi_room_fee) },
        { label: "DANGEROUS_GOOD_CHECK_FEE", val: formatRupiah(invoice.dangerous_good_check_fee) },
        { label: "PJT_HANDLING_FEE", val: formatRupiah(invoice.pjt_handling_fee) },
        { label: "TRANSHIPMENT_FEE", val: formatRupiah(invoice.transhipment_fee) },
        { label: "ADMINISTRATION_FEE", val: formatRupiah(invoice.administration_fee) },
        { label: "PECAH_PU_FEE", val: formatRupiah(invoice.pecah_pu_fee) },
        { label: "RKSP_FEE", val: formatRupiah(invoice.rksp_fee) },
      ],
    },
    {
      title: "Fee Dokumen & Biaya Tambahan",
      fields: [
        { label: "HAWB_FEE (SPLIT_MAWB)", val: formatRupiah(invoice.hawb_fee) },
        { label: "HAWB_MAWB_FEE", val: formatRupiah(invoice.hawb_mawb_fee) },
        { label: "CSC_FEE (CARGO_FEE)", val: formatRupiah(invoice.csc_fee) },
        { label: "ENVIROTAINER_ELEC_FEE", val: formatRupiah(invoice.envirotainer_elec_fee) },
        { label: "ADDITIONAL_COSTS (ACC)", val: formatRupiah(invoice.additional_costs) },
        { label: "NAWB_FEE", val: formatRupiah(invoice.nawb_fee) },
        { label: "BARCODE_FEE", val: formatRupiah(invoice.barcode_fee) },
        { label: "CARGO_DEVELOPMENT_FEE", val: formatRupiah(invoice.cargo_development_fee) },
        { label: "DUTIABLE_SHIPMENT_FEE (PVG)", val: formatRupiah(invoice.dutiable_shipment_fee) },
        { label: "FHL_FEE", val: formatRupiah(invoice.fhl_fee) },
        { label: "FWB_FEE", val: formatRupiah(invoice.fwb_fee) },
        { label: "CARGO_INSPECTION_REPORT_FEE", val: formatRupiah(invoice.cargo_inspection_report_fee) },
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
                  ? "bg-rose-950/80 border-rose-500/40 text-rose-300"
                  : "bg-blue-950/80 border-blue-500/40 text-blue-300"
              }`}
            >
              {isCN ? <AlertOctagon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white font-mono">{invoice.no_invoice}</h3>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded border ${
                    isCN
                      ? "bg-rose-950/80 text-rose-300 border-rose-500/40"
                      : "bg-blue-950/80 text-blue-300 border-blue-500/40"
                  }`}
                >
                  {isCN ? "Credit Note (-)" : "Invoice Standar"}
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded border bg-amber-950/80 text-amber-300 border-amber-500/40">
                  Status: {invoice.status || "N"}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 font-medium">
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
          <div>
            <span className="text-xs text-slate-300 font-medium block mb-1">Total Net (Tanpa PPN):</span>
            <span
              className={`font-mono text-base sm:text-lg font-bold ${
                isCN ? "text-rose-400" : "text-emerald-300"
              }`}
            >
              {formatRupiah(invoice.total_pendapatan_tanpa_ppn)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-300 font-medium block mb-1">Total Gross (Dengan PPN):</span>
            <span
              className={`font-mono text-base sm:text-lg font-bold ${
                isCN ? "text-rose-400" : "text-cyan-300"
              }`}
            >
              {formatRupiah(invoice.total_pendapatan_dengan_ppn)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-300 font-medium block mb-1">Jasa Gudang & Cargo Chg:</span>
            <span className="font-mono text-base sm:text-lg font-semibold text-white">
              {formatRupiah(invoice.cargo_chg)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-300 font-medium block mb-1">Koli & Berat:</span>
            <span className="font-mono text-base sm:text-lg font-semibold text-white">
              {invoice.koli} pcs • {invoice.berat} kg
            </span>
          </div>
        </div>

        {/* Scrollable Detail Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-xs">
          {sections.map((sec, secIdx) => (
            <div key={secIdx} className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40">
              <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/80 font-bold text-slate-100 text-xs sm:text-sm">
                {sec.title}
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sec.fields.map((f, fIdx) => (
                  <div
                    key={fIdx}
                    className="p-3 rounded-lg border border-slate-800 bg-slate-900/60 flex flex-col justify-between"
                  >
                    <span className="text-xs font-mono text-slate-400 uppercase tracking-wider mb-1 truncate">
                      {f.label}
                    </span>
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-sm font-mono font-medium truncate ${
                          f.highlight
                            ? f.isCN
                              ? "text-rose-300 font-bold text-base"
                              : "text-emerald-300 font-bold text-base"
                            : "text-slate-100"
                        }`}
                      >
                        {String(f.val)}
                      </span>
                      {f.copyable && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(String(f.val), f.label)}
                          className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
                          title="Salin"
                        >
                          {copiedKey === f.label ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-300 text-xs font-medium">
            49 Field Mapping Oracle ACC_BIL_INV / INV_NEW_TAB → PostgreSQL cargo_invoices
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
