import zlib from "zlib";
import { CargoInvoice } from "@/types/invoice";

/**
 * Compute CRC32 for a Buffer
 */
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal ZIP archive builder in memory for OpenXML (.xlsx)
 */
function createZipArchive(files: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localFileHeaders: Buffer[] = [];
  const centralDirectoryHeaders: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const uncompressedBuf =
      typeof file.content === "string" ? Buffer.from(file.content, "utf8") : file.content;
    const compressedBuf = zlib.deflateRawSync(uncompressedBuf);
    const fileCrc = crc32(uncompressedBuf);

    // Local file header (30 bytes + file name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed to extract (2.0)
    localHeader.writeUInt16LE(0, 6); // general purpose bit flag
    localHeader.writeUInt16LE(8, 8); // compression method: 8 (deflate)
    localHeader.writeUInt16LE(0, 10); // last mod file time
    localHeader.writeUInt16LE(0, 12); // last mod file date
    localHeader.writeUInt32LE(fileCrc, 14); // crc-32
    localHeader.writeUInt32LE(compressedBuf.length, 18); // compressed size
    localHeader.writeUInt32LE(uncompressedBuf.length, 22); // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26); // file name length
    localHeader.writeUInt16LE(0, 28); // extra field length

    localFileHeaders.push(localHeader, nameBuf, compressedBuf);

    // Central directory file header (46 bytes + file name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed to extract
    centralHeader.writeUInt16LE(0, 8); // general purpose bit flag
    centralHeader.writeUInt16LE(8, 10); // compression method: deflate
    centralHeader.writeUInt16LE(0, 12); // last mod time
    centralHeader.writeUInt16LE(0, 14); // last mod date
    centralHeader.writeUInt32LE(fileCrc, 16); // crc-32
    centralHeader.writeUInt32LE(compressedBuf.length, 20); // compressed size
    centralHeader.writeUInt32LE(uncompressedBuf.length, 24); // uncompressed size
    centralHeader.writeUInt16LE(nameBuf.length, 28); // file name length
    centralHeader.writeUInt16LE(0, 30); // extra field length
    centralHeader.writeUInt16LE(0, 32); // file comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal file attributes
    centralHeader.writeUInt32LE(0, 38); // external file attributes
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralDirectoryHeaders.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralDirectoryHeaders);
  const endOfCentralDir = Buffer.alloc(22);
  endOfCentralDir.writeUInt32LE(0x06054b50, 0); // signature
  endOfCentralDir.writeUInt16LE(0, 4); // number of this disk
  endOfCentralDir.writeUInt16LE(0, 6); // disk where central directory starts
  endOfCentralDir.writeUInt16LE(files.length, 8); // total entries on this disk
  endOfCentralDir.writeUInt16LE(files.length, 10); // total entries
  endOfCentralDir.writeUInt32LE(centralDirBuf.length, 12); // size of central directory
  endOfCentralDir.writeUInt32LE(offset, 16); // offset of start of central directory
  endOfCentralDir.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localFileHeaders, centralDirBuf, endOfCentralDir]);
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Strip invalid XML control characters
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

/**
 * Convert 0-based column index to Excel column letter (0 -> A, 25 -> Z, 26 -> AA)
 */
function getColumnLetter(colIdx: number): string {
  let temp = colIdx + 1;
  let letter = "";
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

function formatExcelDate(val: string | Date | null | undefined): string {
  if (!val) return "-";
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  } catch {
    return String(val);
  }
}

interface ColumnDef {
  header: string;
  width: number;
  type: "string" | "number" | "currency";
  getValue: (inv: CargoInvoice, idx: number) => string | number;
  sumKey?: keyof CargoInvoice;
}

const INVOICE_COLUMNS: ColumnDef[] = [
  { header: "No", width: 6, type: "number", getValue: (_, idx) => idx + 1 },
  { header: "Invoice No", width: 22, type: "string", getValue: (inv) => inv.no_invoice || "-" },
  { header: "Transaction Date", width: 18, type: "string", getValue: (inv) => formatExcelDate(inv.tanggal) },
  { header: "Invoice Type", width: 15, type: "string", getValue: (inv) => inv.invoice_type === "CREDIT_NOTE" ? "Credit Note" : "Standard" },
  { header: "Status", width: 12, type: "string", getValue: (inv) => inv.status === "Y" ? "Y (Posted)" : "N (Pending)" },
  { header: "SMU / AWB", width: 18, type: "string", getValue: (inv) => inv.smu || "-" },
  { header: "HAWB", width: 16, type: "string", getValue: (inv) => inv.hawb || "-" },
  { header: "Airline", width: 10, type: "string", getValue: (inv) => inv.kdairline || "-" },
  { header: "Flight No", width: 14, type: "string", getValue: (inv) => inv.flight_number || "-" },
  { header: "Origin", width: 10, type: "string", getValue: (inv) => inv.asal || "-" },
  { header: "Destination", width: 12, type: "string", getValue: (inv) => inv.tujuan || "-" },
  { header: "Dom / Int", width: 12, type: "string", getValue: (inv) => inv.dom_int || "-" },
  { header: "Inc / Out", width: 12, type: "string", getValue: (inv) => inv.inc_out || "-" },
  { header: "Cargo Nature", width: 22, type: "string", getValue: (inv) => inv.jenis_kargo || "-" },
  { header: "Pieces (Koli)", width: 14, type: "number", getValue: (inv) => Number(inv.koli || 0), sumKey: "koli" },
  { header: "Weight (Kg)", width: 14, type: "number", getValue: (inv) => Number(inv.berat || 0), sumKey: "berat" },
  { header: "Volume", width: 12, type: "number", getValue: (inv) => Number(inv.volume || 0), sumKey: "volume" },
  { header: "Days (Jml Hari)", width: 14, type: "number", getValue: (inv) => Number(inv.jml_hari || 0) },
  { header: "Tarif Kargo", width: 16, type: "currency", getValue: (inv) => Number(inv.tarif_kargo || 0) },
  { header: "Cargo Charge", width: 18, type: "currency", getValue: (inv) => Number(inv.cargo_chg || 0), sumKey: "cargo_chg" },
  { header: "Kade Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.kade || 0), sumKey: "kade" },
  { header: "Net Revenue (Excl. PPN)", width: 24, type: "currency", getValue: (inv) => Number(inv.total_pendapatan_tanpa_ppn || 0), sumKey: "total_pendapatan_tanpa_ppn" },
  { header: "PPN (VAT)", width: 18, type: "currency", getValue: (inv) => Number(inv.ppn_fee || 0), sumKey: "ppn_fee" },
  { header: "Materai Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.materai_fee || 0), sumKey: "materai_fee" },
  { header: "Gross Revenue (Incl. PPN)", width: 24, type: "currency", getValue: (inv) => Number(inv.total_pendapatan_dengan_ppn || 0), sumKey: "total_pendapatan_dengan_ppn" },
  { header: "PJT Handling Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.pjt_handling_fee || 0), sumKey: "pjt_handling_fee" },
  { header: "Rush Handling Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.rush_handling_fee || 0), sumKey: "rush_handling_fee" },
  { header: "Rush Service Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.rush_service_fee || 0), sumKey: "rush_service_fee" },
  { header: "Transhipment Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.transhipment_fee || 0), sumKey: "transhipment_fee" },
  { header: "Administration Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.administration_fee || 0), sumKey: "administration_fee" },
  { header: "Documents Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.documents_fee || 0), sumKey: "documents_fee" },
  { header: "Pecah PU Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.pecah_pu_fee || 0), sumKey: "pecah_pu_fee" },
  { header: "Cool/Cold Storage Fee", width: 20, type: "currency", getValue: (inv) => Number(inv.cool_cold_storage_fee || 0), sumKey: "cool_cold_storage_fee" },
  { header: "Strong Room Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.strong_room_fee || 0), sumKey: "strong_room_fee" },
  { header: "AC Room Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.ac_room_fee || 0), sumKey: "ac_room_fee" },
  { header: "DG Room Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.dg_room_fee || 0), sumKey: "dg_room_fee" },
  { header: "AVI Room Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.avi_room_fee || 0), sumKey: "avi_room_fee" },
  { header: "DG Check Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.dangerous_good_check_fee || 0), sumKey: "dangerous_good_check_fee" },
  { header: "Discount Fee", width: 16, type: "currency", getValue: (inv) => Number(inv.discount_fee || 0), sumKey: "discount_fee" },
  { header: "RKSP Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.rksp_fee || 0), sumKey: "rksp_fee" },
  { header: "HAWB Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.hawb_fee || 0), sumKey: "hawb_fee" },
  { header: "HAWB/MAWB Fee", width: 18, type: "currency", getValue: (inv) => Number(inv.hawb_mawb_fee || 0), sumKey: "hawb_mawb_fee" },
  { header: "CSC Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.csc_fee || 0), sumKey: "csc_fee" },
  { header: "Envirotainer Elec Fee", width: 20, type: "currency", getValue: (inv) => Number(inv.envirotainer_elec_fee || 0), sumKey: "envirotainer_elec_fee" },
  { header: "Additional Costs", width: 18, type: "currency", getValue: (inv) => Number(inv.additional_costs || 0), sumKey: "additional_costs" },
  { header: "NAWB Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.nawb_fee || 0), sumKey: "nawb_fee" },
  { header: "Barcode Fee", width: 15, type: "currency", getValue: (inv) => Number(inv.barcode_fee || 0), sumKey: "barcode_fee" },
  { header: "Cargo Development Fee", width: 22, type: "currency", getValue: (inv) => Number(inv.cargo_development_fee || 0), sumKey: "cargo_development_fee" },
  { header: "Dutiable Shipment Fee", width: 20, type: "currency", getValue: (inv) => Number(inv.dutiable_shipment_fee || 0), sumKey: "dutiable_shipment_fee" },
  { header: "FHL Fee", width: 14, type: "currency", getValue: (inv) => Number(inv.fhl_fee || 0), sumKey: "fhl_fee" },
  { header: "FWB Fee", width: 14, type: "currency", getValue: (inv) => Number(inv.fwb_fee || 0), sumKey: "fwb_fee" },
  { header: "Cargo Inspection Fee", width: 20, type: "currency", getValue: (inv) => Number(inv.cargo_inspection_report_fee || 0), sumKey: "cargo_inspection_report_fee" },
];

/**
 * Generates an OpenXML (.xlsx) Buffer from an array of CargoInvoice items
 */
export function generateInvoicesExcelBuffer(
  invoices: CargoInvoice[],
  options?: { sheetName?: string }
): Buffer {
  const sheetName = escapeXml(
    (options?.sheetName || "Cargo Invoices").replace(/[\[\]:*?/\\]/g, " ").slice(0, 31)
  );
  // Style indices in styles.xml:
  // 0: Default
  // 1: Header cell (Bold white text, Dark Navy fill #1E293B, border)
  // 2: Normal text cell (border)
  // 3: Number / Currency cell (#,##0, border)
  // 4: Summary / Total row label (Bold, Slate fill, border)
  // 5: Summary / Total row number (#,##0, Bold, Slate fill, border)

  const colsXml = INVOICE_COLUMNS.map(
    (col, i) => `<col min="${i + 1}" max="${i + 1}" width="${col.width}" customWidth="1"/>`
  ).join("");

  const rowsXml: string[] = [];

  // 1. Header Row (Row 1)
  const headerCells = INVOICE_COLUMNS.map((col, colIdx) => {
    const ref = `${getColumnLetter(colIdx)}1`;
    return `<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(col.header)}</t></is></c>`;
  }).join("");
  rowsXml.push(`<row r="1" ht="24" customHeight="1">${headerCells}</row>`);

  // Accumulate totals for summary row
  const totals: Record<number, number> = {};

  // 2. Data Rows
  invoices.forEach((inv, idx) => {
    const rowNum = idx + 2;
    const cells = INVOICE_COLUMNS.map((col, colIdx) => {
      const ref = `${getColumnLetter(colIdx)}${rowNum}`;
      const val = col.getValue(inv, idx);

      if (col.sumKey) {
        totals[colIdx] = (totals[colIdx] || 0) + Number(val || 0);
      }

      if (col.type === "number" || col.type === "currency") {
        const num = Number(val || 0);
        const styleIdx = colIdx === 0 ? 2 : 3;
        return `<c r="${ref}" s="${styleIdx}"><v>${isNaN(num) ? 0 : num}</v></c>`;
      } else {
        return `<c r="${ref}" t="inlineStr" s="2"><is><t>${escapeXml(String(val ?? ""))}</t></is></c>`;
      }
    }).join("");

    rowsXml.push(`<row r="${rowNum}" ht="19" customHeight="1">${cells}</row>`);
  });

  // 3. Summary / Total Row at bottom
  if (invoices.length > 0) {
    const totalRowNum = invoices.length + 2;
    const summaryCells = INVOICE_COLUMNS.map((col, colIdx) => {
      const ref = `${getColumnLetter(colIdx)}${totalRowNum}`;
      if (colIdx === 1) {
        return `<c r="${ref}" t="inlineStr" s="4"><is><t>TOTAL (${invoices.length} Invoices)</t></is></c>`;
      }
      if (col.sumKey) {
        const sumVal = totals[colIdx] || 0;
        return `<c r="${ref}" s="5"><v>${sumVal}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr" s="4"><is><t></t></is></c>`;
    }).join("");
    rowsXml.push(`<row r="${totalRowNum}" ht="22" customHeight="1">${summaryCells}</row>`);
  }

  const lastColLetter = getColumnLetter(INVOICE_COLUMNS.length - 1);
  const lastRowNum = invoices.length > 0 ? invoices.length + 2 : 1;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColLetter}${lastRowNum}"/>
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  <autoFilter ref="A1:${lastColLetter}${Math.max(1, invoices.length + 1)}"/>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0"/>
  </numFmts>
  <fonts count="3">
    <font>
      <sz val="10"/>
      <color rgb="FF0F172A"/>
      <name val="Calibri"/>
    </font>
    <font>
      <b/>
      <sz val="10"/>
      <color rgb="FFFFFFFF"/>
      <name val="Calibri"/>
    </font>
    <font>
      <b/>
      <sz val="10"/>
      <color rgb="FF0F172A"/>
      <name val="Calibri"/>
    </font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FF1E293B"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FFE2E8F0"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${sheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  return createZipArchive([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: stylesXml },
    { name: "xl/worksheets/sheet1.xml", content: sheetXml },
  ]);
}

