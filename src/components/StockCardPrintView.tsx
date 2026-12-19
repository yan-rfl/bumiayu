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
}

export default function StockCardPrintView({
  products,
  printedBy = 'Admin',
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

  return (
    <div
      className="w-full max-w-4xl mx-auto bg-white text-black border border-slate-400 p-4 sm:p-6 shadow-xs print:shadow-none print:border-none print:p-0 font-mono text-[11px]"
      style={{ fontFamily: 'Courier New, Courier, monospace' }}
    >
      {/* Header Dokumen */}
      <div className="flex items-start justify-between border-b-2 border-black pb-2 mb-3">
        <div>
          <h2 className="text-sm font-black tracking-wider uppercase">
            KARTU STOK (CEK STOK FISIK GUDANG)
          </h2>
          <p className="text-[10px] font-bold text-slate-700">
            BUMIAYU DISTRIBUTOR — CROSS-CHECK STOK SISTEM &amp; AKTUAL
          </p>
        </div>
        <div className="text-right text-[10px] space-y-0.5">
          <div>
            Tgl Cetak: <strong>{printTimestamp}</strong>
          </div>
          <div>
            Dicetak Oleh: <strong className="uppercase">{printedBy}</strong>
          </div>
          <div>
            Total Item: <strong>{products.length}</strong>
          </div>
        </div>
      </div>

      {/* Tabel Cross-Check Stok */}
      <table className="w-full border-collapse border border-black text-[11px]">
        <thead>
          <tr className="bg-slate-100 print:bg-slate-100 font-bold uppercase text-left">
            <th className="border border-black py-1.5 px-2 w-10 text-center">No</th>
            <th className="border border-black py-1.5 px-2 w-28">Kode Item</th>
            <th className="border border-black py-1.5 px-2">Nama Item</th>
            <th className="border border-black py-1.5 px-2 w-36 text-right">Stok Sistem</th>
            <th className="border border-black py-1.5 px-2 w-36 text-center">Stok Aktual</th>
          </tr>
        </thead>
        <tbody>
          {products.map((prod, idx) => {
            const currentStock = Number(prod.stock_base_unit || 0);
            const baseUnit = prod.base_unit || 'PCS';
            const breakdown = formatLargestUnitBreakdown(currentStock, prod.units || [], baseUnit);

            return (
              <tr key={prod.id || idx} className="break-inside-avoid">
                <td className="border border-black py-1.5 px-2 text-center align-middle">
                  {idx + 1}
                </td>
                <td className="border border-black py-1.5 px-2 font-bold uppercase align-middle">
                  {prod.sku}
                </td>
                <td className="border border-black py-1.5 px-2 font-semibold align-middle">
                  {prod.name}
                </td>
                <td className="border border-black py-1.5 px-2 text-right align-middle">
                  <div className="font-bold">
                    {currentStock.toLocaleString('id-ID')} {baseUnit}
                  </div>
                  {breakdown && (
                    <div className="text-[9px] text-slate-600">({breakdown})</div>
                  )}
                </td>
                <td className="border border-black py-1.5 px-2 h-8 align-middle"></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Footer Tanda Tangan */}
      <div className="flex items-end justify-between mt-4 pt-2 text-[10px] break-inside-avoid">
        <div className="text-slate-600">
          * Isi kolom Stok Aktual sesuai hasil perhitungan fisik di gudang.
        </div>
        <div className="flex gap-8 text-center">
          <div className="w-36">
            <p className="font-bold">Petugas Gudang</p>
            <div className="h-9"></div>
            <p className="border-t border-dotted border-black pt-0.5">(....................)</p>
          </div>
          <div className="w-36">
            <p className="font-bold">Admin / Pemeriksa</p>
            <div className="h-9"></div>
            <p className="border-t border-dotted border-black pt-0.5">(....................)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
