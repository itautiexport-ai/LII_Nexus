import type { TemplateCell, TemplateSheet } from "./ShippingInvoiceController";

export interface FormField {
  id: string;
  label: string;
  row: number;
  col: number;
  cellKey: string;
  isFormula?: boolean;
  isMultiline?: boolean;
  unit?: string;
}

export interface FormTableColumn {
  key: string;
  col: number;
  label: string;
  shortLabel: string;
  groupLabel?: string;
  isFormula?: boolean;
  isNumeric?: boolean;
}

export interface FormTableRow {
  row: number;
  isTotal?: boolean;
  totalLabel?: string;
  isEmptyTemplate?: boolean;
}

export interface FormTable {
  id: string;
  title: string;
  headerRows: number[];
  startRow: number;
  endRow: number;
  minCol: number;
  maxCol: number;
  columns: FormTableColumn[];
  rows: FormTableRow[];
}

export interface FormBlock {
  type: "section" | "table";
  id: string;
  title: string;
  orderRow: number;
  fields?: FormField[];
  table?: FormTable;
}

export interface SheetFormSchema {
  sheetName: string;
  title?: string;
  logoSrc?: string;
  blocks: FormBlock[];
}

interface MergeRange {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

const UNIT_RE = /^(USD|EUR|GBP|INR|KGS?|CTNS?|CBM|PCS|NOS|MT|LBS|SET|SETS)$/i;
const ERROR_RE = /^#(REF|VALUE|NAME|N\/A|DIV\/0|NUM|NULL)!?$/i;
const TOTAL_ROW_RE = /^\s*(grand\s*total|sub\s*total|subtotal|total)\s*:?\s*$/i;
const DOC_TITLE_RE = /^\s*(commercial\s+invoice|proforma\s+invoice|tax\s+invoice|packing\s+list|export\s+invoice|shipping\s+instruction)\s*$/i;
const TABLE_HEADER_KEYWORD_RE =
  /(article|description|size|color|colour|quantit|qty|price|amount|carton|ctn|po\s*no|sku|weight|g\/wt|n\/wt|cbm|measurement|item|unit|rate|hsn|container|prepack|storage|part\s*no|sr\.?\s*no|s\.?\s*no)/i;
const KNOWN_INLINE_LABEL_RE =
  /^(invoice\s*no|our\s*invoice\s*no|date|port\s*of\s*loading|port\s*of\s*discharge|incoterm|incorterm|currency|country\s*of\s*origin|mode\s*of\s*shipping|shipment\s*date|payment\s*terms|beneficiary|advising\s*bank|address|swift\s*code|a\/c\s*no|account\s*no|iban\s*no|composition|tariff\s*code|hsn\s*code|container\s*no|line\s*seal\s*no|unit\s*seal\s*no|discount|disccount|total\s*amount|amount\s*for|certificate\s*of\s*origin|certificates|to|buyer|consignee|notify\s*party|exporter|shipper|total\s*gross\s*weight|total\s*net\s*weight|measurement|number\s*of\s*cartons|gross\s*weight|net\s*weight|total\s*number\s*of\s*cartons|total\s*gross\s*weight|total\s*net\s*weight|eori\s*no|gstn|iec|rex|vessel|voyage|bl\s*no|awb\s*no|fob|cif)\b/i;

function cleanText(raw?: string): string {
  return String(raw || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function cleanLabel(raw: string): string {
  return cleanText(raw)
    .replace(/\n+/g, " ")
    .replace(/\s*:\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isErrorText(text: string): boolean {
  return ERROR_RE.test(text.trim()) || text.includes("#REF!");
}

function isNumericLike(text: string): boolean {
  const t = text.replace(/,/g, "").trim();
  return t !== "" && /^-?\d+(\.\d+)?$/.test(t);
}

function isLabelCellText(text: string): boolean {
  const t = cleanText(text);
  if (!t || isErrorText(t) || isNumericLike(t)) return false;
  if (t.length > 65) return false;
  if (t.endsWith(":")) return true;
  if (KNOWN_INLINE_LABEL_RE.test(t)) return true;
  return false;
}

function inferSectionTitle(label: string, fallback: string): string {
  const l = label.toLowerCase();
  if (/supplier\s*no|dept|department|center|order\s*no|order\s*number|ref/.test(l)) return "Order & Reference Details";
  if (/supplier|gstn|iec|cgst|rex|mob|exporter|shipper/.test(l)) return "Supplier Details";
  if (/invoice\s*no|^date$|our\s*invoice/.test(l)) return "Invoice Details";
  if (/amount\s*for|discount|disccount|total\s*amount|container\s*no|seal\s*no|shipment\s*date/.test(l)) {
    return "Amounts, Container & Seal Details";
  }
  if (/port\s*of|incoterm|incorterm|currency|country\s*of\s*origin|mode\s*of\s*shipping/.test(l)) return "Shipping & Trade Terms";
  if (/payment\s*terms|beneficiary|advising\s*bank|bank|swift|a\/c|iban/.test(l)) return "Bank & Payment Details";
  if (/composition|tariff|hsn/.test(l)) return "Product Classification";
  if (/certificate|statement\s*of\s*origin|signatory|for\s+laxmi/.test(l)) return "Certificates & Declarations";
  if (/gross\s*weight|net\s*weight|cbm|carton|pkgs|case\s*no/.test(l)) return "Logistics & Weight Summary";
  if (/consignee|^to$|buyer|eori/.test(l)) return "Buyer / Consignee Details";
  return fallback;
}

export function extractSheetFormSchema(sheet: TemplateSheet): SheetFormSchema {
  const maxRow = sheet.rowHeights.length;
  const maxCol = sheet.colWidths.length;

  // Build merge lookup maps
  const masterMap = new Map<string, MergeRange>();
  const coveredSet = new Set<string>();
  for (const m of sheet.merges || []) {
    masterMap.set(`${m.r1},${m.c1}`, m);
    for (let r = m.r1; r <= m.r2; r++) {
      for (let c = m.c1; c <= m.c2; c++) {
        if (r !== m.r1 || c !== m.c1) coveredSet.add(`${r},${c}`);
      }
    }
  }

  const getCell = (r: number, c: number): TemplateCell | undefined => sheet.cells?.[`${r},${c}`];
  const getText = (r: number, c: number): string => {
    const cell = getCell(r, c);
    if (!cell) return "";
    const t = cleanText(cell.v);
    if (isErrorText(t)) return "";
    return t;
  };
  const isColVisible = (c: number) => c >= 1 && c <= maxCol && (sheet.colWidths[c - 1] ?? 1) > 0;
  const isRowVisible = (r: number) => r >= 1 && r <= maxRow && (sheet.rowHeights[r - 1] ?? 1) > 0;
  const getColEnd = (r: number, c: number) => masterMap.get(`${r},${c}`)?.c2 ?? c;
  const getRowEnd = (r: number, c: number) => masterMap.get(`${r},${c}`)?.r2 ?? r;

  // Track cells consumed by tables or already extracted fields
  const consumed = new Set<string>();
  const markConsumed = (r: number, c: number) => {
    const m = masterMap.get(`${r},${c}`);
    if (m) {
      for (let rr = m.r1; rr <= m.r2; rr++) {
        for (let cc = m.c1; cc <= m.c2; cc++) consumed.add(`${rr},${cc}`);
      }
    } else {
      consumed.add(`${r},${c}`);
    }
  };

  let docTitle: string | undefined;
  const logoSrc = sheet.images && sheet.images.length > 0 ? sheet.images[0].src : undefined;

  // Detect main document title (e.g. "Commercial Invoice", "Packing List")
  for (let r = 1; r <= Math.min(maxRow, 18); r++) {
    if (!isRowVisible(r)) continue;
    const rowCells: Array<{ c: number; text: string }> = [];
    for (let c = 1; c <= maxCol; c++) {
      if (!isColVisible(c) || coveredSet.has(`${r},${c}`)) continue;
      const t = getText(r, c);
      if (t) rowCells.push({ c, text: t });
    }
    if (rowCells.length === 1 && DOC_TITLE_RE.test(rowCells[0].text)) {
      docTitle = rowCells[0].text;
      markConsumed(r, rowCells[0].c);
    }
  }

  /* -------------------------------------------------------------------------
     Phase 1: Detect repeating tables (Line Items, Carton Details, Carton Summary)
     ------------------------------------------------------------------------- */
  const tables: FormTable[] = [];

  const getRowEntries = (r: number, minC = 1, maxC = maxCol) => {
    const list: Array<{ c: number; c2: number; r2: number; text: string; cell: TemplateCell }> = [];
    for (let c = minC; c <= maxC; c++) {
      if (!isColVisible(c) || coveredSet.has(`${r},${c}`) || consumed.has(`${r},${c}`)) continue;
      const cell = getCell(r, c);
      if (!cell) continue;
      const t = cleanText(cell.v);
      if (!t || isErrorText(t)) continue;
      list.push({ c, c2: getColEnd(r, c), r2: getRowEnd(r, c), text: t, cell });
    }
    return list;
  };

  for (let r = 1; r <= maxRow; r++) {
    if (!isRowVisible(r)) continue;
    const entries = getRowEntries(r);
    if (entries.length < 4) continue;

    // Group contiguous horizontal runs of bold/header-like cells (handles side-by-side layout like Packing List CARTON SUMMARY)
    const headerCandidates = entries.filter(
      (e) =>
        !isNumericLike(e.text) &&
        !e.text.endsWith(":") &&
        e.text.length <= 45 &&
        (e.cell.s?.b || TABLE_HEADER_KEYWORD_RE.test(e.text))
    );
    if (headerCandidates.length < 4) continue;

    // Split candidates into horizontal clusters if there's a large column gap (>3 cols) with non-header text on the left
    const clusters: Array<typeof headerCandidates> = [];
    for (const cand of headerCandidates) {
      const prevCluster = clusters[clusters.length - 1];
      if (!prevCluster) {
        clusters.push([cand]);
      } else {
        const last = prevCluster[prevCluster.length - 1];
        if (cand.c - last.c2 <= 4) {
          prevCluster.push(cand);
        } else {
          clusters.push([cand]);
        }
      }
    }

    for (const cluster of clusters) {
      if (cluster.length < 4) continue;
      const keywordHits = cluster.filter((e) => TABLE_HEADER_KEYWORD_RE.test(e.text)).length;
      if (keywordHits < 2) continue;

      const tMinCol = cluster[0].c;
      const tMaxCol = cluster[cluster.length - 1].c2;

      // Skip if this is just the small 4-col top-right Order Reference block (Supplier No | Department | Center | Order Number)
      const joinedHeader = cluster.map((e) => e.text.toLowerCase()).join(" ");
      if (r <= 5 && /supplier\s*no/.test(joinedHeader) && /order\s*no|order\s*number/.test(joinedHeader)) {
        continue;
      }

      // Check if r+1 is a sub-header row
      const nextEntries = r + 1 <= maxRow ? getRowEntries(r + 1, tMinCol, tMaxCol) : [];
      const hasVerticalMerge = cluster.some((e) => e.r2 === r + 1);
      const nextLooksLikeSubHeader =
        nextEntries.length >= 2 &&
        nextEntries.every((e) => !isNumericLike(e.text) && !e.cell.f && e.text.length <= 30) &&
        (hasVerticalMerge || nextEntries.some((e) => e.cell.s?.b));

      const headerRows = nextLooksLikeSubHeader ? [r, r + 1] : [r];
      const dataStartRow = headerRows[headerRows.length - 1] + 1;

      // Verify there is at least 1 data/total row below within the next 3 rows
      let hasDataBelow = false;
      for (let rr = dataStartRow; rr <= Math.min(maxRow, dataStartRow + 3); rr++) {
        if (getRowEntries(rr, tMinCol, tMaxCol).length >= 2) {
          hasDataBelow = true;
          break;
        }
      }
      if (!hasDataBelow) continue;

      // Build leaf columns across tMinCol..tMaxCol
      const columns: FormTableColumn[] = [];
      const leafRow = headerRows[headerRows.length - 1];

      // Check data row sample to detect paired columns under a single merged header (e.g. Carton No From/To)
      const firstDataRowEntries = getRowEntries(dataStartRow, tMinCol, tMaxCol);

      let c = tMinCol;
      while (c <= tMaxCol) {
        if (!isColVisible(c)) {
          c++;
          continue;
        }
        // Determine top header covering (r, c)
        const topMaster = cluster.find((e) => c >= e.c && c <= e.c2);
        const subMaster = nextLooksLikeSubHeader
          ? nextEntries.find((e) => c >= e.c && c <= e.c2)
          : undefined;

        if (!topMaster && !subMaster) {
          c++;
          continue;
        }

        if (subMaster && subMaster.c === c) {
          const shortLabel = cleanLabel(subMaster.text);
          const groupLabel = topMaster ? cleanLabel(topMaster.text) : undefined;
          const fullLabel = groupLabel && groupLabel !== shortLabel ? `${groupLabel} — ${shortLabel}` : shortLabel;
          columns.push({
            key: `c${c}`,
            col: c,
            label: fullLabel,
            shortLabel,
            groupLabel,
          });
          c = subMaster.c2 + 1;
          continue;
        }

        if (topMaster && topMaster.c === c) {
          const topLabel = cleanLabel(topMaster.text);
          // Check if this merged header has 2 distinct data cells beneath it (e.g., Carton No: B17=1, C17=52)
          const spanCols = topMaster.c2 - topMaster.c + 1;
          const dataInSpan = firstDataRowEntries.filter((d) => d.c >= topMaster.c && d.c <= topMaster.c2);
          if (!nextLooksLikeSubHeader || !nextEntries.some((s) => s.c >= topMaster.c && s.c <= topMaster.c2)) {
            if (spanCols === 2 && dataInSpan.length === 2) {
              columns.push({
                key: `c${topMaster.c}`,
                col: topMaster.c,
                label: `${topLabel} (From)`,
                shortLabel: "From",
                groupLabel: topLabel,
              });
              columns.push({
                key: `c${topMaster.c2}`,
                col: topMaster.c2,
                label: `${topLabel} (To)`,
                shortLabel: "To",
                groupLabel: topLabel,
              });
            } else {
              // For vertically/horizontally merged single-value columns like Description (B23:D24)
              columns.push({
                key: `c${c}`,
                col: c,
                label: topLabel,
                shortLabel: topLabel,
              });
            }
            c = topMaster.c2 + 1;
            continue;
          }
        }
        c++;
      }

      if (columns.length < 3) continue;

      // Scan table body rows
      const tableRows: FormTableRow[] = [];
      let emptyStreak = 0;
      let lastNonEmptyRow = dataStartRow - 1;
      let sawGrandTotal = false;

      for (let rr = dataStartRow; rr <= maxRow; rr++) {
        if (!isRowVisible(rr)) continue;
        const rowEnts = getRowEntries(rr, tMinCol, tMaxCol);

        // Stop if this row clearly starts a key-value section (e.g., "Amount for Madrid:")
        if (
          rowEnts.length > 0 &&
          rowEnts[0].c === tMinCol &&
          rowEnts[0].text.endsWith(":") &&
          !TOTAL_ROW_RE.test(rowEnts[0].text)
        ) {
          break;
        }

        if (rowEnts.length === 0) {
          emptyStreak++;
          if (emptyStreak >= 3) break;
          // Might be an empty template row inside the table (before a Total/Subtotal row)
          tableRows.push({ row: rr, isEmptyTemplate: true });
          continue;
        }

        emptyStreak = 0;
        lastNonEmptyRow = rr;

        const totalCell = rowEnts.find((e) => TOTAL_ROW_RE.test(e.text));
        if (totalCell) {
          const tLabel = cleanLabel(totalCell.text);
          tableRows.push({ row: rr, isTotal: true, totalLabel: tLabel });
          if (/grand\s*total/i.test(tLabel)) {
            sawGrandTotal = true;
            break;
          }
          // For single "Total" row (like Invoice R29), check if next row is empty or key-value
          if (/^total$/i.test(tLabel)) {
            const afterEnts = rr + 1 <= maxRow ? getRowEntries(rr + 1, tMinCol, tMaxCol) : [];
            if (afterEnts.length === 0 || (afterEnts[0].text.endsWith(":") && !TOTAL_ROW_RE.test(afterEnts[0].text))) {
              break;
            }
          }
          continue;
        }

        // Check if this row is actually a formula-only blank subtotal row or regular data row
        tableRows.push({ row: rr, isEmptyTemplate: false });
      }

      // Trim trailing empty template rows after the last non-empty row
      while (tableRows.length > 0 && tableRows[tableRows.length - 1].row > lastNonEmptyRow) {
        tableRows.pop();
      }

      if (tableRows.length === 0) continue;

      // Determine column formula / numeric flags from non-total data rows
      const dataRows = tableRows.filter((tr) => !tr.isTotal && !tr.isEmptyTemplate);
      for (const col of columns) {
        let fCount = 0;
        let numCount = 0;
        let valCount = 0;
        for (const dr of dataRows) {
          const cell = getCell(dr.row, col.col);
          if (!cell) continue;
          if (cell.f) fCount++;
          if (cleanText(cell.v) !== "") {
            valCount++;
            if (isNumericLike(cell.v)) numCount++;
          }
        }
        if (dataRows.length > 0 && fCount === dataRows.length) col.isFormula = true;
        if (valCount > 0 && numCount === valCount) col.isNumeric = true;
      }

      // Determine table title (check row directly above header for a bold uppercase/title banner like "CARTON SUMMARY")
      let tableTitle = tables.length === 0 ? "Line Items" : `Table ${tables.length + 1}`;
      for (let up = 1; up <= 2; up++) {
        const upRow = r - up;
        if (upRow < 1) break;
        const upEnts = getRowEntries(upRow, tMinCol, tMaxCol);
        if (
          upEnts.length === 1 &&
          upEnts[0].cell.s?.b &&
          !upEnts[0].text.endsWith(":") &&
          !/^eori\b/i.test(upEnts[0].text) &&
          upEnts[0].text === upEnts[0].text.toUpperCase() &&
          upEnts[0].text.length <= 35
        ) {
          tableTitle = cleanLabel(upEnts[0].text);
          markConsumed(upRow, upEnts[0].c);
          break;
        }
      }
      if (tableTitle === "Line Items" && /carton|sku/i.test(joinedHeader)) {
        tableTitle = "Packing / Carton Line Items";
      }

      // Check if an adjacent unheaded helper formula column exists right after tMaxCol on data rows (e.g. CBM/Ctn)
      let effectiveMaxCol = tMaxCol;
      if (tMaxCol + 1 <= maxCol && isColVisible(tMaxCol + 1)) {
        const helperHasFormula = dataRows.some((dr) => !!getCell(dr.row, tMaxCol + 1)?.f);
        const headerEmpty = !getText(r, tMaxCol + 1) && !getText(leafRow, tMaxCol + 1);
        if (helperHasFormula && headerEmpty) {
          effectiveMaxCol = tMaxCol + 1;
        }
      }

      const endRow = tableRows[tableRows.length - 1].row;
      tables.push({
        id: `table_${r}_${tMinCol}`,
        title: tableTitle,
        headerRows,
        startRow: dataStartRow,
        endRow,
        minCol: tMinCol,
        maxCol: effectiveMaxCol,
        columns,
        rows: tableRows,
      });

      // Mark all cells in [headerStart..endRow] x [tMinCol..effectiveMaxCol] as consumed
      for (let rr = r; rr <= endRow; rr++) {
        for (let cc = tMinCol; cc <= effectiveMaxCol; cc++) {
          consumed.add(`${rr},${cc}`);
        }
      }

      // If sawGrandTotal, continue scanning further down for any summary tables
      void sawGrandTotal;
    }
  }

  /* -------------------------------------------------------------------------
     Phase 2: Extract structured Key-Value & Multi-line Form Fields
     ------------------------------------------------------------------------- */
  interface ExtractedItem {
    sectionHint: string;
    orderRow: number;
    field: FormField;
  }
  const extracted: ExtractedItem[] = [];

  const addField = (sectionHint: string, field: FormField) => {
    if (consumed.has(field.cellKey)) return;
    markConsumed(field.row, field.col);
    extracted.push({ sectionHint, orderRow: field.row, field });
  };

  // 2A. Detect top vertical header-over-value blocks (e.g. Row 2: Supplier No | Department | Center | Order Number -> Row 3..5 values)
  for (let r = 1; r <= Math.min(maxRow, 8); r++) {
    if (!isRowVisible(r)) continue;
    const entries = getRowEntries(r);
    const colHeaders = entries.filter(
      (e) =>
        e.cell.s?.b &&
        !e.text.endsWith(":") &&
        !isNumericLike(e.text) &&
        e.text.length <= 28 &&
        /(supplier\s*no|dept|department|center|order\s*no|order\s*number|ref)/i.test(e.text)
    );
    if (colHeaders.length >= 2) {
      for (const h of colHeaders) {
        markConsumed(r, h.c);
        // Check rows r+1..r+3 directly below this header column
        const valRows: number[] = [];
        for (let rr = r + 1; rr <= Math.min(maxRow, r + 3); rr++) {
          const t = getText(rr, h.c);
          if (t) valRows.push(rr);
          else break;
        }
        if (valRows.length === 0) {
          // Empty value cell right below header
          addField("Order & Reference Details", {
            id: `f_${r + 1}_${h.c}`,
            label: cleanLabel(h.text),
            row: r + 1,
            col: h.c,
            cellKey: `${r + 1},${h.c}`,
            isFormula: !!getCell(r + 1, h.c)?.f,
          });
        } else {
          valRows.forEach((vr, idx) => {
            addField("Order & Reference Details", {
              id: `f_${vr}_${h.c}`,
              label: valRows.length > 1 ? `${cleanLabel(h.text)} ${idx + 1}` : cleanLabel(h.text),
              row: vr,
              col: h.c,
              cellKey: `${vr},${h.c}`,
              isFormula: !!getCell(vr, h.c)?.f,
            });
          });
        }
      }
    }
  }

  // 2B. Detect top-left Supplier block ("Supplier Name & Address:" or "Supplier Name: ...")
  for (let r = 1; r <= Math.min(maxRow, 12); r++) {
    if (!isRowVisible(r)) continue;
    for (let c = 1; c <= Math.min(maxCol, 4); c++) {
      if (consumed.has(`${r},${c}`) || coveredSet.has(`${r},${c}`)) continue;
      const t = getText(r, c);
      if (!t) continue;
      if (/^supplier\s*name\s*&\s*address/i.test(t)) {
        markConsumed(r, c);
        let addrIdx = 0;
        for (let rr = r + 1; rr <= Math.min(maxRow, r + 9); rr++) {
          const line = getText(rr, c);
          if (!line) break;
          if (DOC_TITLE_RE.test(line) || /^invoice\s*no/i.test(line)) break;
          let label = "";
          if (/^gstn/i.test(line)) label = "GSTN No.";
          else if (/^iec/i.test(line)) label = "IEC No.";
          else if (/^cgst/i.test(line)) label = "CGST Division";
          else if (/^rex/i.test(line)) label = "REX No.";
          else if (rr === r + 1) label = "Supplier Name";
          else {
            addrIdx++;
            label = `Supplier Address Line ${addrIdx}`;
          }
          addField("Supplier Details", {
            id: `f_${rr}_${c}`,
            label,
            row: rr,
            col: c,
            cellKey: `${rr},${c}`,
            isFormula: !!getCell(rr, c)?.f,
          });
        }
      } else if (/^supplier\s*name\s*:/i.test(t)) {
        // Packing List style: B2="Supplier Name: LAXMI...", B3="Address:...", B4="...", B5="Mob.- ..."
        addField("Supplier Details", {
          id: `f_${r}_${c}`,
          label: "Supplier Name",
          row: r,
          col: c,
          cellKey: `${r},${c}`,
        });
        let addrIdx = 0;
        for (let rr = r + 1; rr <= Math.min(maxRow, r + 5); rr++) {
          const line = getText(rr, c);
          if (!line || DOC_TITLE_RE.test(line)) break;
          let label = "";
          if (/^mob/i.test(line)) label = "Contact / Mobile";
          else {
            addrIdx++;
            label = `Supplier Address Line ${addrIdx}`;
          }
          addField("Supplier Details", {
            id: `f_${rr}_${c}`,
            label,
            row: rr,
            col: c,
            cellKey: `${rr},${c}`,
          });
        }
      }
    }
  }

  // 2C. Detect Consignee / Buyer block ("To:")
  for (let r = 1; r <= Math.min(maxRow, 25); r++) {
    if (!isRowVisible(r)) continue;
    for (let c = 1; c <= Math.min(maxCol, 4); c++) {
      if (consumed.has(`${r},${c}`) || coveredSet.has(`${r},${c}`)) continue;
      const t = getText(r, c);
      if (/^to\s*:$/i.test(t)) {
        markConsumed(r, c);
        // Find value column to the right
        let valCol = getColEnd(r, c) + 1;
        for (let cc = valCol; cc <= Math.min(maxCol, valCol + 3); cc++) {
          if (getText(r, cc)) {
            valCol = cc;
            break;
          }
        }
        let lineIdx = 0;
        for (let rr = r; rr <= Math.min(maxRow, r + 6); rr++) {
          const line = getText(rr, valCol);
          if (!line) break;
          if (consumed.has(`${rr},${valCol}`)) break;
          let label = "";
          if (/^eori/i.test(line)) label = "EORI / Tax ID";
          else if (lineIdx === 0) label = "Buyer / Consignee Name";
          else label = `Buyer Address Line ${lineIdx}`;
          lineIdx++;
          addField("Buyer / Consignee Details", {
            id: `f_${rr}_${valCol}`,
            label,
            row: rr,
            col: valCol,
            cellKey: `${rr},${valCol}`,
            isFormula: !!getCell(rr, valCol)?.f,
          });
        }
      }
    }
  }

  // 2D. General top-to-bottom scan for inline label-value pairs, banners, and multiline declarations
  let activeBannerSection = "";
  let lastExtractedSection = "";
  let lastExtractedRow = -10;

  for (let r = 1; r <= maxRow; r++) {
    if (!isRowVisible(r)) continue;
    const entries = getRowEntries(r);
    if (entries.length === 0) continue;

    // Detect single-cell section banner (e.g. "LOGISTICS DATA", "GOODS TO MADRID (050):", "STATEMENT OF ORIGIN")
    if (entries.length === 1) {
      const only = entries[0];
      const txt = only.text;

      // Multiline declaration right under a banner (e.g. B71:F77 under STATEMENT OF ORIGIN)
      const rowSpan = only.r2 - r + 1;
      if (rowSpan >= 2 || txt.length > 90 || txt.includes("\n")) {
        const sec = activeBannerSection || inferSectionTitle(txt, "Declarations & Notes");
        addField(sec, {
          id: `f_${r}_${only.c}`,
          label: activeBannerSection ? cleanLabel(activeBannerSection) : "Declaration / Notes",
          row: r,
          col: only.c,
          cellKey: `${r},${only.c}`,
          isFormula: !!only.cell.f,
          isMultiline: true,
        });
        lastExtractedSection = sec;
        lastExtractedRow = r;
        continue;
      }

      // Signatory line ("FOR LAXMI IDEAL INTERIORS")
      if (/^for\s+/i.test(txt)) {
        addField("Certificates & Declarations", {
          id: `f_${r}_${only.c}`,
          label: "Authorized Signatory",
          row: r,
          col: only.c,
          cellKey: `${r},${only.c}`,
        });
        lastExtractedSection = "Certificates & Declarations";
        lastExtractedRow = r;
        continue;
      }

      // Section heading banner (bold, uppercase banner — NOT an inline field label like "IBAN NO :")
      if (
        only.cell.s?.b &&
        (/^(logistics\s*data|goods\s*to|total\s*goods|statement\s*of\s*origin)/i.test(txt) ||
          (txt === txt.toUpperCase() && txt.length >= 6 && !isNumericLike(txt) && !KNOWN_INLINE_LABEL_RE.test(txt)))
      ) {
        activeBannerSection = cleanLabel(txt);
        markConsumed(r, only.c);
        continue;
      }

      // Single empty-value label on its own row (e.g. "Container No" at B50, "IBAN NO :" at G44)
      if (isLabelCellText(txt)) {
        const valCol = only.c2 + 1;
        if (valCol <= maxCol) {
          markConsumed(r, only.c);
          const lbl = cleanLabel(txt);
          const sec =
            activeBannerSection && /weight|cbm|carton|container/i.test(lbl)
              ? activeBannerSection
              : inferSectionTitle(lbl, activeBannerSection || "Additional Details");
          addField(sec, {
            id: `f_${r}_${valCol}`,
            label: lbl,
            row: r,
            col: valCol,
            cellKey: `${r},${valCol}`,
            isFormula: !!getCell(r, valCol)?.f,
          });
          lastExtractedSection = sec;
          lastExtractedRow = r;
          continue;
        }
      }
    }

    // Multi-cell row: walk left-to-right pairing labels with their value cells
    let idx = 0;
    while (idx < entries.length) {
      const cur = entries[idx];
      if (consumed.has(`${r},${cur.c}`)) {
        idx++;
        continue;
      }

      // Case 1: cur is a label cell
      if (isLabelCellText(cur.text)) {
        const lbl = cleanLabel(cur.text);
        markConsumed(r, cur.c);
        const next = entries[idx + 1];

        // Check if `next` is actually another label (meaning `cur`'s value cell is currently empty in the template!)
        // OR if `next` is a unit cell (e.g. `Disccount:` in A34:C34, empty D34, `USD` in E34, or `Number of cartons...` in B38, empty N38, `CTNS` in O38!)
        const expectedValCol = cur.c2 + 1;
        const nextIsUnit = next && UNIT_RE.test(next.text) && !/^currency$/i.test(lbl);
        const nextIsAnotherLabel = next && isLabelCellText(next.text) && next.c > expectedValCol;
        const nextTooFar = next && next.c - cur.c2 > 4 && !/cartons|weight|cbm/i.test(lbl);

        if (!next || nextIsUnit || nextIsAnotherLabel || nextTooFar) {
          let valCol = expectedValCol <= maxCol ? expectedValCol : cur.c;
          let unit: string | undefined;
          if (nextIsUnit && next) {
            unit = next.text;
            // Value cell sits right before the unit cell (e.g., D34 before E34=USD, or N38 before O38=CTNS)
            if (next.c - 1 >= expectedValCol) {
              valCol = next.c - 1;
            }
            markConsumed(r, next.c);
            idx += 2;
          } else {
            idx += 1;
          }
          const sec =
            activeBannerSection && /weight|cbm|carton|container/i.test(lbl)
              ? activeBannerSection
              : inferSectionTitle(lbl, activeBannerSection || "General Details");
          addField(sec, {
            id: `f_${r}_${valCol}`,
            label: lbl,
            row: r,
            col: valCol,
            cellKey: `${r},${valCol}`,
            isFormula: !!getCell(r, valCol)?.f,
            unit,
          });
          lastExtractedSection = sec;
          lastExtractedRow = r;
          continue;
        }

        // Otherwise `next` is the value cell!
        let unit: string | undefined;
        const afterNext = entries[idx + 2];
        let step = 2;
        if (afterNext && UNIT_RE.test(afterNext.text) && afterNext.c - next.c2 <= 2) {
          unit = afterNext.text;
          markConsumed(r, afterNext.c);
          step = 3;
        }

        let sec =
          activeBannerSection && /weight|cbm|carton|container/i.test(lbl)
            ? activeBannerSection
            : inferSectionTitle(lbl, "");
        if (!sec) {
          sec = r - lastExtractedRow <= 2 && lastExtractedSection ? lastExtractedSection : activeBannerSection || "General Details";
        }
        const displayLabel =
          /^address$/i.test(lbl) && sec === "Bank & Payment Details" ? "Bank Address" : lbl;

        addField(sec, {
          id: `f_${r}_${next.c}`,
          label: displayLabel,
          row: r,
          col: next.c,
          cellKey: `${r},${next.c}`,
          isFormula: !!next.cell.f,
          isMultiline: next.text.includes("\n") || next.text.length > 85,
          unit,
        });
        lastExtractedSection = sec;
        lastExtractedRow = r;

        // If right after a Port value there is a short port code (e.g. MUNDRA | INMUN1, BARCELONA | ESBCN), capture it too!
        if (
          step === 2 &&
          afterNext &&
          !isLabelCellText(afterNext.text) &&
          !UNIT_RE.test(afterNext.text) &&
          /port\s*of/i.test(lbl) &&
          afterNext.c - next.c2 <= 3
        ) {
          addField(sec, {
            id: `f_${r}_${afterNext.c}`,
            label: `${lbl} Code`,
            row: r,
            col: afterNext.c,
            cellKey: `${r},${afterNext.c}`,
            isFormula: !!afterNext.cell.f,
          });
          step = 3;
        }

        idx += step;
        continue;
      }

      // Case 2: Standalone meaningful value (e.g., reference code IN2612023053 at M9, or Packing List PKGS count/label)
      if (!UNIT_RE.test(cur.text)) {
        const sec = inferSectionTitle(cur.text, activeBannerSection || "Order & Reference Details");
        let fallbackLabel = "Reference / Note";
        if (/^[A-Z]{2}\d{6,}$/.test(cur.text)) fallbackLabel = "Document / Ref Code";
        else if (/^case\s*no/i.test(cur.text)) fallbackLabel = "Case Number Range";
        else if (/pkgs/i.test(cur.text)) fallbackLabel = "Packages Description";
        else if (isNumericLike(cur.text) && entries[idx + 1] && /pkgs/i.test(entries[idx + 1].text)) {
          fallbackLabel = "Total Packages";
        }
        addField(sec, {
          id: `f_${r}_${cur.c}`,
          label: fallbackLabel,
          row: r,
          col: cur.c,
          cellKey: `${r},${cur.c}`,
          isFormula: !!cur.cell.f,
        });
      }
      idx++;
    }
  }

  /* -------------------------------------------------------------------------
     Phase 3: Assemble ordered FormBlocks (Sections + Tables in top-to-bottom order)
     ------------------------------------------------------------------------- */
  const sectionMap = new Map<string, { title: string; orderRow: number; fields: FormField[] }>();
  for (const item of extracted) {
    const existing = sectionMap.get(item.sectionHint);
    if (existing) {
      existing.fields.push(item.field);
      if (item.orderRow < existing.orderRow) existing.orderRow = item.orderRow;
    } else {
      sectionMap.set(item.sectionHint, {
        title: item.sectionHint,
        orderRow: item.orderRow,
        fields: [item.field],
      });
    }
  }

  const blocks: FormBlock[] = [];
  let secIdx = 0;
  for (const sec of sectionMap.values()) {
    secIdx++;
    blocks.push({
      type: "section",
      id: `sec_${secIdx}`,
      title: sec.title,
      orderRow: sec.orderRow,
      fields: sec.fields,
    });
  }
  for (const tbl of tables) {
    blocks.push({
      type: "table",
      id: tbl.id,
      title: tbl.title,
      orderRow: tbl.headerRows[0],
      table: tbl,
    });
  }

  blocks.sort((a, b) => a.orderRow - b.orderRow);

  return {
    sheetName: sheet.name,
    title: docTitle,
    logoSrc,
    blocks,
  };
}
