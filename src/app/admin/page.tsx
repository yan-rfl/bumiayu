'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { fuzzyScore } from '@/lib/fuzzySearch';
import {
  Truck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Printer,
  Edit,
  Save,
  X,
  RefreshCw,
  LogOut,
  Layers,
  FileText,
  Boxes,
  ShieldCheck,
  Search,
  Filter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  Plus,
  Minus,
  Trash2,
  PackagePlus,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  MapPin,
  CreditCard,
  TrendingUp,
  DollarSign,
  Banknote,
  Fuel,
  Calendar,
  Sparkles,
  Receipt,
  ShoppingCart,
  UserPlus,
  Settings,
  FileSpreadsheet,
  BarChart3,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import ContinuousFormInvoice from '@/components/ContinuousFormInvoice';
import { buildEscpPages, buildEscpRawDocument, buildEscpPnlPages, buildEscpPnlRawDocument, PnlPrintPayload } from '@/lib/escpInvoice';
import DateDropdownPicker from '@/components/DateDropdownPicker';
import { formatDateDDMMYYYY } from '@/lib/formatDate';
import SearchableStoreSelect from '@/components/SearchableStoreSelect';
import TransactionItemsTable, { TransactionItemRow } from '@/components/TransactionItemsTable';
import { ToastContainer, CustomModalDialog, ToastItem, ModalDialogConfig } from '@/components/UIFeedback';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [adminUser, setAdminUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'review' | 'recap' | 'routes' | 'settlement' | 'finance' | 'inventory' | 'sales_performance' | 'audit'>('review');

  // Toast & Custom Modal Dialog State
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modalDialog, setModalDialog] = useState<ModalDialogConfig | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = 'toast-' + Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  const showAlert = (title: string, message: string) => {
    setModalDialog({
      isOpen: true,
      type: 'alert',
      title,
      message,
    });
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void, confirmText = 'Ya, Lanjutkan') => {
    setModalDialog({
      isOpen: true,
      type: 'confirm',
      title,
      message,
      confirmText,
      onConfirm,
    });
  };

  const showPrompt = (title: string, message: string, defaultValue: string, onConfirm: (val?: string) => void) => {
    setModalDialog({
      isOpen: true,
      type: 'prompt',
      title,
      message,
      defaultValue,
      confirmText: 'Kirim',
      onConfirm,
    });
  };

  // Orders State & Tipe Faktur Filter
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState<'ALL' | 'SALES' | 'PURCHASE'>('ALL');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [todayDateStr, setTodayDateStr] = useState('');
  const [orderDateFilter, setOrderDateFilter] = useState('');

  // Performa Sales State (Filter Durasi Tanggal)
  const [perfStartDate, setPerfStartDate] = useState('');
  const [perfEndDate, setPerfEndDate] = useState('');

  useEffect(() => {
    const now = new Date();
    const todayIso = now.toISOString().split('T')[0];
    setTodayDateStr(todayIso);
    setOrderDateFilter(todayIso);
    setPerfStartDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`);
    setPerfEndDate(todayIso);
  }, []);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [masterStoresList, setMasterStoresList] = useState<any[]>([]);

  // Modal Buat Faktur Pembelian (Stok Masuk)
  const [isAddPurchaseModalOpen, setIsAddPurchaseModalOpen] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState<{
    store_id: string;
    purchase_date: string;
    notes: string;
    items: TransactionItemRow[];
  }>({
    store_id: '',
    purchase_date: '',
    notes: '',
    items: [],
  });
  const [savingPurchase, setSavingPurchase] = useState(false);
  const submittingPurchaseRef = useRef(false);

  // Modal Buat Faktur Penjualan Baru (Input Manual Admin untuk Sales)
  const [isAddSalesOrderModalOpen, setIsAddSalesOrderModalOpen] = useState(false);
  const [newSalesOrderForm, setNewSalesOrderForm] = useState<{
    store_id: string;
    sales_id: string;
    order_date: string;
    top_days: number;
    notes: string;
    items: TransactionItemRow[];
  }>({
    store_id: '',
    sales_id: '',
    order_date: '',
    top_days: 0,
    notes: '',
    items: [],
  });
  const [savingSalesOrder, setSavingSalesOrder] = useState(false);
  const submittingSalesOrderRef = useRef(false);

  // Modal Detail / Edit Order & Tambah Produk
  const [editingOrder, setEditingOrder] = useState<any | null>(null);
  const [editItems, setEditItems] = useState<TransactionItemRow[]>([]);
  const [editTopDays, setEditTopDays] = useState<number>(0);
  const [editSalesId, setEditSalesId] = useState<string>('');
  const [editStoreId, setEditStoreId] = useState<string>('');
  const [adminNotes, setAdminNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [selectedAddProductId, setSelectedAddProductId] = useState('');
  const [selectedAddUnitName, setSelectedAddUnitName] = useState('');
  const [addQty, setAddQty] = useState(1);

  // Beat Route State (Jadwal Rute Mingguan)
  const [routeSchedules, setRouteSchedules] = useState<any[]>([]);
  const [salesList, setSalesList] = useState<any[]>([]);
  const [zoneList, setZoneList] = useState<string[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [routeForm, setRouteForm] = useState({
    sales_id: '',
    schedule_date: '',
    zone_codes: [] as string[],
    notes: '',
  });
  const [savingRoute, setSavingRoute] = useState(false);

  // Settlement & Piutang State
  const [settlementInvoices, setSettlementInvoices] = useState<any[]>([]);
  const [settlementStores, setSettlementStores] = useState<any[]>([]);
  const [settlementSummary, setSettlementSummary] = useState<any>({
    total_piutang: 0,
    total_jatuh_tempo: 0,
    total_lunas_terbayar: 0,
    overdue_count: 0,
  });
  const [loadingSettlement, setLoadingSettlement] = useState(false);
  const [settlementFilter, setSettlementFilter] = useState('ALL');
  const [selectedInvoiceForSettlement, setSelectedInvoiceForSettlement] = useState<any | null>(null);
  const [settlementPayAmount, setSettlementPayAmount] = useState<number>(0);
  const [settlementPayMethod, setSettlementPayMethod] = useState<'TUNAI' | 'TRANSFER' | 'GIRO'>('TUNAI');
  const [settlementNotes, setSettlementNotes] = useState('');
  const [savingSettlement, setSavingSettlement] = useState(false);

  // Finance & P&L State (Beban Operasional & Laba/Rugi)
  const [selectedMonth, setSelectedMonth] = useState('');
  const [pnlData, setPnlData] = useState<any>(null);
  const [expensesList, setExpensesList] = useState<any[]>([]);
  const [categoryBreakdown, setCategoryBreakdown] = useState<any>({});
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [isAddExpenseModalOpen, setIsAddExpenseModalOpen] = useState(false);
  const [newExpenseForm, setNewExpenseForm] = useState({
    category: 'BBM',
    amount: 50000,
    description: '',
    expense_date: '',
  });
  const [savingNewExpense, setSavingNewExpense] = useState(false);

  // Modal Print Preview Faktur Penjualan (Single & Batch)
  const [printingOrdersList, setPrintingOrdersList] = useState<any[]>([]);
  const [invoiceTemplate, setInvoiceTemplate] = useState<any>(null);
  const [printPreviewMode, setPrintPreviewMode] = useState<'escp' | 'html'>('html');
  const [printHelperOnline, setPrintHelperOnline] = useState(false);
  const [printingEscp, setPrintingEscp] = useState(false);
  const [isPrintPnlOpen, setIsPrintPnlOpen] = useState(false);

  // Deteksi otomatis apakah Windows Print Helper (:9100) sedang aktif setiap kali modal cetak dibuka
  useEffect(() => {
    if (printingOrdersList.length === 0 && !isPrintPnlOpen) return;
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);
    fetch('http://127.0.0.1:9100/status', { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.ok) {
          setPrintHelperOnline(true);
          setPrintPreviewMode('escp');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPrintHelperOnline(false);
          setPrintPreviewMode('html');
        }
      })
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [printingOrdersList, isPrintPnlOpen]);

  const buildOrderInvoiceProps = (orderItem: any) => {
    const isPurchase =
      orderItem.order_no?.startsWith('PO-') ||
      (typeof orderItem.admin_notes === 'string' && orderItem.admin_notes.includes('[FAKTUR_PEMBELIAN_STOK]'));
    const baseTpl = invoiceTemplate || {};
    return {
      invoiceNo: isPurchase
        ? orderItem.order_no
        : orderItem.invoice?.invoice_no || `INV-${orderItem.order_no.replace('SO-', '')}`,
      orderNo: orderItem.order_no,
      isPurchase,
      storeName: orderItem.store?.name,
      storeAddress: orderItem.store?.address,
      storeZone: orderItem.store?.zone_code,
      storePhone: orderItem.store?.phone_wa,
      salesName: orderItem.sales?.full_name || 'Admin',
      orderDate: formatDateDDMMYYYY(orderItem.order_date),
      dueDate: (() => {
        const m = typeof orderItem.admin_notes === 'string' ? orderItem.admin_notes.match(/\[TOP:(\d+)\]/) : null;
        const td = m ? Number(m[1]) : 0;
        return td > 0 ? `${td} Hari (TOP)` : 'Tunai';
      })(),
      notes: (orderItem.customer_notes || orderItem.admin_notes || '')
        .replace(/\[TOP:\d+\]\s*/g, '')
        .replace(/\[FAKTUR_PEMBELIAN_STOK\]\s*/g, '')
        .trim(),
      items: (orderItem.items || []).map((it: any) => ({
        name: it.product?.name || 'Item',
        sku: it.product?.sku,
        unit_name: it.unit_name,
        quantity: it.quantity,
        unit_price: it.unit_price,
        discount_percent: it.discount_percent || 0,
        total_price: it.total_price,
      })),
      grandTotal: orderItem.grand_total,
      customTemplate: isPurchase
        ? { ...baseTpl, documentTitle: 'FAKTUR PEMBELIAN' }
        : invoiceTemplate || undefined,
    };
  };

  const handlePrintEscpDirect = async () => {
    if (printingOrdersList.length === 0 || printingEscp) return;
    setPrintingEscp(true);
    try {
      const raw = buildEscpRawDocument(printingOrdersList.map(buildOrderInvoiceProps));
      const base64 = btoa(raw);
      const res = await fetch('http://127.0.0.1:9100/print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: base64, isBase64: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal mengirim ke helper printer.');
      }
      showToast(
        `Berhasil mencetak ${printingOrdersList.length} faktur ke ${json.printer || 'Epson LX-310'}!`,
        'success'
      );
    } catch {
      showToast(
        'Helper Print Lokal (port 9100) belum berjalan di PC ini. Jalankan print-helper/start-print-helper.bat atau gunakan Cetak Browser.',
        'error'
      );
    } finally {
      setPrintingEscp(false);
    }
  };

  const loadInvoiceTemplate = () => {
    try {
      const saved = localStorage.getItem('bumiayu_invoice_template');
      if (saved) {
        const parsed = JSON.parse(saved);
        setInvoiceTemplate(parsed);
        return parsed;
      }
    } catch (e) {
      console.error('Failed to load invoice template:', e);
    }
    return null;
  };

  // Rekap Muatan 24 Jam State
  const [recapData, setRecapData] = useState<any | null>(null);
  const [recapDate, setRecapDate] = useState('');
  const [loadingRecap, setLoadingRecap] = useState(false);

  // Inventory & Audit State
  const [inventoryList, setInventoryList] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [searchAudit, setSearchAudit] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState('ALL');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [refreshingSnapshot, setRefreshingSnapshot] = useState(false);
  const [exportingStockCardExcel, setExportingStockCardExcel] = useState(false);

  const handleExportStockCardExcel = async () => {
    if (filteredAndSortedInventory.length === 0) {
      showToast('Tidak ada data produk untuk diekspor.', 'info');
      return;
    }
    setExportingStockCardExcel(true);
    try {
      const res = await fetch('/api/inventory/export-stock-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: filteredAndSortedInventory,
          printedBy: adminUser?.full_name || adminUser?.user_metadata?.full_name || 'Admin',
          paperFormat: 'a4',
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Gagal membuat file Excel.');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const todayStr = new Date().toISOString().split('T')[0];
      a.download = `Kartu-Stok-BumiAyu-${todayStr}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('File Excel Kartu Stok berhasil diunduh!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Gagal mengekspor Excel.', 'error');
    } finally {
      setExportingStockCardExcel(false);
    }
  };

  // Search & Sorting Produk Master
  const [searchInventory, setSearchInventory] = useState('');
  const [categoryInventoryFilter, setCategoryInventoryFilter] = useState('ALL');
  const [sortInventoryBy, setSortInventoryBy] = useState<'sku' | 'name' | 'stock' | 'status'>('sku');
  const [sortInventoryOrder, setSortInventoryOrder] = useState<'asc' | 'desc'>('asc');

  // Modal Tambah Produk Baru
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [newProductForm, setNewProductForm] = useState({
    sku: '',
    name: '',
    category: 'Umum',
    initial_stock_pcs: 240,
  });
  const [productUnits, setProductUnits] = useState<Array<{
    id: string;
    unit_name: string;
    conversion_qty: number;
    purchase_price: number;
    price_grosir: number;
    price_ecer: number;
    is_default_sales: boolean;
  }>>([
    { id: '1', unit_name: 'KTN', conversion_qty: 24, purchase_price: 60000, price_grosir: 68000, price_ecer: 68000, is_default_sales: true },
    { id: '2', unit_name: 'BD', conversion_qty: 3, purchase_price: 7500, price_grosir: 8600, price_ecer: 8600, is_default_sales: false },
    { id: '3', unit_name: 'PCS', conversion_qty: 1, purchase_price: 2500, price_grosir: 2900, price_ecer: 2900, is_default_sales: false },
  ]);
  const [savingNewProduct, setSavingNewProduct] = useState(false);

  // Modal Daftarkan Toko / Supplier Baru (Admin)
  const [isAddStoreModalOpen, setIsAddStoreModalOpen] = useState(false);
  const [newStoreForm, setNewStoreForm] = useState({
    store_type: 'CUSTOMER' as 'CUSTOMER' | 'SUPPLIER',
    name: '',
    owner_name: '',
    phone_wa: '',
    address: '',
    zone_code: '',
    top_days: 0,
    default_sales_id: '',
  });
  const [savingNewStore, setSavingNewStore] = useState(false);

  const customerStoresList = useMemo(
    () =>
      masterStoresList.filter(
        (s) => (s.store_type || (s.code?.startsWith('SUP-') ? 'SUPPLIER' : 'CUSTOMER')) === 'CUSTOMER'
      ),
    [masterStoresList]
  );

  const supplierStoresList = useMemo(
    () =>
      masterStoresList.filter(
        (s) => (s.store_type || (s.code?.startsWith('SUP-') ? 'SUPPLIER' : 'CUSTOMER')) === 'SUPPLIER'
      ),
    [masterStoresList]
  );

  // Zona Wilayah Terpadu untuk Dropdown Tambah Toko
  const allDistinctZones = useMemo(() => {
    const set = new Set<string>(zoneList);
    masterStoresList.forEach((s) => {
      if (s.zone_code) set.add(s.zone_code);
    });
    return Array.from(set).sort();
  }, [zoneList, masterStoresList]);

  // Validasi Real-time SKU Duplikat untuk Tambah Produk Baru
  const skuDuplicateStatus = useMemo<'EMPTY' | 'DUPLICATE' | 'AVAILABLE'>(() => {
    const clean = (newProductForm.sku || '').trim().toUpperCase();
    if (!clean) return 'EMPTY';
    const exists = inventoryList.some((p) => (p.sku || '').toUpperCase() === clean);
    return exists ? 'DUPLICATE' : 'AVAILABLE';
  }, [newProductForm.sku, inventoryList]);

  // Kategori unik dari daftar produk master
  const availableInventoryCategories = useMemo(() => {
    const cats = new Set<string>();
    inventoryList.forEach((p) => {
      if (p.category && p.category.trim()) {
        cats.add(p.category.trim().toUpperCase());
      }
    });
    return Array.from(cats).sort();
  }, [inventoryList]);

  // Filter & Sorting Produk Sisi Admin
  const filteredAndSortedInventory = useMemo(() => {
    let result = [...inventoryList];

    // Filter Pencarian (SKU, Nama, Kategori, atau Nama Satuan - fuzzy & urutan kata fleksibel)
    if (searchInventory.trim()) {
      result = result.filter((p) => {
        const unitNames = (p.units || []).map((u: any) => u.unit_name);
        return fuzzyScore(searchInventory, [p.sku, p.name, p.category, ...unitNames]) > 0;
      });
    }

    // Filter Kategori
    if (categoryInventoryFilter !== 'ALL') {
      result = result.filter(
        (p) => (p.category || '').toUpperCase() === categoryInventoryFilter.toUpperCase()
      );
    }

    // Sorting
    result.sort((a, b) => {
      let comparison = 0;
      if (sortInventoryBy === 'sku') {
        comparison = (a.sku || '').localeCompare(b.sku || '', undefined, { numeric: true });
      } else if (sortInventoryBy === 'name') {
        comparison = (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
      } else if (sortInventoryBy === 'stock') {
        const stockA = Number(a.stock_base_unit || 0);
        const stockB = Number(b.stock_base_unit || 0);
        comparison = stockA - stockB;
      } else if (sortInventoryBy === 'status') {
        const stockA = Number(a.stock_base_unit || 0);
        const stockB = Number(b.stock_base_unit || 0);
        const statusA = stockA < 100 ? 0 : 1;
        const statusB = stockB < 100 ? 0 : 1;
        comparison = statusA - statusB;
      }
      return sortInventoryOrder === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [inventoryList, searchInventory, categoryInventoryFilter, sortInventoryBy, sortInventoryOrder]);

  const handleSortInventory = (column: 'sku' | 'name' | 'stock' | 'status') => {
    if (sortInventoryBy === column) {
      setSortInventoryOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortInventoryBy(column);
      setSortInventoryOrder('asc');
    }
  };

  // Modal Edit Produk Master
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [savingEditProduct, setSavingEditProduct] = useState(false);

  // Cek Auth Session
  useEffect(() => {
    async function init() {
      const today = new Date().toISOString().split('T')[0];
      const curMonth = new Date().toISOString().slice(0, 7);
      setRecapDate(today);
      setSelectedMonth(curMonth);
      setRouteForm((prev) => ({ ...prev, schedule_date: today }));
      setNewExpenseForm((prev) => ({ ...prev, expense_date: today }));

      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      let activeUser = session?.user;
      if (!activeUser) {
        try {
          const savedUserStr = localStorage.getItem('bumiayu_auth_user');
          if (savedUserStr) {
            activeUser = JSON.parse(savedUserStr);
          }
        } catch (e) {
          console.error(e);
        }
      }

      if (!activeUser) {
        router.push('/');
        return;
      }

      // Ambil profil terbaru dari tabel profiles untuk memastikan perubahan nama/username selalu tersinkronisasi
      try {
        let { data: dbProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', activeUser.id)
          .maybeSingle();

        // Fallback jika ID di localStorage berasal dari sesi DB lama: cocokkan berdasarkan username
        if (!dbProfile) {
          const fallbackUsername =
            (activeUser as { username?: string })?.username || activeUser.user_metadata?.username;
          if (fallbackUsername) {
            const { data: byUsername } = await supabase
              .from('profiles')
              .select('*')
              .eq('username', fallbackUsername)
              .maybeSingle();
            dbProfile = byUsername;
          }
        }

        if (dbProfile) {
          activeUser = {
            ...activeUser,
            ...dbProfile,
            user_metadata: {
              ...(activeUser.user_metadata || {}),
              full_name: dbProfile.full_name,
              username: dbProfile.username,
            },
          };
          localStorage.setItem('bumiayu_auth_user', JSON.stringify(activeUser));
        }
      } catch (e) {
        console.error('Failed to sync profile from DB:', e);
      }

      setAdminUser(activeUser);
      loadInvoiceTemplate();
      // Muat inventory fisik terlebih dahulu agar validasi stok instan & akurat
      await loadInventoryAndAudit();
      await loadOrders();
      await loadStores();
      await loadRoutes();
    }
    init();

    // Dengarkan event storage agar perubahan nama admin & template cetak faktur langsung terupdate
    const handleStorageChange = () => {
      try {
        const saved = localStorage.getItem('bumiayu_auth_user');
        if (saved) {
          setAdminUser(JSON.parse(saved));
        }
      } catch {}
      loadInvoiceTemplate();
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [router]);

  // Lock scroll saat ada modal terbuka di mobile & desktop (Requirement 3)
  const isAnyModalOpen = Boolean(
    editingOrder ||
    isAddPurchaseModalOpen ||
    isAddSalesOrderModalOpen ||
    printingOrdersList.length > 0 ||
    isAddProductModalOpen ||
    isAddStoreModalOpen ||
    editingProduct ||
    selectedInvoiceForSettlement ||
    isAddExpenseModalOpen ||
    modalDialog?.isOpen
  );

  useEffect(() => {
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
    } else {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [isAnyModalOpen]);

  // Load Toko Master untuk Pembelian
  const loadStores = async () => {
    try {
      const res = await fetch('/api/master/stores');
      const json = await res.json();
      if (json.stores) setMasterStoresList(json.stores);
    } catch (e) {
      console.error(e);
    }
  };

  // Load Orders dari API
  const loadOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch('/api/orders');
      const json = await res.json();
      if (json.data) {
        setOrders(json.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Load Rekap Muatan 24 Jam
  const loadRecap = async (date: string) => {
    setLoadingRecap(true);
    try {
      const res = await fetch(`/api/recap?date=${date}`);
      const json = await res.json();
      setRecapData(json);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRecap(false);
    }
  };

  // Load Audit Trails via /api/audit
  const loadAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const res = await fetch('/api/audit?limit=200');
      const json = await res.json();
      if (json.logs) setAuditLogs(json.logs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Load Inventory & Audit Trails (paralel)
  const loadInventoryAndAudit = async () => {
    try {
      const [prodRes, auditRes] = await Promise.all([
        fetch('/api/master/products'),
        fetch('/api/audit?limit=200'),
      ]);
      const [prodJson, auditJson] = await Promise.all([prodRes.json(), auditRes.json()]);
      if (prodJson.products) setInventoryList(prodJson.products);
      if (auditJson.logs) setAuditLogs(auditJson.logs);
    } catch (e) {
      console.error(e);
    }
  };

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (auditModuleFilter !== 'ALL' && log.module !== auditModuleFilter) return false;
      if (auditActionFilter !== 'ALL' && log.action_type !== auditActionFilter) return false;
      if (searchAudit.trim()) {
        const score = fuzzyScore(searchAudit, [
          log.action_type,
          log.module,
          log.record_id,
          log.notes,
          log.user?.full_name,
          log.user?.username,
        ]);
        if (score === 0) return false;
      }
      return true;
    });
  }, [auditLogs, auditModuleFilter, auditActionFilter, searchAudit]);

  // Ambil Snapshot Stok H-1 Manual
  const handleRefreshSnapshot = async () => {
    setRefreshingSnapshot(true);
    try {
      const supabase = createClient();
      const today = new Date().toISOString().split('T')[0];

      for (const p of inventoryList) {
        const currentStock = p.stock_base_unit || 0;
        await supabase.from('inventory_snapshots').upsert({
          snapshot_date: today,
          product_id: p.id,
          stock_base_unit: currentStock,
          is_manual_refresh: true,
        });
      }
      showToast('Snapshot stok H-1 berhasil disinkronisasi untuk sales!', 'success');
      await loadInventoryAndAudit();
    } catch (e: any) {
      showToast(e.message || 'Gagal sinkronisasi snapshot', 'error');
    } finally {
      setRefreshingSnapshot(false);
    }
  };

  // Load Beat Routes (Jadwal Rute Mingguan)
  const loadRoutes = async () => {
    setLoadingRoutes(true);
    try {
      const res = await fetch('/api/routes');
      const json = await res.json();
      if (json.data) setRouteSchedules(json.data);
      if (json.sales_list) {
        setSalesList(json.sales_list);
        if (!routeForm.sales_id && json.sales_list.length > 0) {
          setRouteForm((prev) => ({ ...prev, sales_id: json.sales_list[0].id }));
        }
      }
      if (json.zones) setZoneList(json.zones);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRoutes(false);
    }
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeForm.sales_id || !routeForm.schedule_date || routeForm.zone_codes.length === 0) {
      showToast('Pilih sales, tanggal, dan minimal 1 zona rute.', 'error');
      return;
    }
    setSavingRoute(true);
    try {
      const res = await fetch('/api/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...routeForm,
          admin_id: adminUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan rute');
      showToast(json.message || 'Jadwal rute berhasil disimpan!', 'success');
      await loadRoutes();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingRoute(false);
    }
  };

  const handleDeleteRoute = async (id: string) => {
    showConfirm('Hapus Jadwal Rute', 'Apakah Anda yakin ingin menghapus jadwal rute ini?', async () => {
      try {
        const res = await fetch(`/api/routes?id=${id}&admin_id=${adminUser?.id}`, {
          method: 'DELETE',
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal menghapus');
        showToast('Jadwal rute berhasil dihapus.', 'success');
        await loadRoutes();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
  };

  // Load Settlement & Piutang
  const loadSettlement = async (status = settlementFilter) => {
    setLoadingSettlement(true);
    try {
      const res = await fetch(`/api/settlement?status=${status}`);
      const json = await res.json();
      if (json.invoices) setSettlementInvoices(json.invoices);
      if (json.stores) setSettlementStores(json.stores);
      if (json.summary) setSettlementSummary(json.summary);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSettlement(false);
    }
  };

  const handleSaveSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForSettlement || settlementPayAmount <= 0) return;
    setSavingSettlement(true);
    try {
      const res = await fetch('/api/settlement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_id: selectedInvoiceForSettlement.id,
          amount: settlementPayAmount,
          payment_method: settlementPayMethod,
          notes: settlementNotes,
          user_id: adminUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan pembayaran');
      showToast(json.message || 'Pembayaran piutang berhasil dicatat!', 'success');
      setSelectedInvoiceForSettlement(null);
      setSettlementPayAmount(0);
      setSettlementNotes('');
      await loadSettlement();
      await loadOrders();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingSettlement(false);
    }
  };

  const [settlementSearchQuery, setSettlementSearchQuery] = useState('');
  const [selectedSettlementIds, setSelectedSettlementIds] = useState<string[]>([]);
  const [batchSettling, setBatchSettling] = useState(false);

  const handleBatchSettlement = () => {
    const targets = settlementInvoices.filter(
      (inv) => selectedSettlementIds.includes(inv.id) && inv.payment_status !== 'LUNAS' && Number(inv.remaining_balance || 0) > 0
    );
    if (targets.length === 0) {
      showToast('Pilih minimal 1 faktur yang belum lunas.', 'info');
      return;
    }
    const totalToPay = targets.reduce((s, inv) => s + Number(inv.remaining_balance || 0), 0);
    showConfirm(
      'Batch Pelunasan Faktur',
      `Lunaskan ${targets.length} faktur terpilih sekaligus senilai total Rp ${totalToPay.toLocaleString('id-ID')} (Tunai)?`,
      async () => {
        setBatchSettling(true);
        try {
          const results = await Promise.all(
            targets.map(async (inv) => {
              const res = await fetch('/api/settlement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  invoice_id: inv.id,
                  amount: Number(inv.remaining_balance || 0),
                  payment_method: 'TUNAI',
                  notes: 'Batch pelunasan oleh Admin',
                  user_id: adminUser?.id,
                }),
              });
              return res.ok;
            })
          );
          const successCount = results.filter(Boolean).length;
          showToast(`${successCount} dari ${targets.length} faktur berhasil dilunaskan!`, 'success');
          setSelectedSettlementIds([]);
          await loadSettlement();
          await loadOrders();
        } catch (err: any) {
          showToast(err.message || 'Gagal memproses batch pelunasan.', 'error');
        } finally {
          setBatchSettling(false);
        }
      },
      'Ya, Lunaskan Semua'
    );
  };

  // Load Expenses & Laba/Rugi (P&L)
  const loadExpenses = async (month = selectedMonth) => {
    setLoadingExpenses(true);
    try {
      const res = await fetch(`/api/expenses?month=${month}`);
      const json = await res.json();
      if (json.pnl) setPnlData(json.pnl);
      if (json.expenses) setExpensesList(json.expenses);
      if (json.category_breakdown) setCategoryBreakdown(json.category_breakdown);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingExpenses(false);
    }
  };

  const handleSaveNewExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpenseForm.amount || !newExpenseForm.description) return;
    setSavingNewExpense(true);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newExpenseForm,
          claimed_by: adminUser?.id,
          is_verified: true,
          verified_by: adminUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan pengeluaran');
      showToast(json.message || 'Pengeluaran operasional berhasil dicatat!', 'success');
      setIsAddExpenseModalOpen(false);
      setNewExpenseForm({
        category: 'BBM',
        amount: 50000,
        description: '',
        expense_date: new Date().toISOString().split('T')[0],
      });
      await loadExpenses();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingNewExpense(false);
    }
  };

  // Helper: Cek Peringatan Stok Gudang Kurang / Habis (Hanya jika inventory selesai di-load)
  const getStockAlert = (order: any) => {
    if (order.status !== 'SUBMITTED' && order.status !== 'PENDING_PAYMENT') return null;
    if (!order.items || order.items.length === 0) return null;
    // Hindari warning palsu saat data inventaris belum termuat di memori
    if (!inventoryList || inventoryList.length === 0) return null;

    const lowStockItems: { name: string; needed: number; available: number }[] = [];

    for (const it of order.items) {
      const p = inventoryList.find((prod) => prod.id === it.product_id);
      // Validasi hanya jika data produk ditemukan di master inventaris gudang
      if (!p) continue;

      const available = Number(p.stock_base_unit ?? 0);
      const needed = (it.quantity || 0) * (it.conversion_qty || 1);

      if (available < needed || available <= 0) {
        lowStockItems.push({
          name: it.product?.name || p.name || 'Produk',
          needed,
          available,
        });
      }
    }

    return lowStockItems.length > 0 ? lowStockItems : null;
  };

  // Approve Order Tunggal
  const handleApproveOrder = async (orderId: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const stockAlerts = targetOrder ? getStockAlert(targetOrder) : null;

    const executeApproval = async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'APPROVE',
            admin_id: adminUser.id,
          }),
        });

        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal menyetujui');

        showToast(json.message || 'Pesanan berhasil disetujui & faktur terbit!', 'success');
        await loadOrders();
        await loadInventoryAndAudit();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    };

    if (stockAlerts && stockAlerts.length > 0) {
      const details = stockAlerts
        .map((sa) => `• ${sa.name} (Tersisa: ${sa.available} PCS, Dibutuhkan: ${sa.needed} PCS)`)
        .join('\n');
      showConfirm(
        '⚠️ Peringatan Stok Gudang',
        `Stok gudang tidak mencukupi:\n${details}\n\nTetap setujui pesanan ini sekarang? (Stok akan otomatis dipotong dan pesanan lain yang memesan produk yang sama akan diberi tanda peringatan).`,
        executeApproval,
        'Tetap Setujui'
      );
    } else {
      showConfirm(
        'Konfirmasi Persetujuan',
        'Setujui pesanan ini? Stok fisik gudang akan otomatis dipotong dan faktur resmi diterbitkan.',
        executeApproval,
        'Setujui Sekarang'
      );
    }
  };

  // Approve Batch Terpilih (hanya pesanan SUBMITTED, eksekusi paralel & cek error per item)
  const handleApproveBatch = () => {
    const targetIds = orders
      .filter((o) => selectedOrderIds.includes(o.id) && o.status === 'SUBMITTED')
      .map((o) => o.id);

    if (targetIds.length === 0) {
      showToast('Pilih minimal 1 pesanan berstatus SUBMITTED untuk disetujui.', 'info');
      return;
    }

    showConfirm(
      'Konfirmasi Approve Batch',
      `Setujui ${targetIds.length} pesanan terpilih sekaligus? Stok gudang akan otomatis dipotong.`,
      async () => {
        try {
          const results = await Promise.all(
            targetIds.map(async (id) => {
              const res = await fetch(`/api/orders/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'APPROVE',
                  admin_id: adminUser?.id,
                }),
              });
              const json = await res.json().catch(() => ({}));
              return { ok: res.ok, error: json.error };
            })
          );

          const successCount = results.filter((r) => r.ok).length;
          const failCount = results.length - successCount;

          setSelectedOrderIds([]);
          if (failCount === 0) {
            showToast(`${successCount} pesanan berhasil disetujui & faktur terbit!`, 'success');
          } else if (successCount > 0) {
            showToast(`${successCount} disetujui, ${failCount} gagal diproses.`, 'info');
          } else {
            showToast(results[0]?.error || 'Gagal menyetujui pesanan terpilih.', 'error');
          }

          await Promise.all([loadOrders(), loadInventoryAndAudit()]);
        } catch (err: any) {
          showToast(err.message || 'Gagal memproses approve batch.', 'error');
        }
      },
      'Setujui Semua'
    );
  };

  // Cetak Faktur Terpilih (Batch)
  const handleBatchPrint = () => {
    loadInvoiceTemplate();
    const selectedApproved = orders
      .filter((o) => selectedOrderIds.includes(o.id) && o.status === 'APPROVED')
      .sort((a, b) => {
        const ta = new Date(a.created_at || a.order_date || 0).getTime();
        const tb = new Date(b.created_at || b.order_date || 0).getTime();
        if (ta !== tb) return ta - tb;
        const na = a.invoice?.invoice_no || a.order_no || '';
        const nb = b.invoice?.invoice_no || b.order_no || '';
        return na.localeCompare(nb, undefined, { numeric: true });
      });

    if (selectedApproved.length === 0) {
      showToast('Pilih minimal 1 pesanan yang sudah berstatus APPROVED untuk dicetak.', 'info');
      return;
    }

    setPrintingOrdersList(selectedApproved);
  };

  // Berikan Dispensasi Kredit (Bypass Token)
  const handleBypassCredit = (orderId: string) => {
    showPrompt(
      'Beri Dispensasi Kredit',
      'Masukkan kode / alasan dispensasi kredit untuk toko ini:',
      'ACC_OWNER_BUMIAYU',
      async (token?: string) => {
        if (!token) return;

        try {
          const res = await fetch(`/api/orders/${orderId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'BYPASS_CREDIT',
              admin_id: adminUser.id,
              bypass_token: token,
              admin_notes: `Dispensasi disetujui Owner: ${token}`,
            }),
          });
          const json = await res.json();
          showToast(json.message || 'Status pesanan berhasil diubah menjadi SUBMITTED', 'success');
          await loadOrders();
        } catch (e: any) {
          showToast(e.message, 'error');
        }
      }
    );
  };

  // Modal Faktur Pembelian Handlers
  const openAddPurchaseModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setPurchaseForm({
      store_id: supplierStoresList.length > 0 ? supplierStoresList[0].id : '',
      purchase_date: today,
      notes: '',
      items: [],
    });
    setIsAddPurchaseModalOpen(true);
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingPurchaseRef.current) return;
    if (!purchaseForm.store_id) {
      showToast('Pilih toko asal pembelian / supplier terlebih dahulu.', 'error');
      return;
    }
    if (purchaseForm.items.length === 0) {
      showToast('Tambahkan minimal 1 produk yang dibeli.', 'error');
      return;
    }

    submittingPurchaseRef.current = true;
    setSavingPurchase(true);
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...purchaseForm,
          admin_id: adminUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan faktur pembelian.');

      showToast(json.message || 'Faktur pembelian berhasil dibuat dan stok gudang bertambah!', 'success');
      setIsAddPurchaseModalOpen(false);
      await loadOrders();
      await loadInventoryAndAudit();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      submittingPurchaseRef.current = false;
      setSavingPurchase(false);
    }
  };

  // Buka Modal Edit Item Pesanan
  const openEditModal = (order: any) => {
    setEditingOrder(order);
    setEditItems(
      (order.items || []).map((it: any) => {
        const qty = Number(it.quantity ?? 0);
        const price = Number(it.unit_price ?? 0);
        const gross = qty * price;
        const subtotal = Number(it.total_price ?? gross);
        const discountPct = gross > 0 && subtotal < gross
          ? Math.round((1 - (subtotal / gross)) * 100 * 10) / 10
          : 0;

        return {
          id: it.id,
          product_id: it.product_id,
          product_unit_id: it.product_unit_id,
          sku: it.product?.sku || '',
          product_name: it.product?.name || 'Produk',
          unit_name: it.unit_name,
          quantity: it.quantity,
          conversion_qty: it.conversion_qty || 1,
          unit_price: it.unit_price,
          discount_percent: discountPct,
          total_price: subtotal,
        };
      }).sort((a: any, b: any) =>
        (a.product_name || '').localeCompare(b.product_name || '', undefined, { numeric: true })
      )
    );
    const topMatch = typeof order.admin_notes === 'string' ? order.admin_notes.match(/\[TOP:(\d+)\]/) : null;
    setEditTopDays(topMatch ? Number(topMatch[1]) : 0);
    setEditSalesId(order.sales_id || '');
    setEditStoreId(order.store_id || '');
    setAdminNotes((order.admin_notes || '').replace(/\[TOP:\d+\]\s*/g, '').trim());
  };

  // Modal Faktur Penjualan Baru Handlers (Poin 2 Permintaan User)
  const getDefaultSalesForStore = (store: any) => {
    const candidate = store?.default_sales_id || store?.created_by;
    if (
      candidate &&
      (salesList.some((s) => s.id === candidate) || adminUser?.id === candidate)
    ) {
      return candidate;
    }
    return salesList.length > 0 ? salesList[0].id : (adminUser?.id || '');
  };

  const openAddSalesOrderModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const firstStore = customerStoresList.length > 0 ? customerStoresList[0] : null;
    setNewSalesOrderForm({
      store_id: firstStore ? firstStore.id : '',
      sales_id: getDefaultSalesForStore(firstStore),
      order_date: today,
      top_days: 0,
      notes: '',
      items: [],
    });
    setIsAddSalesOrderModalOpen(true);
  };

  const handleSaveSalesOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSalesOrderRef.current) return;
    if (!newSalesOrderForm.store_id) {
      showToast('Pilih toko pelanggan terlebih dahulu.', 'error');
      return;
    }
    if (!newSalesOrderForm.sales_id) {
      showToast('Pilih sales penanggung jawab.', 'error');
      return;
    }
    if (newSalesOrderForm.items.length === 0) {
      showToast('Tambahkan minimal 1 produk pesanan.', 'error');
      return;
    }

    const executeSaveSalesOrder = async () => {
      if (submittingSalesOrderRef.current) return;
      submittingSalesOrderRef.current = true;
      setSavingSalesOrder(true);
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            store_id: newSalesOrderForm.store_id,
            sales_id: newSalesOrderForm.sales_id,
            order_date: newSalesOrderForm.order_date,
            delivery_date: newSalesOrderForm.order_date,
            top_days: newSalesOrderForm.top_days,
            items: [...newSalesOrderForm.items].sort((a, b) =>
              (a.product_name || '').localeCompare(b.product_name || '', undefined, { numeric: true })
            ),
            notes: newSalesOrderForm.notes,
            auto_approve: true,
            admin_id: adminUser?.id,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal menyimpan faktur penjualan.');

        showToast(json.message || 'Faktur penjualan berhasil disimpan & di-approve!', 'success');
        setIsAddSalesOrderModalOpen(false);
        // Refresh daftar order & stok di latar belakang tanpa memblokir UI
        void loadOrders();
        void loadInventoryAndAudit();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        submittingSalesOrderRef.current = false;
        setSavingSalesOrder(false);
      }
    };

    // Cek apakah ada item yang diambil melebihi stok tersedia
    const neededByProduct: Record<string, { name: string; needed: number }> = {};
    for (const it of newSalesOrderForm.items) {
      const qtyBase = Number(it.quantity || 0) * (Number(it.conversion_qty) || 1);
      if (!neededByProduct[it.product_id]) {
        neededByProduct[it.product_id] = { name: it.product_name || 'Produk', needed: 0 };
      }
      neededByProduct[it.product_id].needed += qtyBase;
    }

    const overStockAlerts: string[] = [];
    for (const [pid, info] of Object.entries(neededByProduct)) {
      const prod = inventoryList.find((p) => p.id === pid);
      const avail = Number(prod?.stock_base_unit || 0);
      if (info.needed > avail) {
        overStockAlerts.push(`${info.name} (Butuh: ${info.needed} PCS, Stok: ${avail} PCS)`);
      }
    }

    if (overStockAlerts.length > 0) {
      showConfirm(
        'Peringatan: Stok Item Tidak Mencukupi',
        `Item berikut melebihi stok tersedia:\n• ${overStockAlerts.join('\n• ')}\n\nKlik Batal untuk mengedit jumlah item, atau lanjutkan Simpan & Approve.`,
        () => {
          void executeSaveSalesOrder();
        },
        'Tetap Simpan & Approve'
      );
      return;
    }

    await executeSaveSalesOrder();
  };

  // Tambah Produk Baru ke Pesanan yang Diedit
  const handleAddNewItemToOrder = () => {
    const prod = inventoryList.find((p) => p.id === selectedAddProductId);
    if (!prod) return;

    const unit = (prod.units || []).find((u: any) => u.unit_name === selectedAddUnitName) || prod.units?.[0];
    const unitPrice = unit?.price_grosir || unit?.price_ecer || 0;
    const qty = Math.max(1, Number(addQty) || 1);
    const convQty = unit?.conversion_qty || 1;

    const newItem = {
      id: '', // Empty ID menandakan item baru
      product_id: prod.id,
      product_unit_id: unit?.id || '',
      product_name: prod.name,
      unit_name: unit?.unit_name || selectedAddUnitName || 'PCS',
      quantity: qty,
      conversion_qty: convQty,
      unit_price: unitPrice,
      total_price: qty * unitPrice,
    };

    setEditItems([...editItems, newItem]);
  };

  // Simpan Perubahan Kuantitas Item
  const handleSaveEditItems = async () => {
    if (!editingOrder) return;
    setSavingEdit(true);

    try {
      const res = await fetch(`/api/orders/${editingOrder.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EDIT_ITEMS',
          admin_id: adminUser.id,
          items: [...editItems].sort((a, b) =>
            (a.product_name || '').localeCompare(b.product_name || '', undefined, { numeric: true })
          ),
          admin_notes: adminNotes,
          top_days: editTopDays,
          sales_id: editSalesId || undefined,
          store_id: editStoreId || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan');

      showToast(json.message || 'Perubahan kuantitas faktur berhasil disimpan!', 'success');
      setEditingOrder(null);
      await loadOrders();
      await loadInventoryAndAudit();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  // Hapus Faktur / Pesanan
  const handleDeleteOrder = (order: any) => {
    showConfirm(
      'Hapus Faktur / Pesanan',
      `Hapus permanen ${order.order_no} (${order.store?.name || 'Toko'})? ${
        order.status === 'APPROVED'
          ? 'Stok gudang, faktur piutang, dan saldo hutang toko akan otomatis disesuaikan kembali.'
          : ''
      }`,
      async () => {
        try {
          const res = await fetch(`/api/orders/${order.id}?admin_id=${adminUser?.id || ''}`, {
            method: 'DELETE',
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || 'Gagal menghapus faktur.');
          showToast(json.message || 'Faktur berhasil dihapus.', 'success');
          await loadOrders();
          if (order.status === 'APPROVED') {
            void loadInventoryAndAudit();
          }
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      }
    );
  };

  // Handler Pengaturan Satuan Custom Produk Baru
  const handleAddCustomUnit = () => {
    setProductUnits([
      ...productUnits,
      {
        id: Math.random().toString(),
        unit_name: '',
        conversion_qty: 12,
        purchase_price: 0,
        price_grosir: 0,
        price_ecer: 0,
        is_default_sales: false,
      },
    ]);
  };

  const handleRemoveCustomUnit = (index: number) => {
    setProductUnits(productUnits.filter((_, i) => i !== index));
  };

  const handleUpdateUnitField = (index: number, field: string, val: any) => {
    const updated = [...productUnits];
    updated[index] = { ...updated[index], [field]: val };
    setProductUnits(updated);
  };

  const handleSetDefaultSalesUnit = (index: number) => {
    setProductUnits(
      productUnits.map((u, i) => ({
        ...u,
        is_default_sales: i === index,
      }))
    );
  };

  // Simpan Tambah Produk Baru dengan Validasi SKU Unik & Multi-Satuan Custom
  const handleSaveNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSku = (newProductForm.sku || '').trim().toUpperCase();
    if (!cleanSku) {
      showToast('ID / SKU Produk wajib diisi.', 'error');
      return;
    }

    if (inventoryList.some((p) => (p.sku || '').toUpperCase() === cleanSku)) {
      showToast(`ID / SKU "${cleanSku}" sudah digunakan oleh produk lain! Harap ganti ID unik.`, 'error');
      return;
    }

    if (productUnits.length === 0) {
      showToast('Minimal harus ada 1 satuan produk.', 'error');
      return;
    }

    const hasEmptyUnitName = productUnits.some((u) => !u.unit_name.trim());
    if (hasEmptyUnitName) {
      showToast('Semua nama satuan harus diisi.', 'error');
      return;
    }

    setSavingNewProduct(true);

    try {
      const unitsToSubmit = productUnits.map((u) => ({
        unit_name: u.unit_name.trim().toUpperCase(),
        conversion_qty: Number(u.conversion_qty) || 1,
        purchase_price: Number(u.purchase_price) || 0,
        price_grosir: Number(u.price_grosir) || 0,
        price_ecer: Number(u.price_grosir) || 0,
        is_default_sales: Boolean(u.is_default_sales),
      }));

      const res = await fetch('/api/master/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: cleanSku,
          name: newProductForm.name.trim(),
          category: newProductForm.category.trim() || 'Umum',
          base_unit: 'PCS',
          units: unitsToSubmit,
          initial_stock: Number(newProductForm.initial_stock_pcs) || 0,
          admin_id: adminUser?.id,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menambahkan produk');

      showToast(`Produk "${newProductForm.name}" (${cleanSku}) berhasil ditambahkan!`, 'success');
      setIsAddProductModalOpen(false);
      setNewProductForm({
        sku: '',
        name: '',
        category: 'Umum',
        initial_stock_pcs: 240,
      });
      setProductUnits([
        { id: '1', unit_name: 'KTN', conversion_qty: 24, purchase_price: 60000, price_grosir: 68000, price_ecer: 68000, is_default_sales: true },
        { id: '2', unit_name: 'BD', conversion_qty: 3, purchase_price: 7500, price_grosir: 8600, price_ecer: 8600, is_default_sales: false },
        { id: '3', unit_name: 'PCS', conversion_qty: 1, purchase_price: 2500, price_grosir: 2900, price_ecer: 2900, is_default_sales: false },
      ]);
      await loadInventoryAndAudit();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingNewProduct(false);
    }
  };

  // Simpan Tambah Toko / Supplier Baru dari Admin
  const handleSaveNewStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const isSupplier = newStoreForm.store_type === 'SUPPLIER';
    const finalZone = newStoreForm.zone_code.trim().toUpperCase() || (isSupplier ? 'SUPPLIER' : '');
    if (!newStoreForm.name.trim() || !newStoreForm.address.trim() || !finalZone) {
      showToast('Nama mitra, alamat, dan zona wilayah wajib diisi.', 'error');
      return;
    }
    setSavingNewStore(true);
    try {
      const res = await fetch('/api/master/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_type: newStoreForm.store_type,
          name: newStoreForm.name.trim(),
          owner_name: newStoreForm.owner_name.trim(),
          phone_wa: newStoreForm.phone_wa.trim(),
          address: newStoreForm.address.trim(),
          zone_code: finalZone,
          top_days: Number(newStoreForm.top_days) || 0,
          default_sales_id: newStoreForm.default_sales_id || undefined,
          created_by: adminUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal mendaftarkan data baru');

      showToast(
        `${isSupplier ? 'Supplier' : 'Toko'} ${newStoreForm.name} berhasil didaftarkan!`,
        'success'
      );
      await loadStores();
      if (json.store?.id) {
        if (isSupplier) {
          setPurchaseForm((prev) => ({ ...prev, store_id: json.store.id }));
        } else {
          setNewSalesOrderForm((prev) => ({
            ...prev,
            store_id: json.store.id,
            sales_id: getDefaultSalesForStore(json.store),
          }));
        }
      }
      setIsAddStoreModalOpen(false);
      setNewStoreForm({
        store_type: 'CUSTOMER',
        name: '',
        owner_name: '',
        phone_wa: '',
        address: '',
        zone_code: '',
        top_days: 0,
        default_sales_id: '',
      });
    } catch (err: any) {
      showToast(err.message || 'Gagal mendaftarkan data baru', 'error');
    } finally {
      setSavingNewStore(false);
    }
  };

  // Simpan Edit Master Produk
  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingEditProduct(true);

    try {
      const res = await fetch(`/api/master/products/${editingProduct.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: editingProduct.sku,
          name: editingProduct.name,
          category: editingProduct.category,
          stock_base_unit: Number(editingProduct.stock_base_unit),
          units: (editingProduct.units || []).map((u: any) => ({
            ...u,
            purchase_price: Number(u.purchase_price) || 0,
            price_grosir: Number(u.price_grosir) || 0,
            price_ecer: Number(u.price_grosir) || 0,
          })),
          admin_id: adminUser?.id,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan perubahan');

      showToast('Data produk berhasil diperbarui.', 'success');
      setEditingProduct(null);
      await loadInventoryAndAudit();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingEditProduct(false);
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('bumiayu_auth_user');
      localStorage.removeItem('bumiayu_role');
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch (e) {
      console.error(e);
    }
    router.replace('/');
  };

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = statusFilter === 'ALL' || o.status === statusFilter;
    const isPurchase = o.order_no?.startsWith('PO-') || o.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]');

    if (invoiceTypeFilter === 'SALES' && isPurchase) return false;
    if (invoiceTypeFilter === 'PURCHASE' && !isPurchase) return false;
    if (!matchesStatus) return false;

    if (orderDateFilter) {
      const oDate = (o.order_date || '').split('T')[0];
      if (oDate !== orderDateFilter) return false;
    }

    if (orderSearchQuery.trim()) {
      const score = fuzzyScore(orderSearchQuery, [
        o.order_no,
        o.store?.name,
        o.store?.address,
        o.store?.zone_code,
        o.sales?.full_name,
      ]);
      if (score === 0) return false;
    }

    return true;
  });

  const toggleSelectOrder = (id: string) => {
    if (selectedOrderIds.includes(id)) {
      setSelectedOrderIds(selectedOrderIds.filter((item) => item !== id));
    } else {
      setSelectedOrderIds([...selectedOrderIds, id]);
    }
  };

  const toggleSelectAll = () => {
    if (selectedOrderIds.length === filteredOrders.length) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    }
  };

  const countPending = orders.filter((o) => o.status === 'SUBMITTED').length;
  const countHold = orders.filter((o) => o.status === 'PENDING_PAYMENT').length;
  const countApproved = orders.filter((o) => o.status === 'APPROVED').length;
  const totalOmset = orders
    .filter((o) => o.status === 'APPROVED' && !o.order_no?.startsWith('PO-') && !o.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]'))
    .reduce((sum, o) => sum + Number(o.grand_total || 0), 0);

  const selectedSubmittedCount = orders.filter(
    (o) => selectedOrderIds.includes(o.id) && o.status === 'SUBMITTED'
  ).length;

  const selectedApprovedCount = orders.filter(
    (o) => selectedOrderIds.includes(o.id) && o.status === 'APPROVED'
  ).length;

  return (
    <>
    <div className={`min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 font-sans ${printingOrdersList.length > 0 ? 'print:hidden' : ''}`}>
      {/* Top Header Admin */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3.5 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-[#ddd6b9] font-bold shadow-md shadow-emerald-600/20 shrink-0">
            <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight">BumiAyu | Panel Owner</h1>
            <p className="text-[11px] sm:text-xs text-slate-500">
              Admin: <span className="font-semibold text-emerald-600">{adminUser?.full_name || adminUser?.user_metadata?.full_name || 'Owner'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            onClick={loadOrders}
            className="h-8 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            title="Muat Ulang Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={() => router.push('/admin/settings')}
            className="h-8 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            title="Buka Pengaturan Sistem & Desain Faktur"
          >
            <Settings className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
            <span className="hidden sm:inline">Pengaturan</span>
          </button>

          <button
            onClick={handleLogout}
            className="h-8 px-2.5 sm:px-3 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            title="Keluar"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* STATS CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">Perlu Direview</p>
            <p className="text-xl sm:text-2xl font-extrabold text-amber-500 mt-1">{countPending}</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Status SUBMITTED</p>
          </div>
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">Ditahan (Kredit Lock)</p>
            <p className="text-xl sm:text-2xl font-extrabold text-rose-500 mt-1">{countHold}</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Toko over limit / jatuh tempo</p>
          </div>
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">Siap Cetak / Kirim</p>
            <p className="text-xl sm:text-2xl font-extrabold text-emerald-600 mt-1">{countApproved}</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Faktur terbit & stok terpotong</p>
          </div>
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">Total Omset Disetujui</p>
            <p className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 truncate">
              Rp {totalOmset.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Faktur penjualan aktif</p>
          </div>
        </div>

        {/* TABS NAVIGATION (Memenuhi Seluruh Width dengan Space Between / Flex-1) */}
        <div className="w-full flex items-center justify-between border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-1 gap-1 sm:gap-2 no-scrollbar">
          <button
            onClick={() => setActiveTab('review')}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'review'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>Review & Faktur</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('recap');
              loadRecap(recapDate);
            }}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'recap'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Rekap 24 Jam</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('routes');
              loadRoutes();
            }}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'routes'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>Jadwal Rute Mingguan</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('settlement');
              loadSettlement();
            }}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'settlement'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Pelunasan & Piutang</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('finance');
              loadExpenses();
            }}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'finance'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <TrendingUp className="w-4 h-4 shrink-0" />
            <span>Beban & Laba/Rugi (P&L)</span>
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'inventory'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Boxes className="w-4 h-4 shrink-0" />
            <span>Stok & Produk</span>
          </button>
          <button
            onClick={() => setActiveTab('sales_performance')}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'sales_performance'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Performa Sales</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('audit');
              loadAuditLogs();
            }}
            className={`pb-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 whitespace-nowrap transition-all flex-1 min-w-max px-2.5 sm:px-3 text-center ${
              activeTab === 'audit'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Audit Logs</span>
          </button>
        </div>

        {/* TAB 1: REVIEW SALES ORDER */}
        {activeTab === 'review' && (
          <div className="space-y-4">
            {/* Action Bar & Filter: Sesuai Foto 1 (Row 1: Search & Filter, Row 2: Tombol Aksi) */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-3.5">
              {/* ROW 1: SEARCH & FILTER SAJA */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Filter Tipe Faktur: Sesuai Foto User */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">Filter:</span>
                    <div className="relative inline-flex items-center">
                      <select
                        value={invoiceTypeFilter}
                        onChange={(e) => setInvoiceTypeFilter(e.target.value as any)}
                        className="appearance-none text-xs font-bold pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                      >
                        <option value="ALL">Semua Faktur</option>
                        <option value="SALES">Faktur Penjualan (SO)</option>
                        <option value="PURCHASE">Faktur Pembelian (PO)</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Filter Status */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Filter className="w-3.5 h-3.5" /> Status:
                    </span>
                    <div className="relative inline-flex items-center">
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="appearance-none text-xs font-bold pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                      >
                        <option value="ALL">Semua Status ({orders.length})</option>
                        <option value="SUBMITTED">Menunggu Review ({countPending})</option>
                        <option value="PENDING_PAYMENT">Ditahan / Locked ({countHold})</option>
                        <option value="APPROVED">Disetujui / Approved ({countApproved})</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Filter Tanggal Order (Default: Hari Ini) */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Tanggal:
                    </span>
                    <DateDropdownPicker value={orderDateFilter} onChange={setOrderDateFilter} />
                    <button
                      type="button"
                      onClick={() => setOrderDateFilter(todayDateStr || new Date().toISOString().split('T')[0])}
                      className={`px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        todayDateStr && orderDateFilter === todayDateStr
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Hari Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderDateFilter('')}
                      className={`px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        !orderDateFilter
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Semua
                    </button>
                  </div>
                </div>

                {/* Search Input Box */}
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orderSearchQuery}
                    onChange={(e) => setOrderSearchQuery(e.target.value)}
                    placeholder="Cari No. Faktur, Toko, atau Sales..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
                  />
                  {orderSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setOrderSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* ROW 2: TOMBOL AKSI SAJA */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openAddSalesOrderModal}
                    className="h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    title="Buat Faktur Penjualan Manual untuk Sales"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    Buat Faktur Penjualan Baru
                  </button>

                  <button
                    type="button"
                    onClick={openAddPurchaseModal}
                    className="h-8 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all border border-slate-700 cursor-pointer"
                    title="Catat Stok Masuk & Faktur Pembelian Supplier"
                  >
                    <PackagePlus className="w-3.5 h-3.5 text-emerald-400" />
                    Buat Faktur Pembelian (Stok Masuk)
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAddStoreModalOpen(true)}
                    className="h-8 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
                    title="Daftarkan Toko Pelanggan Baru Langsung"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Tambah Toko Baru
                  </button>
                </div>

                {selectedOrderIds.length > 0 && (
                  <div className="flex items-center gap-2">
                    {selectedSubmittedCount > 0 && (
                      <button
                        onClick={handleApproveBatch}
                        className="h-8 px-3.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-extrabold text-xs shadow-sm shadow-green-600/30 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Terpilih ({selectedSubmittedCount})
                      </button>
                    )}

                    {selectedApprovedCount > 0 && (
                      <button
                        onClick={handleBatchPrint}
                        className="h-8 px-3.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs shadow-xs border border-slate-800 dark:border-slate-600 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                        title="Cetak faktur penjualan yang dipilih"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-400 dark:text-amber-300" />
                        Cetak Faktur ({selectedApprovedCount})
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Orders Table Simetris (Sesuai Foto 1 & Foto 5) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 w-12 text-center align-middle">
                        <button type="button" onClick={toggleSelectAll} className="flex items-center justify-center mx-auto">
                          {selectedOrderIds.length === filteredOrders.length && filteredOrders.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-4 align-middle">No. Pesanan / Faktur</th>
                      <th className="py-3 px-4 align-middle">Toko / Wilayah</th>
                      <th className="py-3 px-4 align-middle">Sales / Pembuat</th>
                      <th className="py-3 px-4 text-right align-middle">Grand Total</th>
                      <th className="py-3 px-4 text-center align-middle">Status</th>
                      <th className="py-3 px-4 text-center align-middle w-48">Aksi Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {loadingOrders ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500">
                          Memuat data pesanan...
                        </td>
                      </tr>
                    ) : filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500">
                          Tidak ada pesanan ditemukan.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => {
                        const isPurchase =
                          order.order_no?.startsWith('PO-') ||
                          order.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]');
                        const stockAlerts = getStockAlert(order);

                        return (
                          <tr
                            key={order.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-950/50 transition-colors"
                          >
                            <td className="py-3 px-4 text-center align-middle">
                              <button
                                type="button"
                                onClick={() => toggleSelectOrder(order.id)}
                                className="flex items-center justify-center mx-auto"
                              >
                                {selectedOrderIds.includes(order.id) ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400" />
                                )}
                              </button>
                            </td>
                            <td className="py-3 px-4 align-middle font-bold text-emerald-600">
                              <div className="flex items-center gap-1.5">
                                <span>{order.order_no}</span>
                                {isPurchase && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                    Beli Stok
                                  </span>
                                )}
                              </div>
                              {order.is_edited_by_admin && (
                                <span className="block text-[10px] text-amber-500 font-normal italic">
                                  *Direvisi Admin
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 align-middle">
                              <div className="font-extrabold text-slate-900 dark:text-slate-100">
                                {order.store?.name}
                                {isPurchase && (
                                  <span className="text-slate-500 font-normal text-[11px] ml-1">(Supplier)</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {order.store?.zone_code} | TOP: {order.store?.top_days === 0 ? 'Tunai' : `${order.store?.top_days} Hari`}
                              </div>

                              {/* Alert Warning Stok Kurang / Habis (Sesuai Permintaan User) */}
                              {stockAlerts && stockAlerts.length > 0 && (
                                <div className="mt-1.5 space-y-1">
                                  {stockAlerts.map((sa: any, sIdx: number) => (
                                    <div
                                      key={sIdx}
                                      className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md"
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                      <span>
                                        ⚠️ Stok Kurang: <span className="underline">{sa.name}</span> (Sisa: {sa.available} PCS, Butuh: {sa.needed} PCS) — Perlu Review Owner!
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 align-middle text-slate-600 dark:text-slate-300">
                              {order.sales?.full_name || 'Admin'}
                            </td>
                            <td className="py-3 px-4 text-right align-middle font-extrabold text-slate-900 dark:text-slate-100">
                              Rp {Number(order.grand_total).toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-center align-middle">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full font-extrabold text-[10px] tracking-wide uppercase border ${
                                  order.status === 'APPROVED'
                                    ? 'bg-green-100 text-green-800 border-green-300/80 dark:bg-green-950/80 dark:text-green-300 dark:border-green-700/60'
                                    : order.status === 'PENDING_PAYMENT'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300/80 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700/60'
                                    : 'bg-amber-100 text-amber-900 border-amber-300/80 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-700/60'
                                }`}
                              >
                                {order.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center align-middle">
                              {/* Tombol Simetris: Sesuai Foto 5 (Ukuran w-28 & h-8 Seragam) */}
                              <div className="flex items-center justify-center gap-2">
                                {/* Edit Button */}
                                <button
                                  onClick={() => openEditModal(order)}
                                  title="Lihat & Sesuaikan Kuantitas Item / Jatuh Tempo"
                                  className="w-8 h-8 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0 shadow-2xs cursor-pointer"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>

                                {/* Delete Button */}
                                <button
                                  onClick={() => handleDeleteOrder(order)}
                                  title="Hapus Faktur / Pesanan"
                                  className="w-8 h-8 rounded-xl border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center transition-colors shrink-0 shadow-2xs cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>

                                {/* Tombol Approve (Ukuran w-28 h-8) - Brighter Vibrant Green */}
                                {order.status === 'SUBMITTED' && (
                                  <button
                                    onClick={() => handleApproveOrder(order.id)}
                                    title="Approve & Potong Stok Fisik"
                                    className="w-28 h-8 rounded-xl bg-green-600 hover:bg-green-500 text-white font-extrabold text-[11px] shadow-sm shadow-green-600/30 flex items-center justify-center gap-1.5 transition-all shrink-0 active:scale-95"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Approve
                                  </button>
                                )}

                                {/* Tombol Bypass Credit (Ukuran w-28 h-8) */}
                                {order.status === 'PENDING_PAYMENT' && (
                                  <button
                                    onClick={() => handleBypassCredit(order.id)}
                                    title="Beri Dispensasi Kredit (Bypass Lock)"
                                    className="w-28 h-8 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-2xs flex items-center justify-center gap-1 shrink-0"
                                  >
                                    Bypass
                                  </button>
                                )}

                                {/* Tombol Cetak Faktur Penjualan */}
                                {order.status === 'APPROVED' && (
                                  <button
                                    onClick={() => {
                                      loadInvoiceTemplate();
                                      setPrintingOrdersList([order]);
                                    }}
                                    title="Cetak Faktur Penjualan"
                                    className="w-28 h-8 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-[11px] shadow-2xs border border-slate-800 dark:border-slate-600 flex items-center justify-center gap-1.5 transition-all shrink-0 active:scale-95 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5 text-amber-400 dark:text-amber-300" />
                                    Cetak Faktur
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REKAP MUATAN GUDANG 24 JAM */}
        {activeTab === 'recap' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
              <div>
                <h3 className="font-bold text-sm">Rekap Muatan Gudang 24 Jam (Consolidated Picking Sheet)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Akumulasi total Karton, Bendit, dan Pcs dari seluruh pesanan yang telah disetujui Owner.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <DateDropdownPicker
                  value={recapDate}
                  onChange={(newDate) => {
                    setRecapDate(newDate);
                    loadRecap(newDate);
                  }}
                />
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-400" />
                  Cetak Lembar Muat
                </button>
              </div>
            </div>

            {loadingRecap ? (
              <p className="p-8 text-center text-slate-500 text-xs">Menghitung akumulasi muatan...</p>
            ) : !recapData || recapData.summary?.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                Tidak ada pesanan berstatus APPROVED pada tanggal ini.
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden p-4">
                <div className="text-xs text-slate-500 mb-3 flex items-center justify-between">
                  <span>Total Faktur Masuk: <strong>{recapData.total_orders_count} Nota</strong></span>
                  <span>Diperbarui: {new Date(recapData.generated_at).toLocaleTimeString('id-ID')}</span>
                </div>

                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 uppercase text-[11px]">
                      <th className="p-3">Kode SKU</th>
                      <th className="p-3">Nama Produk</th>
                      <th className="p-3 text-center">Total Karton (KTN)</th>
                      <th className="p-3 text-center">Total Bendit (BD)</th>
                      <th className="p-3 text-center">Total Ecer (PCS)</th>
                      <th className="p-3 text-right">Ekuivalen Stok (PCS)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recapData.summary.map((row: any, i: number) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-950">
                        <td className="p-3 font-bold text-emerald-600">{row.sku}</td>
                        <td className="p-3 font-medium">{row.name}</td>
                        <td className="p-3 text-center font-extrabold text-sm text-slate-900 dark:text-slate-100">
                          {row.total_ktn > 0 ? `${row.total_ktn} KTN` : '-'}
                        </td>
                        <td className="p-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {row.total_bd > 0 ? `${row.total_bd} BD` : '-'}
                        </td>
                        <td className="p-3 text-center text-slate-600 dark:text-slate-400">
                          {row.total_pcs > 0 ? `${row.total_pcs} PCS` : '-'}
                        </td>
                        <td className="p-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {row.total_base_unit} PCS
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB: JADWAL RUTE SALES MINGGUAN (BEAT ROUTE)                         */}
        {/* ==================================================================== */}
        {activeTab === 'routes' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  Jadwal Rute Kunjungan Mingguan (Dynamic Beat Route)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tentukan penugasan wilayah rute untuk tiap sales selama 7 hari ke depan. Toko yang sejalur dapat digabungkan.
                </p>
              </div>
              <button
                type="button"
                onClick={loadRoutes}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRoutes ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Form Input / Update Jadwal Rute */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2 border-b pb-2 dark:border-slate-800">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Atur / Perbarui Rute Sales
                </h4>

                <form onSubmit={handleSaveRoute} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-bold block mb-1">Sales Lapangan</label>
                    <div className="relative">
                      <select
                        value={routeForm.sales_id}
                        onChange={(e) => setRouteForm({ ...routeForm, sales_id: e.target.value })}
                        className="w-full appearance-none px-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                        required
                      >
                        {salesList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} (@{s.username})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold block mb-1">Tanggal Kunjungan</label>
                    <DateDropdownPicker
                      value={routeForm.schedule_date}
                      onChange={(d) => setRouteForm({ ...routeForm, schedule_date: d })}
                    />
                    <div className="flex items-center gap-1.5 mt-2">
                      {[0, 1, 2].map((dayOffset) => {
                        const d = new Date();
                        d.setDate(d.getDate() + dayOffset);
                        const iso = d.toISOString().split('T')[0];
                        const label = dayOffset === 0 ? 'Hari Ini' : dayOffset === 1 ? 'Besok' : 'Lusa';
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => setRouteForm({ ...routeForm, schedule_date: iso })}
                            className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-colors ${
                              routeForm.schedule_date === iso
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700'
                                : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold block mb-1">Pilih Wilayah / Zona Toko (Bisa &gt;1)</label>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                      {zoneList.map((z) => {
                        const isChecked = routeForm.zone_codes.includes(z);
                        return (
                          <label
                            key={z}
                            className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors text-xs font-semibold ${
                              isChecked
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setRouteForm({
                                    ...routeForm,
                                    zone_codes: routeForm.zone_codes.filter((zc) => zc !== z),
                                  });
                                } else {
                                  setRouteForm({
                                    ...routeForm,
                                    zone_codes: [...routeForm.zone_codes, z],
                                  });
                                }
                              }}
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>{z}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold block mb-1">Catatan Instruksi Rute (Opsional)</label>
                    <input
                      type="text"
                      value={routeForm.notes}
                      onChange={(e) => setRouteForm({ ...routeForm, notes: e.target.value })}
                      placeholder="cth: Fokuskan penagihan piutang dan tawaran produk ecer..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingRoute}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingRoute ? 'Menyimpan...' : 'Simpan Penugasan Rute'}
                  </button>
                </form>
              </div>

              {/* Tabel Penugasan Rute Mingguan */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 border-b pb-2 dark:border-slate-800 flex items-center justify-between">
                  <span>Daftar Penugasan Rute Aktif</span>
                  <span className="text-xs font-normal text-slate-400">
                    {routeSchedules.length} Jadwal Tercatat
                  </span>
                </h4>

                {loadingRoutes ? (
                  <p className="text-xs text-slate-400 py-12 text-center">Memuat jadwal...</p>
                ) : routeSchedules.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
                    Belum ada jadwal rute yang ditentukan. Gunakan formulir di sebelah kiri untuk mengatur rute.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                          <th className="p-2.5">Tanggal</th>
                          <th className="p-2.5">Sales Lapangan</th>
                          <th className="p-2.5">Wilayah / Zona Terjadwal</th>
                          <th className="p-2.5">Catatan Rute</th>
                          <th className="p-2.5 text-center w-16">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {routeSchedules.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                            <td className="p-2.5 font-bold font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatDateDDMMYYYY(item.schedule_date)}
                            </td>
                            <td className="p-2.5 font-extrabold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {item.sales?.full_name}
                            </td>
                            <td className="p-2.5">
                              <div className="flex flex-wrap gap-1">
                                {item.zone_codes?.map((zc: string) => (
                                  <span
                                    key={zc}
                                    className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  >
                                    {zc}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-2.5 text-slate-500 text-[11px]">
                              {item.notes || '-'}
                            </td>
                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteRoute(item.id)}
                                title="Hapus jadwal"
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB: PELUNASAN & PIUTANG TOKO (SETTLEMENT)                           */}
        {/* ==================================================================== */}
        {activeTab === 'settlement' && (
          <div className="space-y-6">
            {/* KPI STATS CARDS PIUTANG */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Total Piutang Berjalan</p>
                <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                  Rp {Number(settlementSummary.total_piutang || 0).toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Seluruh nota belum lunas</p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Piutang Lewat Jatuh Tempo</p>
                <p className="text-xl font-extrabold text-rose-600 mt-1">
                  Rp {Number(settlementSummary.total_jatuh_tempo || 0).toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-rose-500 font-semibold mt-0.5">
                  {settlementSummary.overdue_count} Faktur Perlu Tagih
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Total Setoran Terkumpul</p>
                <p className="text-xl font-extrabold text-emerald-600 mt-1">
                  Rp {Number(settlementSummary.total_lunas_terbayar || 0).toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Uang kas & transfer masuk</p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <p className="text-xs font-semibold text-slate-500">Toko Terkunci (Over Limit)</p>
                <p className="text-xl font-extrabold text-amber-600 mt-1">
                  {settlementStores.filter((s) => s.is_locked).length} Toko
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Order ditahan otomatis</p>
              </div>
            </div>

            {/* TABEL FAKTUR PENJUALAN & PELUNASAN */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 dark:border-slate-800">
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-600" />
                    Daftar Faktur Penjualan & Status Pembayaran
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Verifikasi setoran uang masuk toko dan hapus piutang secara real-time.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Search Pelunasan */}
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={settlementSearchQuery}
                      onChange={(e) => setSettlementSearchQuery(e.target.value)}
                      placeholder="Cari No. Faktur, Toko, Wilayah..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
                    />
                    {settlementSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setSettlementSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {selectedSettlementIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBatchSettlement}
                      disabled={batchSettling}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {batchSettling ? 'Memproses...' : `Lunaskan Terpilih (${selectedSettlementIds.length})`}
                    </button>
                  )}

                  <span className="text-xs font-bold text-slate-500">Filter:</span>
                  <div className="relative inline-flex items-center">
                    <select
                      value={settlementFilter}
                      onChange={(e) => {
                        setSettlementFilter(e.target.value);
                        setSelectedSettlementIds([]);
                        loadSettlement(e.target.value);
                      }}
                      className="appearance-none text-xs font-bold pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                    >
                      <option value="ALL">Semua Faktur</option>
                      <option value="BELUM_LUNAS">Belum Lunas</option>
                      <option value="SEBAGIAN">Sebagian (Cicil)</option>
                      <option value="LUNAS">Lunas</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
                  </div>
                </div>
              </div>

              {loadingSettlement ? (
                <p className="text-xs text-slate-400 py-12 text-center">Memuat faktur piutang...</p>
              ) : (() => {
                const filteredSettlement = settlementSearchQuery.trim()
                  ? settlementInvoices.filter(
                      (inv) =>
                        fuzzyScore(settlementSearchQuery, [
                          inv.invoice_no,
                          inv.store?.name,
                          inv.store?.address,
                          inv.store?.zone_code,
                          inv.store?.code,
                        ]) > 0
                    )
                  : settlementInvoices;
                const unpaidFiltered = filteredSettlement.filter(
                  (inv) => inv.payment_status !== 'LUNAS' && Number(inv.remaining_balance || 0) > 0
                );
                const allUnpaidSelected =
                  unpaidFiltered.length > 0 && unpaidFiltered.every((inv) => selectedSettlementIds.includes(inv.id));

                if (filteredSettlement.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
                      Tidak ada faktur yang cocok dengan pencarian/filter ini.
                    </div>
                  );
                }

                return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                        <th className="p-3 w-10 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              if (allUnpaidSelected) {
                                setSelectedSettlementIds([]);
                              } else {
                                setSelectedSettlementIds(unpaidFiltered.map((inv) => inv.id));
                              }
                            }}
                            className="p-0.5 text-slate-500 hover:text-emerald-600 cursor-pointer"
                            title="Pilih semua faktur belum lunas"
                          >
                            {allUnpaidSelected ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </th>
                        <th className="p-3">No. Faktur</th>
                        <th className="p-3">Toko / Wilayah</th>
                        <th className="p-3">Jatuh Tempo</th>
                        <th className="p-3 text-right">Total Nilai</th>
                        <th className="p-3 text-right">Terbayar</th>
                        <th className="p-3 text-right">Sisa Piutang</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredSettlement.map((inv) => {
                        const remaining = Number(inv.remaining_balance || 0);
                        const canPay = inv.payment_status !== 'LUNAS' && remaining > 0;
                        const isChecked = selectedSettlementIds.includes(inv.id);
                        const isOverdue = inv.due_date < (todayDateStr || '2026-12-28') && inv.payment_status !== 'LUNAS';

                        return (
                          <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                            <td className="p-3 text-center">
                              {canPay ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedSettlementIds((prev) =>
                                      prev.includes(inv.id) ? prev.filter((x) => x !== inv.id) : [...prev, inv.id]
                                    )
                                  }
                                  className="p-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                                >
                                  {isChecked ? (
                                    <CheckSquare className="w-4 h-4 text-emerald-600" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-3 font-mono font-bold text-emerald-600">{inv.invoice_no}</td>
                            <td className="p-3">
                              <div className="font-extrabold text-slate-900 dark:text-slate-100">{inv.store?.name}</div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {inv.store?.zone_code} • TOP {inv.store?.top_days === 0 ? 'Tunai' : `${inv.store?.top_days} Hari`}
                              </div>
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isOverdue
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {isOverdue ? `Lewat (${formatDateDDMMYYYY(inv.due_date)})` : formatDateDDMMYYYY(inv.due_date)}
                              </span>
                            </td>
                            <td className="p-3 text-right font-semibold">
                              Rp {Number(inv.total_amount).toLocaleString('id-ID')}
                            </td>
                            <td className="p-3 text-right font-semibold text-emerald-600">
                              Rp {Number(inv.paid_amount || 0).toLocaleString('id-ID')}
                            </td>
                            <td className="p-3 text-right font-extrabold text-slate-900 dark:text-slate-100">
                              Rp {remaining.toLocaleString('id-ID')}
                            </td>
                            <td className="p-3 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap ${
                                  inv.payment_status === 'LUNAS'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : inv.payment_status === 'SEBAGIAN'
                                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                }`}
                              >
                                {(inv.payment_status || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              {inv.payment_status !== 'LUNAS' && remaining > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedInvoiceForSettlement(inv);
                                    setSettlementPayAmount(remaining);
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-2xs transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  Catat Bayar
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-semibold italic">Lunas</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                );
              })()}
            </div>

            {/* TABEL STATUS SALDO PIUTANG & GEMBOK TOKO */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 border-b pb-2 dark:border-slate-800">
                Status Piutang & Gembok Toko
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                      <th className="p-2.5">Kode Toko</th>
                      <th className="p-2.5">Nama Toko</th>
                      <th className="p-2.5">Wilayah</th>
                      <th className="p-2.5 text-right">Saldo Piutang Berjalan</th>
                      <th className="p-2.5 text-center">Status Gembok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {settlementStores.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                        <td className="p-2.5 font-mono font-bold text-emerald-600">{st.code}</td>
                        <td className="p-2.5 font-bold">{st.name}</td>
                        <td className="p-2.5">{st.zone_code}</td>
                        <td className="p-2.5 text-right font-extrabold text-slate-900 dark:text-slate-100">
                          Rp {Number(st.current_debt || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="p-2.5 text-center">
                          {st.is_locked ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 dark:border dark:border-rose-800">
                              🔒 Terkunci (Order Tertahan)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-700">
                              ✓ Normal (Lancar)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB: BEBAN OPERASIONAL & LABA / RUGI (P&L)                           */}
        {/* ==================================================================== */}
        {activeTab === 'finance' && (
          <div className="space-y-6">
            {/* Header Filter Bulan & Tombol Input Beban */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  Bulan Pembukuan:
                </span>

                {/* Dropdown Pilihan Bulan */}
                <div className="relative inline-flex items-center">
                  <select
                    value={selectedMonth ? selectedMonth.split('-')[1] : '11'}
                    onChange={(e) => {
                      const curYear = selectedMonth ? selectedMonth.split('-')[0] : '2026';
                      const newMonth = `${curYear}-${e.target.value}`;
                      setSelectedMonth(newMonth);
                      loadExpenses(newMonth);
                    }}
                    className="appearance-none text-xs font-bold pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                  >
                    <option value="01">Januari</option>
                    <option value="02">Februari</option>
                    <option value="03">Maret</option>
                    <option value="04">April</option>
                    <option value="05">Mei</option>
                    <option value="06">Juni</option>
                    <option value="07">Juli</option>
                    <option value="08">Agustus</option>
                    <option value="09">September</option>
                    <option value="10">Oktober</option>
                    <option value="11">November</option>
                    <option value="12">Desember</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
                </div>

                {/* Dropdown Pilihan Tahun */}
                <div className="relative inline-flex items-center">
                  <select
                    value={selectedMonth ? selectedMonth.split('-')[0] : '2026'}
                    onChange={(e) => {
                      const curMonthNum = selectedMonth ? selectedMonth.split('-')[1] : '11';
                      const newMonth = `${e.target.value}-${curMonthNum}`;
                      setSelectedMonth(newMonth);
                      loadExpenses(newMonth);
                    }}
                    className="appearance-none text-xs font-bold pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
                  >
                    <option value="2025">2025</option>
                    <option value="2026">2026</option>
                    <option value="2027">2027</option>
                    <option value="2028">2028</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    loadInvoiceTemplate();
                    setIsPrintPnlOpen(true);
                  }}
                  disabled={!pnlData}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-amber-400" />
                  Cetak Laba &amp; Rugi
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddExpenseModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Catat Beban Operasional Baru
                </button>
                <button
                  type="button"
                  onClick={() => loadExpenses(selectedMonth)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-slate-600"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingExpenses ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* 5 EXECUTIVE P&L FINANCIAL CARDS */}
            {pnlData && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">1. Total Omset (Revenue)</p>
                  <p className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                    Rp {Number(pnlData.total_revenue).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Penjualan faktur aktif</p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">2. HPP Modal Barang (COGS)</p>
                  <p className="text-lg font-extrabold text-rose-500 mt-1">
                    Rp {Number(pnlData.total_cogs).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Harga modal pokok per PCS</p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">3. Laba Kotor (Gross)</p>
                  <p className="text-lg font-extrabold text-emerald-600 mt-1">
                    Rp {Number(pnlData.gross_profit).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-emerald-600 font-bold mt-0.5">
                    Margin: {pnlData.gross_margin_pct}%
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">4. Beban Operasional</p>
                  <p className="text-lg font-extrabold text-amber-600 mt-1">
                    Rp {Number(pnlData.total_expenses).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">BBM, parkir, armada, dll</p>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">5. Laba Bersih (Net)</p>
                  <p className="text-xl font-extrabold mt-1">
                    Rp {Number(pnlData.net_profit).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-emerald-100 font-bold mt-0.5">
                    Net Margin: {pnlData.net_margin_pct}%
                  </p>
                </div>
              </div>
            )}

            {/* BREAKDOWN KATEGORI BIAYA OPERASIONAL */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 border-b pb-2 dark:border-slate-800">
                Breakdown Pengeluaran Operasional Bulan Ini
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { key: 'BBM', label: 'BBM Armada & Sales', icon: Fuel },
                  { key: 'PARKIR_RETRIBUSI', label: 'Parkir & Retribusi', icon: MapPin },
                  { key: 'REPARASI_ARMADA', label: 'Servis / Reparasi', icon: Truck },
                  { key: 'GAJI_BONUS', label: 'Gaji & Bonus', icon: DollarSign },
                  { key: 'OPERASIONAL_LAINNYA', label: 'Lain-Lain', icon: Receipt },
                ].map((cat) => {
                  const amt = categoryBreakdown[cat.key] || 0;
                  const Icon = cat.icon;
                  return (
                    <div
                      key={cat.key}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                        <Icon className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="font-bold truncate">{cat.label}</span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        Rp {amt.toLocaleString('id-ID')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* TABEL RINCIAN PENGELUARAN BULAN INI */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 border-b pb-2 dark:border-slate-800 flex items-center justify-between">
                <span>Rincian Catatan Pengeluaran ({expensesList.length} Transaksi)</span>
              </h4>

              {expensesList.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
                  Belum ada catatan pengeluaran di bulan ini. Klik tombol di atas untuk menambah.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                        <th className="p-2.5">No. Dokumen</th>
                        <th className="p-2.5">Tanggal</th>
                        <th className="p-2.5">Kategori</th>
                        <th className="p-2.5">Keterangan / Deskripsi</th>
                        <th className="p-2.5">Diajukan Oleh</th>
                        <th className="p-2.5 text-right">Nominal Pengeluaran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {expensesList.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                          <td className="p-2.5 font-mono font-bold text-emerald-600">{exp.expense_no}</td>
                          <td className="p-2.5 font-mono">{formatDateDDMMYYYY(exp.expense_date)}</td>
                          <td className="p-2.5 font-bold">
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {exp.category}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-700 dark:text-slate-300 font-semibold">{exp.description}</td>
                          <td className="p-2.5 text-slate-500">{exp.claimed_by_user?.full_name || 'Admin'}</td>
                          <td className="p-2.5 text-right font-extrabold text-slate-900 dark:text-slate-100">
                            Rp {Number(exp.amount).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: INVENTORY & MANAJEMEN MASTER PRODUK */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
              <div>
                <h3 className="font-bold text-sm">Monitoring Stok Gudang & Master Produk</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola kode unik (SKU), satuan bertingkat, dan stok fisik riil gudang.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddProductModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  Tambah Produk Baru
                </button>

                <button
                  type="button"
                  onClick={handleExportStockCardExcel}
                  disabled={exportingStockCardExcel}
                  className="px-3.5 py-2 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  title="Export kartu stok (.xlsx) untuk produk yang sedang ditampilkan"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  {exportingStockCardExcel ? 'Menyiapkan Excel...' : 'Export Kartu Stok (.xlsx)'}
                </button>

                <button
                  onClick={handleRefreshSnapshot}
                  disabled={refreshingSnapshot}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
                  title="Update acuan stok kemarin untuk sales"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingSnapshot ? 'animate-spin' : ''}`} />
                  Refresh Snapshot H-1
                </button>
              </div>
            </div>

            {/* TOOLBAR PENCARIAN & PENGURUTAN (SEARCH & SORT) */}
            <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Search Input Box */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInventory}
                    onChange={(e) => setSearchInventory(e.target.value)}
                    placeholder="Cari berdasarkan SKU, nama produk, kategori, satuan..."
                    className="w-full pl-10 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800 dark:text-slate-100"
                  />
                  {searchInventory && (
                    <button
                      type="button"
                      onClick={() => setSearchInventory('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filter Kategori & Selector Pengurutan */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {/* Category Filter Dropdown */}
                  {availableInventoryCategories.length > 0 && (
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5">
                      <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <select
                        value={categoryInventoryFilter}
                        onChange={(e) => setCategoryInventoryFilter(e.target.value)}
                        className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer pr-1"
                      >
                        <option value="ALL">Semua Kategori ({inventoryList.length})</option>
                        {availableInventoryCategories.map((cat) => {
                          const count = inventoryList.filter((p) => (p.category || '').toUpperCase() === cat).length;
                          return (
                            <option key={cat} value={cat}>
                              {cat} ({count})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {/* Quick Sort Dropdown */}
                  <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-400 font-medium shrink-0">Urut:</span>
                    <select
                      value={`${sortInventoryBy}-${sortInventoryOrder}`}
                      onChange={(e) => {
                        const [col, ord] = e.target.value.split('-') as [any, any];
                        setSortInventoryBy(col);
                        setSortInventoryOrder(ord);
                      }}
                      className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer pr-1"
                    >
                      <option value="sku-asc">SKU (A - Z)</option>
                      <option value="sku-desc">SKU (Z - A)</option>
                      <option value="name-asc">Nama Produk (A - Z)</option>
                      <option value="name-desc">Nama Produk (Z - A)</option>
                      <option value="stock-desc">Stok Gudang (Terbanyak)</option>
                      <option value="stock-asc">Stok Gudang (Tersedikit)</option>
                      <option value="status-asc">Status (Menipis Duluan)</option>
                      <option value="status-desc">Status (Aman Duluan)</option>
                    </select>
                  </div>

                  {/* Tombol Reset Filter jika aktif */}
                  {(searchInventory || categoryInventoryFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInventory('');
                        setCategoryInventoryFilter('ALL');
                      }}
                      className="px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              </div>

              {/* Status Bar Jumlah Produk & Tip */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span>
                  Menampilkan <strong>{filteredAndSortedInventory.length}</strong> dari <strong>{inventoryList.length}</strong> produk
                  {searchInventory && <span className="text-emerald-600 dark:text-emerald-400 ml-1 font-medium">untuk &ldquo;{searchInventory}&rdquo;</span>}
                </span>
                <span className="hidden sm:inline text-slate-400">
                  Tip: Klik judul kolom tabel untuk mengurutkan secara cepat
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden p-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-400 uppercase text-[11px]">
                      {/* Kolom SKU dengan Sorting */}
                      <th
                        onClick={() => handleSortInventory('sku')}
                        className="p-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors select-none"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>Kode Unik (SKU)</span>
                          {sortInventoryBy === 'sku' ? (
                            sortInventoryOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                          )}
                        </div>
                      </th>

                      {/* Kolom Nama dengan Sorting */}
                      <th
                        onClick={() => handleSortInventory('name')}
                        className="p-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors select-none"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>Nama Produk</span>
                          {sortInventoryBy === 'name' ? (
                            sortInventoryOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                          )}
                        </div>
                      </th>

                      <th className="p-3">Satuan & Harga Jual</th>

                      {/* Kolom Stok dengan Sorting */}
                      <th
                        onClick={() => handleSortInventory('stock')}
                        className="p-3 text-right cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors select-none"
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <span>Stok Fisik Gudang</span>
                          {sortInventoryBy === 'stock' ? (
                            sortInventoryOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                          )}
                        </div>
                      </th>

                      {/* Kolom Status dengan Sorting */}
                      <th
                        onClick={() => handleSortInventory('status')}
                        className="p-3 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors select-none"
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span>Status</span>
                          {sortInventoryBy === 'status' ? (
                            sortInventoryOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                          )}
                        </div>
                      </th>

                      <th className="p-3 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAndSortedInventory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400">
                          <div className="max-w-xs mx-auto space-y-2">
                            <Boxes className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                            <p className="font-semibold text-xs text-slate-700 dark:text-slate-300">Produk tidak ditemukan</p>
                            <p className="text-[11px] text-slate-400">
                              Tidak ada produk yang cocok dengan pencarian &ldquo;{searchInventory}&rdquo;
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchInventory('');
                                setCategoryInventoryFilter('ALL');
                              }}
                              className="px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              Reset Pencarian
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredAndSortedInventory.map((p) => {
                        const currentStock = p.stock_base_unit || 0;
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/50">
                            <td className="p-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.sku}</td>
                            <td className="p-3 font-bold">{p.name}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                              {p.units?.map((u: any) => (
                                <span key={u.id || u.unit_name} className="inline-block mr-2.5">
                                  <strong className="text-slate-800 dark:text-slate-200">{u.unit_name}:</strong> Rp {Number(u.price_grosir || 0).toLocaleString('id-ID')}
                                  {Number(u.purchase_price) > 0 && (
                                    <span className="text-slate-400 text-[10px]"> (Pokok: Rp {Number(u.purchase_price).toLocaleString('id-ID')})</span>
                                  )}
                                </span>
                              ))}
                            </td>
                            <td className="p-3 text-right font-extrabold text-sm">
                              {currentStock.toLocaleString('id-ID')} PCS
                            </td>
                            <td className="p-3 text-center">
                              {currentStock < 100 ? (
                                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-700 font-extrabold text-[11px] shadow-2xs">
                                  Menipis
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full bg-emerald-700 text-white dark:bg-emerald-600 dark:text-white font-extrabold text-[11px] shadow-2xs">
                                  Aman
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => setEditingProduct(p)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB PERFORMA SALES (OMSET PER DURASI) */}
        {activeTab === 'sales_performance' && (() => {
          const salesOrdersOnly = orders.filter((o) => {
            const isPurchase = o.order_no?.startsWith('PO-') || o.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]');
            if (isPurchase) return false;
            const d = (o.order_date || '').split('T')[0];
            if (perfStartDate && d < perfStartDate) return false;
            if (perfEndDate && d > perfEndDate) return false;
            return true;
          });

          const bySales: Record<string, {
            id: string;
            name: string;
            username: string;
            approvedOmset: number;
            pendingOmset: number;
            approvedCount: number;
            pendingCount: number;
            storeIds: Set<string>;
          }> = {};

          for (const s of salesList) {
            bySales[s.id] = {
              id: s.id,
              name: s.full_name || s.username || 'Sales',
              username: s.username || '',
              approvedOmset: 0,
              pendingOmset: 0,
              approvedCount: 0,
              pendingCount: 0,
              storeIds: new Set(),
            };
          }

          for (const o of salesOrdersOnly) {
            if (o.status === 'REJECTED' || o.status === 'CANCELLED') continue;
            const sid = o.sales_id || 'unknown';
            if (!bySales[sid]) {
              bySales[sid] = {
                id: sid,
                name: o.sales?.full_name || o.sales?.username || 'Admin / Lainnya',
                username: o.sales?.username || '',
                approvedOmset: 0,
                pendingOmset: 0,
                approvedCount: 0,
                pendingCount: 0,
                storeIds: new Set(),
              };
            }
            const amount = Number(o.grand_total || 0);
            if (o.status === 'APPROVED') {
              bySales[sid].approvedOmset += amount;
              bySales[sid].approvedCount += 1;
              if (o.store_id) bySales[sid].storeIds.add(o.store_id);
            } else {
              bySales[sid].pendingOmset += amount;
              bySales[sid].pendingCount += 1;
            }
          }

          const rankedSales = Object.values(bySales).sort(
            (a, b) => b.approvedOmset - a.approvedOmset || b.pendingOmset - a.pendingOmset
          );
          const totalApprovedOmset = rankedSales.reduce((s, r) => s + r.approvedOmset, 0);
          const totalApprovedCount = rankedSales.reduce((s, r) => s + r.approvedCount, 0);
          const totalPendingOmset = rankedSales.reduce((s, r) => s + r.pendingOmset, 0);
          const topSales = rankedSales[0];

          const applyPreset = (preset: 'today' | '7d' | 'month' | 'all') => {
            const now = new Date();
            const todayStr = now.toISOString().split('T')[0];
            if (preset === 'today') {
              setPerfStartDate(todayStr);
              setPerfEndDate(todayStr);
            } else if (preset === '7d') {
              const d = new Date();
              d.setDate(d.getDate() - 6);
              setPerfStartDate(d.toISOString().split('T')[0]);
              setPerfEndDate(todayStr);
            } else if (preset === 'month') {
              setPerfStartDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`);
              setPerfEndDate(todayStr);
            } else {
              setPerfStartDate('');
              setPerfEndDate('');
            }
          };

          return (
            <div className="space-y-4">
              {/* Filter Durasi Tanggal */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-slate-100">
                      <BarChart3 className="w-4 h-4 text-emerald-600" />
                      Performa & Omset Sales per Durasi
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Menghitung omset penjualan (faktur berstatus APPROVED) dan pesanan berjalan tiap sales pada rentang tanggal terpilih.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => applyPreset('today')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Hari Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('7d')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      7 Hari
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('month')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Bulan Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('all')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Semua
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-end gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Dari Tanggal</label>
                    <DateDropdownPicker value={perfStartDate} onChange={setPerfStartDate} />
                  </div>
                  <div className="pb-2 text-xs font-bold text-slate-400 hidden sm:block">—</div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Sampai Tanggal</label>
                    <DateDropdownPicker value={perfEndDate} onChange={setPerfEndDate} />
                  </div>
                </div>
              </div>

              {/* Ringkasan KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Omset Approved</div>
                  <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
                    Rp {totalApprovedOmset.toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Faktur Approved</div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                    {totalApprovedCount} Faktur
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Order Belum Approve</div>
                  <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                    Rp {totalPendingOmset.toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sales Tertinggi</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {topSales && topSales.approvedOmset > 0 ? topSales.name : '-'}
                  </div>
                  {topSales && topSales.approvedOmset > 0 && (
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Rp {topSales.approvedOmset.toLocaleString('id-ID')}
                    </div>
                  )}
                </div>
              </div>

              {/* Tabel Peringkat Performa Sales */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3 px-4 text-center w-14">Rank</th>
                        <th className="py-3 px-4">Nama Sales</th>
                        <th className="py-3 px-4 text-center">Faktur Approved</th>
                        <th className="py-3 px-4 text-center">Toko Terlayani</th>
                        <th className="py-3 px-4 text-right">Rata-rata / Faktur</th>
                        <th className="py-3 px-4 text-right">Order Pending</th>
                        <th className="py-3 px-4 text-right">Total Omset (Approved)</th>
                        <th className="py-3 px-4 w-44">Kontribusi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rankedSales.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                            Belum ada data sales atau transaksi pada durasi ini.
                          </td>
                        </tr>
                      ) : (
                        rankedSales.map((row, idx) => {
                          const pct = totalApprovedOmset > 0 ? Math.round((row.approvedOmset / totalApprovedOmset) * 1000) / 10 : 0;
                          const avg = row.approvedCount > 0 ? Math.round(row.approvedOmset / row.approvedCount) : 0;
                          return (
                            <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40">
                              <td className="py-3 px-4 text-center font-extrabold text-slate-700 dark:text-slate-300">
                                #{idx + 1}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-extrabold text-slate-900 dark:text-slate-100">{row.name}</div>
                                {row.username && (
                                  <div className="text-[10px] font-mono text-slate-400">@{row.username}</div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center font-bold">
                                {row.approvedCount}
                              </td>
                              <td className="py-3 px-4 text-center font-bold">
                                {row.storeIds.size} Toko
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-slate-600 dark:text-slate-300">
                                Rp {avg.toLocaleString('id-ID')}
                              </td>
                              <td className="py-3 px-4 text-right text-amber-600 dark:text-amber-400 font-semibold">
                                {row.pendingCount > 0 ? `Rp ${row.pendingOmset.toLocaleString('id-ID')} (${row.pendingCount})` : '-'}
                              </td>
                              <td className="py-3 px-4 text-right font-extrabold text-emerald-700 dark:text-emerald-400">
                                Rp {row.approvedOmset.toLocaleString('id-ID')}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-600 rounded-full transition-all"
                                      style={{ width: `${Math.min(100, pct)}%` }}
                                    />
                                  </div>
                                  <span className="font-mono font-bold text-[11px] w-11 text-right">{pct}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 4: AUDIT TRAIL LOGS */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Audit Trail Log (Transparansi Sistem)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Menampilkan {filteredAuditLogs.length} dari {auditLogs.length} catatan aktivitas terbaru.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={loadAuditLogs}
                  disabled={loadingAudit}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                  Refresh Log
                </button>
              </div>

              {/* Filter & Search Bar Audit */}
              <div className="flex flex-col md:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchAudit}
                    onChange={(e) => setSearchAudit(e.target.value)}
                    placeholder="Cari pelaku, nomor dokumen, modul, atau keterangan..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {searchAudit && (
                    <button
                      type="button"
                      onClick={() => setSearchAudit('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={auditModuleFilter}
                    onChange={(e) => setAuditModuleFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">Semua Modul</option>
                    <option value="SALES_ORDER">Sales Order</option>
                    <option value="INVOICE">Faktur</option>
                    <option value="INVENTORY">Stok & Pembelian</option>
                    <option value="MASTER_DATA">Master Data</option>
                    <option value="EXPENSE">Beban Operasional</option>
                    <option value="BEAT_ROUTE">Jadwal Rute</option>
                    <option value="USER_MANAGEMENT">Pengguna</option>
                  </select>

                  <select
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">Semua Aksi</option>
                    <option value="CREATE">CREATE</option>
                    <option value="UPDATE">UPDATE</option>
                    <option value="APPROVE">APPROVE</option>
                    <option value="SETTLEMENT">SETTLEMENT</option>
                    <option value="REJECT">REJECT</option>
                    <option value="DELETE">DELETE</option>
                    <option value="STOCK_REFRESH">STOCK_REFRESH</option>
                  </select>
                </div>
              </div>

              {loadingAudit ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Memuat audit logs...
                </div>
              ) : filteredAuditLogs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Belum ada catatan audit log yang cocok. Aktivitas baru akan tercatat otomatis di sini.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAuditLogs.map((log) => {
                    const actionBadgeClass =
                      log.action_type === 'APPROVE' || log.action_type === 'SETTLEMENT'
                        ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                        : log.action_type === 'DELETE' || log.action_type === 'REJECT'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                        : log.action_type === 'UPDATE'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                        : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200';

                    return (
                      <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${actionBadgeClass}`}>
                              {log.action_type}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                              {log.module}
                            </span>
                            {log.record_id && (
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                                #{log.record_id}
                              </span>
                            )}
                            <span className="text-[11px] text-slate-500">
                              oleh <strong className="text-slate-800 dark:text-slate-200">{log.user?.full_name || 'Sistem'}</strong>
                              {log.user?.username && <span className="text-slate-400"> (@{log.user.username})</span>}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 font-medium">{log.notes}</p>
                          {(log.old_value || log.new_value) && (
                            <details className="text-[11px] text-slate-400">
                              <summary className="cursor-pointer hover:text-slate-600 dark:hover:text-slate-300 select-none">
                                Lihat detail perubahan data
                              </summary>
                              <div className="mt-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[10px] space-y-1 overflow-x-auto">
                                {log.old_value && (
                                  <div>
                                    <span className="text-rose-500 font-bold">Sebelum:</span>{' '}
                                    {JSON.stringify(log.old_value)}
                                  </div>
                                )}
                                {log.new_value && (
                                  <div>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Sesudah:</span>{' '}
                                    {JSON.stringify(log.new_value)}
                                  </div>
                                )}
                              </div>
                            </details>
                          )}
                        </div>
                        <div className="text-left sm:text-right text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                          {new Date(log.timestamp).toLocaleString('id-ID')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODAL EDIT ITEM ORDER MODEL TABEL (SESUAI PERMINTAAN USER) */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-6xl xl:max-w-7xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Edit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Edit Faktur Penjualan (Sesuaikan Kuantitas / Produk)</h3>
                  <p className="text-xs text-slate-500">
                    No. SO: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{editingOrder.order_no}</strong> | Toko: <strong>{editingOrder.store?.name}</strong>
                  </p>
                </div>
              </div>
              <button onClick={() => setEditingOrder(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Header Ringkasan Pesanan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 block font-semibold mb-1">
                  {editingOrder.order_no?.startsWith('PO-') || editingOrder.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]')
                    ? 'Supplier / Pemasok:'
                    : 'Toko Pelanggan:'}
                </span>
                <SearchableStoreSelect
                  stores={
                    editingOrder.order_no?.startsWith('PO-') || editingOrder.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]')
                      ? supplierStoresList
                      : customerStoresList
                  }
                  value={editStoreId}
                  onChange={(id) => setEditStoreId(id)}
                  placeholder="Cari & ganti toko / wilayah..."
                />
                {(() => {
                  const activeStore =
                    [...customerStoresList, ...supplierStoresList].find((s: any) => s.id === editStoreId) ||
                    editingOrder.store;
                  const addr = (activeStore?.address || '').trim();
                  const zone = (activeStore?.zone_code || '').trim();
                  const fullAddr =
                    zone && !addr.toLowerCase().includes(zone.toLowerCase())
                      ? `${addr} ${zone}`.trim()
                      : addr || zone || '-';
                  return (
                    <span className="text-[10px] text-slate-500 block mt-1">
                      Alamat: {fullAddr}
                    </span>
                  );
                })()}
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-semibold mb-1">Sales Penanggung Jawab:</span>
                <select
                  value={editSalesId}
                  onChange={(e) => setEditSalesId(e.target.value)}
                  disabled={savingEdit}
                  className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  {salesList.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.username})
                    </option>
                  ))}
                  {adminUser && !salesList.some((s: any) => s.id === adminUser.id) && (
                    <option value={adminUser.id}>
                      {adminUser.full_name || 'Admin'} ({adminUser.username || 'admin'})
                    </option>
                  )}
                  {editSalesId &&
                    !salesList.some((s: any) => s.id === editSalesId) &&
                    adminUser?.id !== editSalesId && (
                      <option value={editSalesId}>
                        {editingOrder.sales?.full_name || 'Sales Terpilih'}
                      </option>
                    )}
                </select>
                <span className="text-[10px] text-slate-500 block font-mono mt-1">Tgl: {formatDateDDMMYYYY(editingOrder.order_date)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-semibold mb-1">Durasi Jatuh Tempo / TOP:</span>
                <select
                  value={editTopDays}
                  onChange={(e) => setEditTopDays(Number(e.target.value))}
                  disabled={savingEdit}
                  className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value={0}>Tunai / Cash (0 Hari)</option>
                  <option value={7}>TOP 7 Hari</option>
                  <option value={14}>TOP 14 Hari</option>
                  <option value={30}>TOP 30 Hari</option>
                  {![0, 7, 14, 30].includes(editTopDays) && (
                    <option value={editTopDays}>TOP {editTopDays} Hari</option>
                  )}
                </select>
              </div>
            </div>

            {/* Body Table Rincian Produk (Mendukung qty=0 untuk Retur) */}
            <TransactionItemsTable
              items={editItems}
              inventoryProducts={inventoryList}
              type={
                editingOrder.order_no?.startsWith('PO-') || editingOrder.admin_notes?.includes('[FAKTUR_PEMBELIAN_STOK]')
                  ? 'PURCHASE'
                  : 'SALE'
              }
              onChange={(updated) => setEditItems(updated)}
              disabled={savingEdit}
              allowZeroQty={true}
            />

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Catatan Penyesuaian Admin / Surat Jalan:</label>
              <input
                type="text"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="cth: Stok varian night 35cm disesuaikan ke 1 KTN..."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {/* Footer Aksi Modal (Poin 2: Tombol Batal Warna Merah) */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEditItems}
                disabled={savingEdit || editItems.length === 0}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingEdit ? 'Menyimpan...' : 'Simpan Revisi Faktur'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUAT FAKTUR PEMBELIAN (STOK MASUK) MODEL TABEL (SESUAI PERMINTAAN USER) */}
      {isAddPurchaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-6xl xl:max-w-7xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <PackagePlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Buat Faktur Pembelian (Stok Masuk)</h3>
                </div>
              </div>
              <button
                onClick={() => setIsAddPurchaseModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="space-y-4">
              {/* Header Form Pembelian */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800">
                {/* 1.a: Searchable Dropdown Supplier (Hanya SUPPLIER) */}
                <div className="md:col-span-5">
                  <SearchableStoreSelect
                    stores={supplierStoresList}
                    value={purchaseForm.store_id}
                    onChange={(id) => setPurchaseForm({ ...purchaseForm, store_id: id })}
                    onAddNewStore={() => {
                      setNewStoreForm((prev) => ({
                        ...prev,
                        store_type: 'SUPPLIER',
                        zone_code: prev.zone_code || 'SUPPLIER',
                      }));
                      setIsAddStoreModalOpen(true);
                    }}
                    label="Supplier / Pemasok"
                    placeholder="Ketik cari nama supplier..."
                    required
                  />
                </div>

                {/* 1.a: Pemilihan Tanggal */}
                <div className="md:col-span-3">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Tanggal Pembelian <span className="text-rose-500">*</span>
                  </label>
                  <DateDropdownPicker
                    value={purchaseForm.purchase_date}
                    onChange={(d) => setPurchaseForm({ ...purchaseForm, purchase_date: d })}
                  />
                </div>

                {/* 1.a: Catatan Tambahan */}
                <div className="md:col-span-4">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Catatan / No. Surat Jalan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={purchaseForm.notes}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, notes: e.target.value })}
                    placeholder="cth: DO Pabrik / Supplier No. 9812..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
                  />
                </div>
              </div>

              {/* Body Table Rincian Produk Pembelian (Poin 1.b, 1.c, 1.d, 1.e) */}
              <TransactionItemsTable
                items={purchaseForm.items}
                inventoryProducts={inventoryList}
                type="PURCHASE"
                onChange={(updated) => setPurchaseForm({ ...purchaseForm, items: updated })}
                disabled={savingPurchase}
              />

              {/* Footer Aksi Modal (Poin 2: Tombol Batal Warna Merah) */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsAddPurchaseModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPurchase || purchaseForm.items.length === 0}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingPurchase ? 'Menyimpan...' : 'Simpan Faktur & Masukkan Stok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL BUAT FAKTUR PENJUALAN BARU MODEL TABEL (SESUAI POIN 2 PENJUALAN) */}
      {isAddSalesOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-6xl xl:max-w-7xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Buat Faktur Penjualan Baru (Input Manual Admin)</h3>
                </div>
              </div>
              <button
                onClick={() => setIsAddSalesOrderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSalesOrder} className="space-y-4">
              {/* Header Form Penjualan: Toko, Sales, Tanggal, Catatan */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800">
                {/* Searchable Dropdown Toko Pelanggan (Hanya CUSTOMER) */}
                <div className="md:col-span-5">
                  <SearchableStoreSelect
                    stores={customerStoresList}
                    value={newSalesOrderForm.store_id}
                    autoFocus={true}
                    onChange={(id) => {
                      const chosenStore = customerStoresList.find((s) => s.id === id);
                      const autoSales = chosenStore ? getDefaultSalesForStore(chosenStore) : newSalesOrderForm.sales_id;
                      setNewSalesOrderForm({
                        ...newSalesOrderForm,
                        store_id: id,
                        sales_id: autoSales,
                      });
                    }}
                    onAddNewStore={() => {
                      setNewStoreForm((prev) => ({
                        ...prev,
                        store_type: 'CUSTOMER',
                        zone_code: prev.zone_code === 'SUPPLIER' ? '' : prev.zone_code,
                      }));
                      setIsAddStoreModalOpen(true);
                    }}
                    label="Toko Pelanggan"
                    placeholder="Ketik cari nama toko, kode, atau rute..."
                    showCreditDetails={true}
                    required
                  />
                </div>

                {/* Field Sales di Bagian Header */}
                <div className="md:col-span-4">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Sales Penanggung Jawab <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={newSalesOrderForm.sales_id}
                      onChange={(e) => setNewSalesOrderForm({ ...newSalesOrderForm, sales_id: e.target.value })}
                      className="w-full appearance-none pl-3 pr-8 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                      required
                    >
                      <option value="">-- Pilih Sales --</option>
                      {salesList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} (@{s.username})
                        </option>
                      ))}
                      {adminUser && !salesList.some((s) => s.id === adminUser.id) && (
                        <option value={adminUser.id}>Admin Kantor ({adminUser.full_name || adminUser.user_metadata?.full_name || 'Owner'})</option>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Pemilihan Tanggal Penjualan */}
                <div className="md:col-span-3">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Tanggal Penjualan <span className="text-rose-500">*</span>
                  </label>
                  <DateDropdownPicker
                    value={newSalesOrderForm.order_date}
                    onChange={(d) => setNewSalesOrderForm({ ...newSalesOrderForm, order_date: d })}
                  />
                </div>

                {/* Metode Pembayaran (Default Tunai / Cash) */}
                <div className="md:col-span-4">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Metode Pembayaran <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={newSalesOrderForm.top_days}
                      onChange={(e) => setNewSalesOrderForm({ ...newSalesOrderForm, top_days: Number(e.target.value) })}
                      className="w-full appearance-none pl-3 pr-8 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value={0}>Tunai / Cash (0 Hari)</option>
                      <option value={7}>Kredit / TOP 7 Hari</option>
                      <option value={14}>Kredit / TOP 14 Hari</option>
                      <option value={30}>Kredit / TOP 30 Hari</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Catatan Tambahan Penjualan */}
                <div className="md:col-span-8">
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Catatan Pesanan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={newSalesOrderForm.notes}
                    onChange={(e) => setNewSalesOrderForm({ ...newSalesOrderForm, notes: e.target.value })}
                    placeholder="cth: Pesanan titipan via WhatsApp dari Toko Barokah..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
                  />
                </div>
              </div>

              {/* Body Table Rincian Produk Penjualan */}
              <TransactionItemsTable
                items={newSalesOrderForm.items}
                inventoryProducts={inventoryList}
                type="SALE"
                onChange={(updated) => setNewSalesOrderForm({ ...newSalesOrderForm, items: updated })}
                disabled={savingSalesOrder}
              />

              {/* Footer Aksi Modal (Poin 2: Tombol Batal Warna Merah) */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsAddSalesOrderModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSalesOrder || newSalesOrderForm.items.length === 0}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSalesOrder ? 'Menyimpan & Approve...' : 'Simpan & Approve'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DAFTARKAN TOKO BARU DARI ADMIN */}
      {isAddStoreModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                    {newStoreForm.store_type === 'SUPPLIER'
                      ? 'Pendaftaran Supplier Baru'
                      : 'Pendaftaran Toko Pelanggan Baru'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStoreModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewStore} className="space-y-3.5">
              {/* Pilihan Tipe Mitra: Pelanggan vs Supplier */}
              <div>
                <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                  Tipe Mitra <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setNewStoreForm({
                        ...newStoreForm,
                        store_type: 'CUSTOMER',
                        zone_code: newStoreForm.zone_code === 'SUPPLIER' ? '' : newStoreForm.zone_code,
                      })
                    }
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      newStoreForm.store_type === 'CUSTOMER'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Pelanggan (Toko)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewStoreForm({
                        ...newStoreForm,
                        store_type: 'SUPPLIER',
                        zone_code: newStoreForm.zone_code || 'SUPPLIER',
                      })
                    }
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      newStoreForm.store_type === 'SUPPLIER'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Supplier (Pemasok)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                  Nama Toko Pelanggan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newStoreForm.name}
                  onChange={(e) => setNewStoreForm({ ...newStoreForm, name: e.target.value })}
                  placeholder="cth: Toko Berkah Abadi Jaya"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Nama Pemilik Toko
                  </label>
                  <input
                    type="text"
                    value={newStoreForm.owner_name}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, owner_name: e.target.value })}
                    placeholder="cth: H. Syamsul"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    No. WhatsApp / HP
                  </label>
                  <input
                    type="text"
                    value={newStoreForm.phone_wa}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, phone_wa: e.target.value })}
                    placeholder="cth: 08123456789"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                  Alamat Lengkap Toko <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={newStoreForm.address}
                  onChange={(e) => setNewStoreForm({ ...newStoreForm, address: e.target.value })}
                  placeholder="cth: Jl. Raya Paguyangan No. 45, Bumiayu"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                  Zona Wilayah / Rute Pasar <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={newStoreForm.zone_code}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, zone_code: e.target.value })}
                    className="w-full appearance-none px-3 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-bold cursor-pointer"
                  >
                    <option value="">-- Pilih Zona Rute atau Ketik Manual --</option>
                    {allDistinctZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <input
                  type="text"
                  value={newStoreForm.zone_code}
                  onChange={(e) => setNewStoreForm({ ...newStoreForm, zone_code: e.target.value.toUpperCase() })}
                  placeholder="Atau ketik nama/kode zona baru (cth: Z-KOTA-DIPONEGORO)..."
                  className="w-full mt-1.5 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-mono uppercase focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  required
                />
              </div>

              {newStoreForm.store_type === 'CUSTOMER' && (
                <div>
                  <label className="text-xs font-bold block mb-1 text-slate-800 dark:text-slate-200">
                    Sales Default (Penanggung Jawab)
                  </label>
                  <select
                    value={newStoreForm.default_sales_id}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, default_sales_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="">-- Sesuai Admin / Default --</option>
                    {salesList.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.username})
                      </option>
                    ))}
                    {adminUser && !salesList.some((s: any) => s.id === adminUser.id) && (
                      <option value={adminUser.id}>
                        {adminUser.full_name || 'Admin'} ({adminUser.username || 'admin'})
                      </option>
                    )}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddStoreModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNewStore}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingNewStore ? 'Menyimpan...' : 'Simpan Toko Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PRINT PREVIEW FAKTUR PENJUALAN */}
      {printingOrdersList.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="my-auto w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <Printer className="w-4 h-4 text-emerald-600" />
                  Pratinjau Cetak Faktur Penjualan
                </h3>
                <p className="text-xs text-slate-500">
                  {printHelperOnline
                    ? `Mode Dot-Matrix (ESC/P ${
                        invoiceTemplate?.dotMatrixFont === 'nlq_roman'
                          ? 'NLQ Roman'
                          : invoiceTemplate?.dotMatrixFont === 'nlq_sans_serif'
                          ? 'NLQ Sans Serif'
                          : 'Draft'
                      } ${invoiceTemplate?.dotMatrixPitch === '12cpi' ? '12 CPI • 92 kolom' : '10 CPI • 80 kolom'}) aktif • ${printingOrdersList.length} faktur siap cetak langsung.`
                    : printingOrdersList.length > 1
                    ? `Mencetak ${printingOrdersList.length} faktur terpilih sekaligus ke printer.`
                    : 'Format faktur penjualan siap dicetak sesuai konfigurasi template.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {printHelperOnline ? (
                  <button
                    type="button"
                    onClick={handlePrintEscpDirect}
                    disabled={printingEscp}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    {printingEscp
                      ? 'Mengirim ke Printer...'
                      : printingOrdersList.length > 1
                      ? `Cetak Semua (${printingOrdersList.length})`
                      : 'Cetak Faktur'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    {printingOrdersList.length > 1 ? `Cetak Semua (${printingOrdersList.length})` : 'Cetak Faktur'}
                  </button>
                )}

                <button onClick={() => setPrintingOrdersList([])} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Render Setiap Faktur Berurutan */}
            <div className="space-y-6 max-h-[70vh] overflow-y-auto p-2 bg-slate-100 dark:bg-slate-950 rounded-xl">
              {printingOrdersList.map((orderItem, oIdx) => {
                const invProps = buildOrderInvoiceProps(orderItem);
                const escpPages = printPreviewMode === 'escp' ? buildEscpPages(invProps) : [];
                return (
                  <div key={orderItem.id} className="space-y-3 pb-4 border-b border-dashed border-slate-300 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-500 px-2">
                      Faktur #{oIdx + 1} dari {printingOrdersList.length}: {orderItem.store?.name} ({orderItem.order_no})
                    </div>

                    {printPreviewMode === 'escp' ? (
                      <div className="space-y-4 overflow-x-auto">
                        {escpPages.map((pageLines, pIdx) => (
                          <div
                            key={pIdx}
                            className="w-fit mx-auto bg-[#fafaf7] text-black border border-slate-300 rounded-lg px-6 py-5 shadow-xs"
                          >
                            <div className="text-[10px] font-mono text-slate-400 mb-2 flex justify-between gap-4 border-b border-dashed border-slate-200 pb-1">
                              <span>
                                ESC/P{' '}
                                {invoiceTemplate?.dotMatrixFont === 'nlq_roman'
                                  ? 'NLQ Roman'
                                  : invoiceTemplate?.dotMatrixFont === 'nlq_sans_serif'
                                  ? 'NLQ Sans Serif'
                                  : 'Draft'}{' '}
                                {invoiceTemplate?.dotMatrixPitch === '12cpi' ? '12 CPI' : '10 CPI'} • 6 LPI (
                                {invoiceTemplate?.dotMatrixPitch === '12cpi' ? '92' : '80'} kolom × 30 baris = 9.5&quot; × 5.5&quot;)
                              </span>
                              <span>Lembar {pIdx + 1}/{escpPages.length}</span>
                            </div>
                            <pre className="font-mono text-[12px] sm:text-[13px] leading-[1.35] whitespace-pre">
                              {pageLines.map((ln, lIdx) => (
                                <span
                                  key={lIdx}
                                  className={ln.bold ? 'font-bold block' : 'block'}
                                >
                                  {ln.text || ' '}
                                </span>
                              ))}
                            </pre>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <ContinuousFormInvoice {...invProps} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PRINT LAPORAN LABA & RUGI (P&L) */}
      {isPrintPnlOpen && pnlData && (() => {
        const monthNames: Record<string, string> = {
          '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
          '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
          '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember',
        };
        const [yr, mo] = (selectedMonth || '2026-12').split('-');
        const periodLabel = `${monthNames[mo] || mo} ${yr}`;
        const pnlPayload: PnlPrintPayload = {
          periodLabel,
          printedAt: formatDateDDMMYYYY(todayDateStr || '2026-12-28'),
          totalRevenue: Number(pnlData.total_revenue || 0),
          totalCogs: Number(pnlData.total_cogs || 0),
          grossProfit: Number(pnlData.gross_profit || 0),
          grossMarginPct: Number(pnlData.gross_margin_pct || 0),
          totalExpenses: Number(pnlData.total_expenses || 0),
          netProfit: Number(pnlData.net_profit || 0),
          netMarginPct: Number(pnlData.net_margin_pct || 0),
          totalInventoryPurchases: Number(pnlData.total_inventory_purchases || 0),
          categoryBreakdown: categoryBreakdown || {},
          dotMatrixFont: invoiceTemplate?.dotMatrixFont || 'draft',
          dotMatrixPitch: invoiceTemplate?.dotMatrixPitch || '10cpi',
        };
        const pnlPages = buildEscpPnlPages(pnlPayload);

        const handlePrintPnlEscp = async () => {
          if (printingEscp) return;
          setPrintingEscp(true);
          try {
            const raw = buildEscpPnlRawDocument(pnlPayload);
            const res = await fetch('http://127.0.0.1:9100/print', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ raw: btoa(raw), isBase64: true }),
            });
            const json = await res.json();
            if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal cetak.');
            showToast(`Laporan Laba & Rugi ${periodLabel} berhasil dicetak ke ${json.printer || 'Epson LX-310'}!`, 'success');
          } catch {
            showToast('Helper Print Lokal (:9100) belum aktif. Gunakan Cetak Browser atau jalankan print-helper.', 'error');
          } finally {
            setPrintingEscp(false);
          }
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto print:hidden">
            <div className="my-auto w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
                <div>
                  <h3 className="font-bold text-base flex items-center gap-2">
                    <Printer className="w-4 h-4 text-emerald-600" />
                    Pratinjau Cetak Laporan Laba &amp; Rugi ({periodLabel})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Diformat pas 1 lembar kertas Continuous Form 9,5&quot; × 5,5&quot; (Epson LX-310).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {printHelperOnline ? (
                    <button
                      type="button"
                      onClick={handlePrintPnlEscp}
                      disabled={printingEscp}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      {printingEscp ? 'Mengirim ke Printer...' : 'Cetak Laporan'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      Cetak Laporan
                    </button>
                  )}
                  <button onClick={() => setIsPrintPnlOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="space-y-4 max-h-[70vh] overflow-y-auto p-2 bg-slate-100 dark:bg-slate-950 rounded-xl">
                {pnlPages.map((pageLines, pIdx) => (
                  <div
                    key={pIdx}
                    className="w-fit mx-auto bg-[#fafaf7] text-black border border-slate-300 rounded-lg px-6 py-5 shadow-xs"
                  >
                    <div className="text-[10px] font-mono text-slate-400 mb-2 flex justify-between gap-4 border-b border-dashed border-slate-200 pb-1">
                      <span>
                        ESC/P {pnlPayload.dotMatrixFont === 'nlq_roman' ? 'NLQ Roman' : pnlPayload.dotMatrixFont === 'nlq_sans_serif' ? 'NLQ Sans Serif' : 'Draft'}{' '}
                        {pnlPayload.dotMatrixPitch === '12cpi' ? '12 CPI' : '10 CPI'} • 6 LPI (9.5&quot; × 5.5&quot;)
                      </span>
                      <span>Lembar 1/1</span>
                    </div>
                    <pre className="font-mono text-[12px] sm:text-[13px] leading-[1.35] whitespace-pre">
                      {pageLines.map((ln, lIdx) => (
                        <span key={lIdx} className={ln.bold ? 'font-bold block' : 'block'}>
                          {ln.text || ' '}
                        </span>
                      ))}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL TAMBAH PRODUK BARU */}
      {isAddProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <PackagePlus className="w-4 h-4 text-emerald-600" />
                  Tambah Produk Baru (Master Stok)
                </h3>
              </div>
              <button onClick={() => setIsAddProductModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. ID Unik / SKU dengan Real-time Validation */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      ID / Kode Unik Produk (SKU) <span className="text-rose-500">*</span>
                    </label>
                    {skuDuplicateStatus === 'DUPLICATE' && (
                      <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> ID Sudah Terpakai!
                      </span>
                    )}
                    {skuDuplicateStatus === 'AVAILABLE' && (
                      <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ID Unik &amp; Tersedia
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="cth: CHR-MAXI-28 atau TAS-PROD-A"
                    value={newProductForm.sku}
                    onChange={(e) => setNewProductForm({ ...newProductForm, sku: e.target.value.toUpperCase() })}
                    className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono uppercase font-bold focus:outline-none transition-colors ${
                      skuDuplicateStatus === 'DUPLICATE'
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/20'
                        : skuDuplicateStatus === 'AVAILABLE'
                        ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/20'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {skuDuplicateStatus === 'DUPLICATE' && (
                    <p className="text-[11px] font-medium text-rose-500 mt-1">
                      ID/SKU &quot;{newProductForm.sku}&quot; sudah terdaftar di sistem. Mohon gunakan kode unik lain.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-800 dark:text-slate-200">Kategori</label>
                  <input
                    type="text"
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                    placeholder="cth: Kategori / Merek"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1 text-slate-800 dark:text-slate-200">
                    Nama Produk Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Sabun Mandi Herbal 100gr / Beras 5kg"
                    value={newProductForm.name}
                    onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-800 dark:text-slate-200">
                    Stok Fisik Awal (PCS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newProductForm.initial_stock_pcs}
                    onChange={(e) => setNewProductForm({ ...newProductForm, initial_stock_pcs: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-bold font-mono"
                  />
                </div>
              </div>

              {/* 2. Satuan Manual Custom Bertingkat */}
              <div className="space-y-3 pt-3 border-t dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Pengaturan Satuan Produk &amp; Harga (Manual Custom)
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomUnit}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Satuan
                  </button>
                </div>

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {productUnits.map((u, idx) => (
                    <div
                      key={u.id || idx}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-300">
                            {idx + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Satuan:</span>
                            <input
                              type="text"
                              required
                              value={u.unit_name}
                              onChange={(e) => handleUpdateUnitField(idx, 'unit_name', e.target.value.toUpperCase())}
                              placeholder="cth: BD / TAS"
                              className="w-20 px-2 py-1 text-xs font-extrabold uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 font-mono text-center focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="flex items-center gap-1 text-xs">
                            <span className="font-semibold text-slate-500">1 {u.unit_name || 'Satuan'} =</span>
                            <input
                              type="number"
                              min="1"
                              required
                              value={u.conversion_qty}
                              disabled={u.unit_name === 'PCS'}
                              onChange={(e) => handleUpdateUnitField(idx, 'conversion_qty', Math.max(1, Number(e.target.value)))}
                              className="w-16 px-1.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg text-center font-bold bg-white dark:bg-slate-900 disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <span className="font-bold text-slate-700 dark:text-slate-300">PCS</span>
                          </div>

                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-1 rounded-lg">
                            <input
                              type="radio"
                              name="default_sales_unit"
                              checked={u.is_default_sales}
                              onChange={() => handleSetDefaultSalesUnit(idx)}
                              className="text-emerald-600 focus:ring-emerald-500"
                            />
                            Default Sales
                          </label>

                          {productUnits.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomUnit(idx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                              title="Hapus satuan ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-800 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold mb-0.5">Harga Pokok (Modal Supplier Rp):</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={u.purchase_price}
                            onChange={(e) => handleUpdateUnitField(idx, 'purchase_price', Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 font-mono font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            placeholder="0"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold mb-0.5">Harga Jual (ke Toko Pelanggan Rp):</span>
                          <input
                            type="number"
                            min="0"
                            value={u.price_grosir}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              handleUpdateUnitField(idx, 'price_grosir', val);
                              handleUpdateUnitField(idx, 'price_ecer', val);
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 font-mono font-bold text-emerald-700 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNewProduct || skuDuplicateStatus === 'DUPLICATE' || !newProductForm.sku.trim()}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingNewProduct ? 'Menyimpan...' : 'Simpan Produk Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT MASTER PRODUK */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">Edit Master Produk</h3>
              </div>
              <button onClick={() => setEditingProduct(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Kode Unik (SKU)</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.sku}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Nama Produk</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Penyesuaian Stok Fisik Gudang (PCS)</label>
                <input
                  type="number"
                  min="0"
                  value={editingProduct.stock_base_unit}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock_base_unit: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl font-extrabold text-emerald-700 dark:text-emerald-400"
                />
              </div>

              {/* EDIT DAFTAR SATUAN & HARGA JUAL (Requirement 4) */}
              <div className="space-y-3 pt-2 border-t dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Tingkat Satuan & Harga Jual Produk
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const curUnits = editingProduct.units || [];
                      const newUnit = {
                        id: 'temp-' + Date.now(),
                        product_id: editingProduct.id,
                        unit_name: 'PACK',
                        conversion_qty: 1,
                        price_grosir: 0,
                        price_ecer: 0,
                        purchase_price: 0,
                        is_default_sales: false,
                      };
                      setEditingProduct({
                        ...editingProduct,
                        units: [...curUnits, newUnit],
                      });
                    }}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Satuan
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(editingProduct.units || []).map((u: any, uIdx: number) => (
                    <div
                      key={u.id || uIdx}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                            {uIdx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Satuan:
                          </span>
                          <input
                            type="text"
                            required
                            value={u.unit_name}
                            onChange={(e) => {
                              const updatedUnits = [...editingProduct.units];
                              updatedUnits[uIdx] = { ...updatedUnits[uIdx], unit_name: e.target.value.toUpperCase() };
                              setEditingProduct({ ...editingProduct, units: updatedUnits });
                            }}
                            className="w-20 px-2 py-1 text-xs font-extrabold uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            placeholder="KTN"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-slate-500 font-semibold">1 {u.unit_name || 'Satuan'} =</span>
                          <input
                            type="number"
                            min="1"
                            required
                            value={u.conversion_qty}
                            onChange={(e) => {
                              const updatedUnits = [...editingProduct.units];
                              updatedUnits[uIdx] = { ...updatedUnits[uIdx], conversion_qty: Number(e.target.value) || 1 };
                              setEditingProduct({ ...editingProduct, units: updatedUnits });
                            }}
                            className="w-16 px-2 py-1 text-xs font-bold text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <span className="text-slate-500 font-bold">PCS</span>

                          {(editingProduct.units || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const updatedUnits = editingProduct.units.filter((_: any, idx: number) => idx !== uIdx);
                                setEditingProduct({ ...editingProduct, units: updatedUnits });
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 ml-2 cursor-pointer"
                              title="Hapus Satuan ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Harga Pokok (Modal Supplier Rp)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={u.purchase_price || 0}
                            onChange={(e) => {
                              const updatedUnits = [...editingProduct.units];
                              updatedUnits[uIdx] = { ...updatedUnits[uIdx], purchase_price: Number(e.target.value) || 0 };
                              setEditingProduct({ ...editingProduct, units: updatedUnits });
                            }}
                            className="w-full px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            placeholder="0"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Harga Jual (ke Toko Pelanggan Rp) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            required
                            value={u.price_grosir || 0}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              const updatedUnits = [...editingProduct.units];
                              updatedUnits[uIdx] = {
                                ...updatedUnits[uIdx],
                                price_grosir: val,
                                price_ecer: val,
                              };
                              setEditingProduct({ ...editingProduct, units: updatedUnits });
                            }}
                            className="w-full px-2.5 py-1 text-xs font-extrabold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 font-mono"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEditProduct}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs cursor-pointer"
                >
                  {savingEditProduct ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CATAT PELUNASAN PIUTANG ADMIN */}
      {selectedInvoiceForSettlement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Banknote className="w-5 h-5 text-emerald-600" />
                Catat Pelunasan / Cicilan Piutang
              </h3>
              <button
                type="button"
                onClick={() => setSelectedInvoiceForSettlement(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 font-mono">
                {selectedInvoiceForSettlement.invoice_no}
              </div>
              <div className="font-bold text-slate-900 dark:text-slate-100">
                Toko: {selectedInvoiceForSettlement.store?.name}
              </div>
              <div className="flex items-center justify-between text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>Total Faktur: Rp {Number(selectedInvoiceForSettlement.total_amount).toLocaleString('id-ID')}</span>
                <span className="font-extrabold text-rose-600">
                  Sisa: Rp {Number(selectedInvoiceForSettlement.remaining_balance).toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <form onSubmit={handleSaveSettlement} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold block mb-1">Nominal Pembayaran Diterima (Rp)</label>
                <input
                  type="number"
                  min="1"
                  max={Number(selectedInvoiceForSettlement.remaining_balance)}
                  value={settlementPayAmount}
                  onChange={(e) => setSettlementPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-extrabold"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Metode Setoran</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['TUNAI', 'TRANSFER', 'GIRO'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSettlementPayMethod(m)}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        settlementPayMethod === m
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Catatan Setoran / Nomor Rekening</label>
                <input
                  type="text"
                  value={settlementNotes}
                  onChange={(e) => setSettlementNotes(e.target.value)}
                  placeholder="Contoh: Transfer BCA an. Toko Subur / Kasir Toko"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceForSettlement(null)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSettlement}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs disabled:opacity-50"
                >
                  {savingSettlement ? 'Menyimpan...' : 'Konfirmasi Setoran Lunas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CATAT BEBAN OPERASIONAL BARU ADMIN */}
      {isAddExpenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="my-auto w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Fuel className="w-5 h-5 text-emerald-600" />
                Catat Beban Operasional Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsAddExpenseModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewExpense} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold block mb-1">Kategori Pengeluaran</label>
                <div className="relative">
                  <select
                    value={newExpenseForm.category}
                    onChange={(e) => setNewExpenseForm({ ...newExpenseForm, category: e.target.value })}
                    className="w-full appearance-none px-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="BBM">BBM Armada Truk / Motor Sales</option>
                    <option value="PARKIR_RETRIBUSI">Parkir & Retribusi Pasar</option>
                    <option value="REPARASI_ARMADA">Servis / Reparasi / Ban Armada</option>
                    <option value="GAJI_BONUS">Gaji / Uang Makan / Bonus</option>
                    <option value="OPERASIONAL_LAINNYA">Biaya Operasional Lainnya</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Tanggal Pengeluaran</label>
                <DateDropdownPicker
                  value={newExpenseForm.expense_date}
                  onChange={(d) => setNewExpenseForm({ ...newExpenseForm, expense_date: d })}
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Nominal Biaya (Rp)</label>
                <input
                  type="number"
                  min="500"
                  step="500"
                  value={newExpenseForm.amount}
                  onChange={(e) => setNewExpenseForm({ ...newExpenseForm, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl font-extrabold"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Keterangan / Rincian Pengeluaran</label>
                <input
                  type="text"
                  value={newExpenseForm.description}
                  onChange={(e) => setNewExpenseForm({ ...newExpenseForm, description: e.target.value })}
                  placeholder="Contoh: Solar Isuzu Giga (G-9812-AA) Muatan Pasar Wage"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddExpenseModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-xs transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNewExpense}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs disabled:opacity-50"
                >
                  {savingNewExpense ? 'Menyimpan...' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TOAST CONTAINER & CUSTOM MODAL DIALOG */}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
      <CustomModalDialog config={modalDialog} onClose={() => setModalDialog(null)} />
    </div>

    {/* AREA KHUSUS PRINT FAKTUR (Hanya tampil saat window.print(), tanpa UI modal/navbar/URL) */}
    {printingOrdersList.length > 0 && (
      <div className="hidden print:block bg-white text-black">
        <style>{`@media print { @page { margin: 0; } }`}</style>
        {printingOrdersList.map((orderItem, oIdx) => (
          <div
            key={orderItem.id}
            style={{
              pageBreakAfter: oIdx === printingOrdersList.length - 1 ? 'auto' : 'always',
              breakAfter: oIdx === printingOrdersList.length - 1 ? 'auto' : 'page',
            }}
          >
            <ContinuousFormInvoice {...buildOrderInvoiceProps(orderItem)} />
          </div>
        ))}
      </div>
    )}

    {/* AREA KHUSUS PRINT LAPORAN LABA & RUGI (Fallback Browser Print) */}
    {isPrintPnlOpen && pnlData && (() => {
      const monthNames: Record<string, string> = {
        '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
        '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
        '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember',
      };
      const [yr, mo] = (selectedMonth || '2026-12').split('-');
      const periodLabel = `${monthNames[mo] || mo} ${yr}`;
      const pages = buildEscpPnlPages({
        periodLabel,
        printedAt: formatDateDDMMYYYY(todayDateStr || '2026-12-28'),
        totalRevenue: Number(pnlData.total_revenue || 0),
        totalCogs: Number(pnlData.total_cogs || 0),
        grossProfit: Number(pnlData.gross_profit || 0),
        grossMarginPct: Number(pnlData.gross_margin_pct || 0),
        totalExpenses: Number(pnlData.total_expenses || 0),
        netProfit: Number(pnlData.net_profit || 0),
        netMarginPct: Number(pnlData.net_margin_pct || 0),
        totalInventoryPurchases: Number(pnlData.total_inventory_purchases || 0),
        categoryBreakdown: categoryBreakdown || {},
        dotMatrixFont: invoiceTemplate?.dotMatrixFont || 'draft',
        dotMatrixPitch: invoiceTemplate?.dotMatrixPitch || '10cpi',
      });
      return (
        <div className="hidden print:block print:bg-white print:text-black print:p-6 invoice-print-force-black">
          <pre className="font-mono text-[11px] leading-[1.35] whitespace-pre">
            {pages[0].map((ln, idx) => (
              <span key={idx} className={ln.bold ? 'font-bold block' : 'block'}>
                {ln.text || ' '}
              </span>
            ))}
          </pre>
        </div>
      );
    })()}
    </>
  );
}
