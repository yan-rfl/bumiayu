'use client';

import React from 'react';

export interface StockCardUnit {
  id?: string;
  unit_name: string;
  conversion_qty: number;
  purchase_price?: number;
  price_grosir?: number;
}

export interface StockCardProduct {
  id: string;
  sku: string;
  name: string;
  category?: string;
  base_unit?: string;
  stock_base_unit?: number;
  units?: StockCardUnit[];
}

interface StockCardPrintViewProps {
  products: StockCardProduct[];
  printedBy?: string;
  paperFormat?: 'a4' | 'continuous_half';
}

export default function StockCardPrintView({
  products,
  printedBy = 'Admin',
  paperFormat = 'a4',
}: StockCardPrintViewProps) {
  const printTimestamp = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const formatLargestUnitBreakdown = (stockBase: number, units: StockCardUnit[] = [], baseUnit = 'PCS') => {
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
  };

  // 20 baris/hal untuk A4/PDF (aman bahkan jika semua nama produk wrap 2 baris)
  const rowsPerPage = paperFormat === 'continuous_half' ? 10 : 20;
  const totalPages = Math.max(1, Math.ceil(products.length / rowsPerPage));
  const pages: StockCardProduct[][] = [];
  for (let i = 0; i < totalPages; i++) {
    pages.push(products.slice(i * rowsPerPage, (i + 1) * rowsPerPage));
  }

  return (
    <div className="space-y-6 print:space-y-0 font-sans text-[10px]">
      {pages.map((pageProducts, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === totalPages - 1;
        const pageStartIdx = pageIdx * rowsPerPage;

        return (
          <div
            key={pageIdx}
            className="w-full max-w-4xl mx-auto bg-white text-black border border-slate-400 p-4 sm:p-5 shadow-xs print:shadow-none print:border-none print:p-0 print:m-0 block"
            style={{
              fontFamily: 'Arial, Helvetica, sans-serif',
              pageBreakAfter: isLastPage ? 'auto' : 'always',
              breakAfter: isLastPage ? 'auto' : 'page',
            }}
          >
            {/* Header Dokumen */}
            {isFirstPage ? (
              <div className="flex items-start justify-between border-b-2 border-black pb-2 mb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold tracking-wide uppercase">
                    KARTU STOK (CEK STOK FISIK GUDANG)
                  </h2>
                  <p className="text-[10px] font-semibold text-slate-700">
                    BUMIAYU DISTRIBUTOR — CROSS-CHECK STOK SISTEM &amp; AKTUAL
                  </p>
                </div>
                <div className="text-right text-[10px] space-y-0.5 leading-tight">
                  <div>
                    Tgl Cetak: <strong>{printTimestamp}</strong>
                  </div>
                  <div>
                    Dicetak Oleh: <strong className="uppercase">{printedBy}</strong>
                  </div>
                  <div>
                    Total Item: <strong>{products.length}</strong> | Hal:{' '}
                    <strong>
                      {pageIdx + 1}/{totalPages}
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between border-b border-black pb-1.5 mb-2 text-[10px]">
                <div className="font-extrabold uppercase">
                  KARTU STOK — BUMIAYU DISTRIBUTOR (Lanjutan)
                </div>
                <div>
                  Tgl: {printTimestamp} | Hal:{' '}
                  <strong>
                    {pageIdx + 1}/{totalPages}
                  </strong>
                </div>
              </div>
            )}

            {/* Tabel Cross-Check Stok */}
            <table className="w-full border-collapse border border-black text-[10px]">
              <thead>
                <tr className="bg-slate-100 print:bg-slate-100 font-bold uppercase text-left">
                  <th className="border border-black py-1 px-1.5 w-8 text-center">No</th>
                  <th className="border border-black py-1 px-2 w-24">Kode Item</th>
                  <th className="border border-black py-1 px-2">Nama Item</th>
                  <th className="border border-black py-1 px-2 w-40 text-right">Stok Sistem</th>
                  <th className="border border-black py-1 px-2 w-28 text-center">Stok Aktual</th>
                </tr>
              </thead>
              <tbody>
                {pageProducts.map((prod, idx) => {
                  const globalIdx = pageStartIdx + idx + 1;
                  const currentStock = Number(prod.stock_base_unit || 0);
                  const baseUnit = prod.base_unit || 'PCS';
                  const breakdown = formatLargestUnitBreakdown(
                    currentStock,
                    prod.units || [],
                    baseUnit
                  );

                  return (
                    <tr key={prod.id || globalIdx} className="break-inside-avoid">
                      <td className="border border-black py-1 px-1.5 text-center align-middle">
                        {globalIdx}
                      </td>
                      <td className="border border-black py-1 px-2 font-mono font-bold uppercase align-middle whitespace-nowrap">
                        {prod.sku}
                      </td>
                      <td className="border border-black py-1 px-2 font-medium align-middle">
                        {prod.name}
                      </td>
                      <td className="border border-black py-1 px-2 text-right align-middle whitespace-nowrap">
                        <span className="font-bold">
                          {currentStock.toLocaleString('id-ID')} {baseUnit}
                        </span>
                        {breakdown && (
                          <span className="text-[9px] text-slate-600 ml-1">
                            ({breakdown})
                          </span>
                        )}
                      </td>
                      <td className="border border-black py-1 px-2 align-middle"></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Footer Tanda Tangan hanya di Halaman Terakhir */}
            {isLastPage ? (
              <div className="flex items-end justify-between mt-4 pt-2 text-[10px]">
                <div className="text-slate-600">
                  * Isi kolom Stok Aktual sesuai hasil perhitungan fisik di gudang.
                </div>
                <div className="flex items-end gap-8 text-center">
                  <div className="w-36 flex flex-col items-center">
                    <p className="font-bold">Petugas Gudang</p>
                    <div className="h-10"></div>
                    <p className="w-full border-t border-dotted border-black pt-0.5 text-center">
                      (........................)
                    </p>
                  </div>
                  <div className="w-36 flex flex-col items-center">
                    <p className="font-bold">Admin / Pemeriksa</p>
                    <div className="h-10"></div>
                    <p className="w-full border-t border-dotted border-black pt-0.5 text-center">
                      (........................)
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-1.5 text-right text-[9px] italic text-slate-600">
                (Bersambung ke Halaman {pageIdx + 2}...)
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
