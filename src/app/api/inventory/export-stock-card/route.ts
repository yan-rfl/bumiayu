import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';

interface ExportUnit {
  unit_name: string;
  conversion_qty: number;
}

interface ExportProduct {
  id: string;
  sku: string;
  name: string;
  base_unit?: string;
  stock_base_unit?: number;
  units?: ExportUnit[];
}

function formatLargestUnitBreakdown(
  stockBase: number,
  units: ExportUnit[] = [],
  baseUnit = 'PCS'
): string | null {
  const sorted = [...units]
    .filter((u) => Number(u.conversion_qty) > 1)
    .sort((a, b) => Number(b.conversion_qty) - Number(a.conversion_qty));
  if (sorted.length === 0 || stockBase <= 0) return null;
  const largest = sorted[0];
  const conv = Number(largest.conversion_qty);
  const whole = Math.floor(stockBase / conv);
  const rem = stockBase % conv;
  if (whole === 0) return null;
  return rem > 0
    ? `${whole.toLocaleString('id-ID')} ${largest.unit_name} + ${rem.toLocaleString('id-ID')} ${baseUnit}`
    : `${whole.toLocaleString('id-ID')} ${largest.unit_name}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      products = [],
      printedBy = 'Admin',
      paperFormat = 'a4',
    }: {
      products: ExportProduct[];
      printedBy?: string;
      paperFormat?: 'a4' | 'continuous_half';
    } = body;

    if (!Array.isArray(products) || products.length === 0) {
      return NextResponse.json({ error: 'Tidak ada data produk untuk diekspor.' }, { status: 400 });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'BumiAyu Distributor';
    workbook.created = new Date();

    const isContinuous = paperFormat === 'continuous_half';

    const sheet = workbook.addWorksheet('Kartu Stok', {
      pageSetup: {
        paperSize: isContinuous ? undefined : (9 as ExcelJS.PaperSize),
        orientation: 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        margins: {
          left: 0.35,
          right: 0.35,
          top: 0.4,
          bottom: 0.4,
          header: 0.2,
          footer: 0.2,
        },
        printTitlesRow: '1:5',
      },
    });

    // Lebar kolom agar nama item muat 1 baris dan tidak terpotong
    sheet.columns = [
      { key: 'no', width: 6 },
      { key: 'sku', width: 16 },
      { key: 'name', width: 38 },
      { key: 'system_stock', width: 28 },
      { key: 'actual_stock', width: 20 },
    ];

    const printTimestamp = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    // Baris 1: Judul
    sheet.mergeCells('A1:E1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'KARTU STOK (CEK STOK FISIK GUDANG) — BUMIAYU DISTRIBUTOR';
    titleCell.font = { name: 'Arial', size: 12, bold: true };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(1).height = 22;

    // Baris 2: Metadata
    sheet.mergeCells('A2:C2');
    sheet.getCell('A2').value = `Dicetak Oleh: ${printedBy} | Total Item: ${products.length}`;
    sheet.getCell('A2').font = { name: 'Arial', size: 9, italic: true };

    sheet.mergeCells('D2:E2');
    sheet.getCell('D2').value = `Tgl Cetak: ${printTimestamp}`;
    sheet.getCell('D2').font = { name: 'Arial', size: 9, italic: true };
    sheet.getCell('D2').alignment = { horizontal: 'right' };
    sheet.getRow(2).height = 16;

    // Baris 3: Spacer
    sheet.getRow(3).height = 6;

    // Baris 4: Header Tabel (akan otomatis diulang di setiap halaman PDF / Print)
    const headerRow = sheet.getRow(5);
    headerRow.values = ['NO', 'KODE ITEM', 'NAMA ITEM', 'STOK SISTEM', 'STOK AKTUAL'];
    headerRow.height = 20;
    headerRow.eachCell((cell, colNum) => {
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE2E8F0' },
      };
      cell.border = {
        top: { style: 'medium' },
        left: { style: 'thin' },
        bottom: { style: 'medium' },
        right: { style: 'thin' },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 || colNum === 5 ? 'center' : colNum === 4 ? 'right' : 'left',
      };
    });

    // Baris Data Produk
    products.forEach((prod, idx) => {
      const currentStock = Number(prod.stock_base_unit || 0);
      const baseUnit = prod.base_unit || 'PCS';
      const breakdown = formatLargestUnitBreakdown(currentStock, prod.units || [], baseUnit);
      const stockText = breakdown
        ? `${currentStock.toLocaleString('id-ID')} ${baseUnit} (${breakdown})`
        : `${currentStock.toLocaleString('id-ID')} ${baseUnit}`;

      const row = sheet.addRow([
        idx + 1,
        (prod.sku || '').toUpperCase(),
        prod.name || '',
        stockText,
        '',
      ]);
      row.height = 19;

      row.eachCell((cell, colNum) => {
        cell.font = {
          name: 'Arial',
          size: 9.5,
          bold: colNum === 2 || colNum === 4,
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNum === 1 ? 'center' : colNum === 4 ? 'right' : 'left',
          wrapText: colNum === 3,
        };
      });
    });

    // Footer Tanda Tangan
    sheet.addRow([]);
    const signTitleRow = sheet.addRow(['', '', '* Isi kolom Stok Aktual sesuai hasil fisik.', 'Petugas Gudang', 'Admin / Pemeriksa']);
    signTitleRow.font = { name: 'Arial', size: 9, bold: true };
    signTitleRow.getCell(3).font = { name: 'Arial', size: 8.5, italic: true };
    signTitleRow.getCell(4).alignment = { horizontal: 'center' };
    signTitleRow.getCell(5).alignment = { horizontal: 'center' };

    sheet.addRow([]).height = 24;
    const signLineRow = sheet.addRow(['', '', '', '(....................)', '(....................)']);
    signLineRow.font = { name: 'Arial', size: 9 };
    signLineRow.getCell(4).alignment = { horizontal: 'center' };
    signLineRow.getCell(5).alignment = { horizontal: 'center' };

    // Merge row 3/4 cleanly or keep printTitlesRow to 5:5
    sheet.pageSetup.printTitlesRow = '5:5';

    const buffer = await workbook.xlsx.writeBuffer();
    const todayStr = new Date().toISOString().split('T')[0];

    return new NextResponse(buffer as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Kartu-Stok-BumiAyu-${todayStr}.xlsx"`,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal membuat file Excel.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
