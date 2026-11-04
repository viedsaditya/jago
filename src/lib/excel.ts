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
 * Convert JS Date to valid MS-DOS Date & Time (16-bit each) for ZIP headers
 */
function getDosDateTime(d = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, d.getFullYear());
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = Math.floor(d.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Standard ZIP archive builder in memory for OpenXML (.xlsx)
 */
function createZipArchive(files: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localFileHeaders: Buffer[] = [];
  const centralDirectoryHeaders: Buffer[] = [];
  let offset = 0;
  const { dosTime, dosDate } = getDosDateTime();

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
    localHeader.writeUInt16LE(dosTime, 10); // valid MS-DOS time
    localHeader.writeUInt16LE(dosDate, 12); // valid MS-DOS date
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
    centralHeader.writeUInt16LE(dosTime, 12); // last mod time
    centralHeader.writeUInt16LE(dosDate, 14); // last mod date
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
  { header: "Status", width: 12, type: "string", getValue: (inv) => inv.status === "Y" ? "Y" : "N" },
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
 * Generates a fully editable, unlocked OpenXML (.xlsx) Buffer using a Shared Strings Table
 * and native Excel SUM formulas so users can freely edit, copy, paste, insert/delete rows, and reconcile data.
 */
export function generateInvoicesExcelBuffer(
  invoices: CargoInvoice[],
  options?: { sheetName?: string }
): Buffer {
  const rawSheetName = (options?.sheetName || "Cargo Invoices")
    .replace(/[\[\]:*?/\\]/g, " ")
    .trim()
    .slice(0, 31) || "Cargo Invoices";
  const sheetName = escapeXml(rawSheetName);

  // Shared Strings Table (SST) for 100% native Excel clipboard & editing compatibility
  const sharedStrings: string[] = [];
  const sharedStringMap = new Map<string, number>();
  let totalStringRefs = 0;

  function addSharedString(str: string): number {
    totalStringRefs++;
    const existing = sharedStringMap.get(str);
    if (existing !== undefined) return existing;
    const idx = sharedStrings.length;
    sharedStrings.push(str);
    sharedStringMap.set(str, idx);
    return idx;
  }

  const colsXml = INVOICE_COLUMNS.map(
    (col, i) => `<col min="${i + 1}" max="${i + 1}" width="${col.width}" customWidth="1"/>`
  ).join("");

  const rowsXml: string[] = [];
  const numCols = INVOICE_COLUMNS.length;
  const lastColLetter = getColumnLetter(numCols - 1);

  // 1. Header Row (Row 1)
  const headerCells = INVOICE_COLUMNS.map((col, colIdx) => {
    const ref = `${getColumnLetter(colIdx)}1`;
    const sstIdx = addSharedString(col.header);
    return `<c r="${ref}" s="1" t="s"><v>${sstIdx}</v></c>`;
  }).join("");
  rowsXml.push(`<row r="1" spans="1:${numCols}" ht="22" customHeight="1">${headerCells}</row>`);

  // Accumulate totals for cached formula values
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
        const safeNum = isNaN(num) ? 0 : num;
        const styleIdx = colIdx === 0 ? 2 : 3;
        return `<c r="${ref}" s="${styleIdx}"><v>${safeNum}</v></c>`;
      } else {
        const sstIdx = addSharedString(String(val ?? ""));
        return `<c r="${ref}" s="2" t="s"><v>${sstIdx}</v></c>`;
      }
    }).join("");

    rowsXml.push(`<row r="${rowNum}" spans="1:${numCols}">${cells}</row>`);
  });

  // 3. Summary / Total Row at bottom with live =SUM(...) Excel formulas
  if (invoices.length > 0) {
    const lastDataRow = invoices.length + 1;
    const totalRowNum = invoices.length + 2;
    const summaryCells = INVOICE_COLUMNS.map((col, colIdx) => {
      const colLetter = getColumnLetter(colIdx);
      const ref = `${colLetter}${totalRowNum}`;
      if (colIdx === 1) {
        const sstIdx = addSharedString(`TOTAL (${invoices.length} Invoices)`);
        return `<c r="${ref}" s="4" t="s"><v>${sstIdx}</v></c>`;
      }
      if (col.sumKey) {
        const sumVal = totals[colIdx] || 0;
        const formula = `SUM(${colLetter}2:${colLetter}${lastDataRow})`;
        return `<c r="${ref}" s="5"><f>${formula}</f><v>${sumVal}</v></c>`;
      }
      const emptyIdx = addSharedString("");
      return `<c r="${ref}" s="4" t="s"><v>${emptyIdx}</v></c>`;
    }).join("");
    rowsXml.push(`<row r="${totalRowNum}" spans="1:${numCols}" ht="21" customHeight="1">${summaryCells}</row>`);
  }

  const lastRowNum = invoices.length > 0 ? invoices.length + 2 : 1;

  // Note: Unconstrained, unlocked sheetView so Excel allows unrestricted Copy, Paste, Drag-Fill, Sort, and Row Edit
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${lastColLetter}${lastRowNum}"/>
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <selection activeCell="A1" sqref="A1"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join("")}</sheetData>
</worksheet>`;

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${totalStringRefs}" uniqueCount="${sharedStrings.length}">
${sharedStrings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join("")}
</sst>`;

  // Complete OpenXML stylesheet including <cellStyles> (required by Excel for Copy/Paste between cells/sheets)
  // and unlocked <protection locked="0"/> on all cell styles.
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0"/>
  </numFmts>
  <fonts count="3">
    <font>
      <sz val="11"/>
      <color rgb="FF000000"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color rgb="FFFFFFFF"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color rgb="FF000000"/>
      <name val="Calibri"/>
      <family val="2"/>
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
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0">
      <protection locked="0"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1">
      <alignment vertical="center"/>
      <protection locked="0"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1" applyProtection="1">
      <alignment vertical="center"/>
      <protection locked="0"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1" applyProtection="1">
      <alignment horizontal="right" vertical="center"/>
      <protection locked="0"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1">
      <alignment vertical="center"/>
      <protection locked="0"/>
    </xf>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1">
      <alignment horizontal="right" vertical="center"/>
      <protection locked="0"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews>
    <workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/>
  </bookViews>
  <sheets>
    <sheet name="${sheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
  <calcPr calcId="171027" fullCalcOnLoad="1"/>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const nowIso = new Date().toISOString();
  const corePropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator>JAGO Cargo Hub</dc:creator>
  <cp:lastModifiedBy>JAGO Cargo Hub</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;

  const appPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Microsoft Excel</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <Company>JAGO</Company>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0300</AppVersion>
</Properties>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

  return createZipArchive([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "docProps/core.xml", content: corePropsXml },
    { name: "docProps/app.xml", content: appPropsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: stylesXml },
    { name: "xl/sharedStrings.xml", content: sharedStringsXml },
    { name: "xl/worksheets/sheet1.xml", content: sheetXml },
  ]);
}
