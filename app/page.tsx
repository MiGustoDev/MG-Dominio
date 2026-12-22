"use client";

import type { Session } from "@supabase/supabase-js";
import {
  createProductPrice,
  deleteProductPrice,
  fetchDashboardRecords,
  fetchProductPrices,
  getAuthSession,
  getPdfSignedUrl,
  onAuthSessionChange,
  saveDashboardRecord,
  signInWithEmail,
  signOutUser,
  updateProductPrice,
  uploadPdfReport,
} from "@/lib/supabase-client";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "/operaciones/tiendaspropias";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Save,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  Users,
  Wrench,
} from "lucide-react";

type StoreKey = "vc" | "vl" | "canitas";
type StoreFilter = StoreKey | "all";
type Section =
  | "resumen"
  | "ventas"
  | "rentabilidad"
  | "delivery"
  | "cliente"
  | "personas"
  | "operacion"
  | "mantenimiento";
type DailyRow = {
  date: string;
  day: string;
  projectedSales: number;
  actualSales: number;
  projectedUnits: number;
  units: number;
  projectedOrders: number;
  orders: number;
};
type ProjectionDay = {
  date: string;
  sales?: number;
  orders?: number;
  units?: number;
};
type ConsumptionEntry = {
  date: string;
  product: string;
  units: number;
  unitPrice: number;
  amount: number;
  pricePending: boolean;
  group?: "empanadas" | "pizzas" | "bebidas" | "otros";
};
type Measure = "unidades" | "gramos" | "kilos";
type WasteEntry = {
  id: string;
  date: string;
  product: string;
  quantity: number;
  measure: Measure;
  unitCost: number;
  amount: number;
  pricePending: boolean;
};
type ExpenseEntry = {
  id: string;
  date: string;
  concept: string;
  category: string;
  amount: number;
};
type ReturnEntry = {
  id: string;
  date: string;
  motive: string;
  concept: string;
  product: string;
  quantity: number;
  status: "Aprobado" | "Rechazado" | "Pendiente";
  group: string;
  amount: number;
  pricePending?: boolean;
};
type SeizureEntry = {
  id: string;
  date: string;
  product: string;
  quantity: number;
  measure: Measure;
  unitCost: number;
  amount: number;
  reason: string;
  channel: string;
  pricePending: boolean;
};
type CostData = {
  internalUnits: number;
  internalAmount: number;
  internalEntries: ConsumptionEntry[];
  wasteUnits: number;
  wasteAmount: number;
  wasteEntries: WasteEntry[];
  expenses: number;
  expenseEntries: ExpenseEntry[];
  returnsCount: number;
  returnsAmount: number;
  returnEntries: ReturnEntry[];
  returnsConfirmedEmpty?: boolean;
  seizuresUnits: number;
  seizuresAmount: number;
  seizureEntries: SeizureEntry[];
};
type CostDetailKey =
  | "consumption"
  | "waste"
  | "expenses"
  | "returns"
  | "seizures";
type Channel = {
  sales: number;
  orders: number;
  rating: number;
  vendorLate: number;
  inaccuracy: number;
  claimAmount: number;
  prepTime: number;
  bfr: number;
};
type DeliveryData = {
  storeTotalSales: number;
  mercadoPago: Channel;
  tePido: Channel & {
    claims: number;
    reviews: number;
    shippingRevenue: number;
    salaries: number;
    commission: number;
    courierInvestment: number;
    averageOrderCost: number;
  };
  pedidosYa: Channel;
  rappi: Channel;
};
type DeliveryChannelKey = "mercadoPago" | "tePido" | "pedidosYa" | "rappi";
type SavedRecord = {
  store: StoreKey;
  month: string;
  week: string;
  section: string;
  data: string;
  updatedAt: string;
};
type RecordsResponse = { records: SavedRecord[] };
type SaveResponse = { ok: boolean; updatedAt: string };
type ProductPrice = {
  id: string;
  productName: string;
  priceType: "sale" | "cost";
  calculationType: "unit" | "yield";
  basePrice: number;
  presentationQuantity: number;
  updatedAt: string;
};
type OperationData = {
  auditDate: string;
  auditScore: number;
  auditFileName: string;
  auditFilePath?: string;
  auditFileData?: string;
  auditFindings: string[];
  auditActions: string[];
};
type ClientData = { googleRating: number; weeklyReviews: number };
type PersonRow = { id: string; name: string; role: string; status: string };
type PeopleData = { rows: PersonRow[]; vacancies: number; fileName: string };
type MaintenanceData = { fileName: string; filePath?: string; fileData?: string };

const stores: Record<StoreKey, { name: string; supervisor: string }> = {
  vc: { name: "Villa Crespo", supervisor: "Sasha Alfini" },
  vl: { name: "Vicente López", supervisor: "Martín Sastre" },
  canitas: { name: "Cañitas", supervisor: "Selene Hernández" },
};
const nav: [Section, string, typeof LayoutDashboard][] = [
  ["resumen", "Resumen", LayoutDashboard],
  ["ventas", "Ventas", BarChart3],
  ["rentabilidad", "Rentabilidad y costos", CircleDollarSign],
  ["delivery", "Gestión de delivery", ShoppingBag],
  ["cliente", "Cliente", Star],
  ["personas", "Personas", Users],
  ["operacion", "Estándares y desarrollo operativo", ClipboardCheck],
  ["mantenimiento", "Mantenimiento", Wrench],
];
const dayNames = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

const currentDashboardMonth = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return year && month ? `${year}-${month}` : new Date().toISOString().slice(0, 7);
};

const blankSales = (month = currentDashboardMonth(), week = "1"): DailyRow[] => {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = (Number(week) - 1) * 7 + 1;
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.UTC(year, monthNumber - 1, start + i));
    const iso = date.toISOString().slice(0, 10);
    return {
      date: iso,
      day: dayNames[date.getUTCDay()],
      projectedSales: 0,
      actualSales: 0,
      projectedUnits: 0,
      units: 0,
      projectedOrders: 0,
      orders: 0,
    };
  });
};
const normalizeSales = (
  value: unknown,
  month: string,
  week: string,
): DailyRow[] => {
  const fallback = blankSales(month, week);
  if (!Array.isArray(value)) return fallback;
  return fallback.map((base, i) => {
    const row = (value[i] || {}) as Partial<DailyRow>;
    const date = row.date || base.date;
    const parsed = new Date(`${date}T00:00:00Z`);
    return {
      ...base,
      ...row,
      date,
      day: Number.isNaN(parsed.getTime())
        ? row.day || base.day
        : dayNames[parsed.getUTCDay()],
    };
  });
};
const applyProjection = (rows: DailyRow[], history: ProjectionDay[]) => {
  if (!history.length) return rows;
  const source = [...history].sort((a, b) => a.date.localeCompare(b.date));
  return rows.map((row) => {
    const target = new Date(`${row.date}T00:00:00Z`);
    const weekday = target.getUTCDay();
    const occurrence = Math.floor((target.getUTCDate() - 1) / 7);
    const matches = source.filter(
      (item) => new Date(`${item.date}T00:00:00Z`).getUTCDay() === weekday,
    );
    const reference = matches[Math.min(occurrence, matches.length - 1)];
    return reference
      ? {
          ...row,
          // A value explicitly imported or edited in the weekly table is the
          // source of truth. The previous-month history only fills blanks; it
          // must never replace a projection the supervisor already saved.
          projectedSales:
            Number(row.projectedSales) > 0 ? row.projectedSales : (reference.sales ?? 0),
          projectedOrders:
            Number(row.projectedOrders) > 0 ? row.projectedOrders : (reference.orders ?? 0),
          projectedUnits:
            Number(row.projectedUnits) > 0 ? row.projectedUnits : (reference.units ?? 0),
        }
      : row;
  });
};
const cleanSyntheticUnitProjection = (history: ProjectionDay[]) => {
  const firstWeek = history.filter((item) => {
    const day = Number(item.date.slice(8, 10));
    return day >= 1 && day <= 7 && Number(item.units) > 0;
  });
  const units = firstWeek.map((item) => Number(item.units));
  const isUniformGeneratedWeek =
    firstWeek.length === 7 && Math.max(...units) - Math.min(...units) <= 1;
  if (!isUniformGeneratedWeek) return history;
  const affected = new Set(firstWeek.map((item) => item.date));
  return history.map((item) =>
    affected.has(item.date) ? { ...item, units: undefined } : item,
  );
};

// A monthly summary must use one row per calendar date. Weekly records can
// overlap after a report is re-uploaded or when the last week crosses into the
// following month; summing the raw arrays makes the store card and the global
// consolidation disagree. The most recently updated weekly record wins for a
// duplicated date, and dates outside the selected month are ignored.
const monthlySalesRows = (
  records: SavedRecord[],
  month: string,
  projectionHistory: ProjectionDay[] = [],
) => {
  const byDate = new Map<string, { row: DailyRow; updatedAt: string }>();
  records
    .filter((record) => record.section === "ventas")
    .forEach((record) => {
      const rows = JSON.parse(record.data) as DailyRow[];
      rows.forEach((row) => {
        if (!row.date?.startsWith(`${month}-`)) return;
        const previous = byDate.get(row.date);
        if (!previous || record.updatedAt >= previous.updatedAt) {
          byDate.set(row.date, { row, updatedAt: record.updatedAt });
        }
      });
    });
  const rows = [...byDate.values()]
    .map(({ row }) => row)
    .sort((a, b) => a.date.localeCompare(b.date));
  return applyProjection(rows, projectionHistory);
};
const blankCosts = (): CostData => ({
  internalUnits: 0,
  internalAmount: 0,
  internalEntries: [],
  wasteUnits: 0,
  wasteAmount: 0,
  wasteEntries: [],
  expenses: 0,
  expenseEntries: [],
  returnsCount: 0,
  returnsAmount: 0,
  returnEntries: [],
  seizuresUnits: 0,
  seizuresAmount: 0,
  seizureEntries: [],
});
const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
const consumptionGroup = (product: string, category = "") => {
  const name = normalizeText(product);
  const context = normalizeText(category);
  if (name.includes("matambre a la pizza")) return "empanadas" as const;
  if (/coca|sprite|agua|cerveza|gaseosa|fanta|schweppes/.test(name) || context.includes("bebida")) return "bebidas" as const;
  if (name.includes("muzza indi") || name.includes("muzzarella") || name.includes("jamon con morron") || context.includes("pizzas indi") || context.includes("pizzas al molde") || context.includes("family al molde")) return "pizzas" as const;
  return "empanadas" as const;
};
const returnStatus = (value: unknown): ReturnEntry["status"] => {
  const status = normalizeText(String(value || ""));
  if (status.includes("aprob")) return "Aprobado";
  if (status.includes("rechaz")) return "Rechazado";
  return "Pendiente";
};
const returnGroup = (product: string, concept = "") => {
  const category = String(concept).match(/\(([^()]+?)\s*->/i)?.[1]?.trim();
  if (category) return category;
  const name = normalizeText(product);
  if (/salsa|dip/.test(name)) return "Salsas";
  if (/pizza|muzza|muzzarella|fugazza|napolitana|jamon con morron/.test(name)) return "Pizzas";
  if (/coca|sprite|agua|cerveza|gaseosa|fanta|schweppes/.test(name)) return "Bebidas";
  return "Empanadas";
};
const reportNumber = (value: unknown) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const raw = value.trim().replace(/\s/g, "").replace(/\$/g, "");
  if (!raw) return 0;
  const normalized = raw.includes(",")
    ? raw.includes(".")
      ? raw.lastIndexOf(",") > raw.lastIndexOf(".")
        ? raw.replace(/\./g, "").replace(",", ".")
        : raw.replace(/,/g, "")
      : raw.replace(",", ".")
    : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};
const channel = (): Channel => ({
  sales: 0,
  orders: 0,
  rating: 0,
  vendorLate: 0,
  inaccuracy: 0,
  claimAmount: 0,
  prepTime: 0,
  bfr: 0,
});
const blankDelivery = (): DeliveryData => ({
  storeTotalSales: 0,
  mercadoPago: channel(),
  pedidosYa: channel(),
  rappi: channel(),
  tePido: {
    ...channel(),
    claims: 0,
    reviews: 0,
    shippingRevenue: 0,
    salaries: 0,
    commission: 0,
    courierInvestment: 0,
    averageOrderCost: 0,
  },
});
const normalizeDelivery = (value: Partial<DeliveryData> = {}): DeliveryData => ({
  storeTotalSales: Number(value.storeTotalSales) || 0,
  mercadoPago: { ...channel(), ...(value.mercadoPago || {}) },
  pedidosYa: { ...channel(), ...(value.pedidosYa || {}) },
  rappi: { ...channel(), ...(value.rappi || {}) },
  tePido: { ...blankDelivery().tePido, ...(value.tePido || {}) },
});
const isClosedDeliveryWeek = (value: DeliveryData) => {
  if (value.storeTotalSales > 0) return true;
  return (["pedidosYa", "rappi", "mercadoPago", "tePido"] as const).some((key) => {
    const item = value[key];
    return item.sales > 0 || item.orders > 0 || item.vendorLate !== 0 ||
      item.inaccuracy !== 0 || item.bfr !== 0 || item.claimAmount > 0;
  });
};
const isLoadedChannel = (item: Channel) =>
  item.sales > 0 || item.orders > 0 || item.rating !== 0 ||
  item.vendorLate !== 0 || item.inaccuracy !== 0 || item.bfr !== 0 || item.claimAmount > 0;
const isClosedWeekRecord = (record: Pick<SavedRecord, "month" | "week">) => {
  const [year, monthNumber] = record.month.split("-").map(Number);
  const closeDate = new Date(Date.UTC(year, monthNumber - 1, Number(record.week) * 7 + 1));
  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  return closeDate <= today;
};
const money = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n || 0);
const num = (n: number) =>
  new Intl.NumberFormat("es-AR").format(Math.max(0, Number(n) || 0));
const externalKpiStatus = (
  value: number,
  okLimit: number,
  followLimit: number,
  hasData = true,
) => {
  if (!hasData) return { className: "status-empty", label: "Sin carga" };
  if (value <= okLimit) return { className: "status-ok", label: "OK" };
  if (value <= followLimit)
    return { className: "status-watch", label: "Seguimiento" };
  return { className: "status-priority", label: "Prioridad" };
};
const blankOperation = (): OperationData => ({
  auditDate: "",
  auditScore: 0,
  auditFileName: "",
  auditFindings: [],
  auditActions: [],
});
const blankClient = (): ClientData => ({ googleRating: 0, weeklyReviews: 0 });
const blankPeople = (): PeopleData => ({ rows: [], vacancies: 0, fileName: "" });
const blankMaintenance = (): MaintenanceData => ({ fileName: "" });
const displayDate = (date: string) =>
  date ? new Date(`${date}T12:00:00`).toLocaleDateString("es-AR") : "—";
const dataLiveMoney = (value: unknown) => {
  const amount = reportNumber(value);
  return typeof value === "number" && amount > 0 && amount < 1000
    ? amount * 1000
    : amount;
};

export default function Dashboard() {
  const [store, setStore] = useState<StoreFilter>("all");
  const [month, setMonth] = useState(currentDashboardMonth);
  const [week, setWeek] = useState("1");
  const [section, setSection] = useState<Section>("resumen");
  const [sales, setSales] = useState<DailyRow[]>(() =>
    blankSales(currentDashboardMonth(), "1"),
  );
  const [costs, setCosts] = useState<CostData>(blankCosts);
  const [delivery, setDelivery] = useState<DeliveryData>(blankDelivery);
  const [operation, setOperation] = useState<OperationData>(blankOperation);
  const [client, setClient] = useState<ClientData>(blankClient);
  const [people, setPeople] = useState<PeopleData>(blankPeople);
  const [maintenance, setMaintenance] = useState<MaintenanceData>(blankMaintenance);
  const [projectionHistory, setProjectionHistory] = useState<ProjectionDay[]>([]);
  const [monthly, setMonthly] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;
    void getAuthSession().then((current) => {
      if (active) {
        setSession(current);
        setAuthReady(true);
      }
    });
    const unsubscribe = onAuthSessionChange((nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    void loadData();
  }, [session, store, month, week]);
  async function loadData() {
    setLoading(true);
    try {
      if (store === "all") {
        const payloads = await Promise.all(
          (Object.keys(stores) as StoreKey[]).map((key) =>
            fetchDashboardRecords({ store: key, month }),
          ),
        );
        setMonthly(payloads.flatMap((payload) => payload.records || []));
        setSales(blankSales(month, week));
        setCosts(blankCosts());
        setDelivery(blankDelivery());
        setOperation(blankOperation());
        setClient(blankClient());
        setPeople(blankPeople());
        setMaintenance(blankMaintenance());
        setUpdatedAt("");
        setSection("resumen");
        return;
      }
      const [weekJson, monthJson] = await Promise.all([
        fetchDashboardRecords({ store, month, week }),
        fetchDashboardRecords({ store, month }),
      ]);
      let nextSales = blankSales(month, week);
      setCosts(blankCosts());
      setDelivery(blankDelivery());
      setOperation(blankOperation());
      setClient(blankClient());
      setPeople(blankPeople());
      setMaintenance(blankMaintenance());
      for (const r of weekJson.records || []) {
        const data = JSON.parse(r.data);
        if (r.section === "ventas") nextSales = normalizeSales(data, month, week);
        if (r.section === "rentabilidad") {
          const dates = blankSales(month, week).map((day) => day.date);
          const weekStart = dates[0];
          const weekEnd = dates.at(-1) || weekStart;
          const expenseEntries = (data.expenseEntries || []).filter(
            (entry: ExpenseEntry) => entry.date >= weekStart && entry.date <= weekEnd,
          );
          setCosts({
            ...blankCosts(),
            ...data,
            expenses: Math.max(0, expenseEntries.reduce((sum: number, entry: ExpenseEntry) => sum + (Number(entry.amount) || 0), 0)),
            internalEntries: data.internalEntries || [],
            wasteEntries: data.wasteEntries || [],
            expenseEntries,
            returnEntries: (data.returnEntries || []).map((entry: Partial<ReturnEntry>) => ({
              ...entry,
              id: entry.id || crypto.randomUUID(),
              date: entry.date || "",
              motive: entry.motive || "Sin motivo informado",
              concept: entry.concept || "",
              product: entry.product || "",
              quantity: Number(entry.quantity) || 0,
              status: returnStatus(entry.status),
              group: entry.group || returnGroup(entry.product || "", entry.concept || ""),
              amount: Number(entry.amount) || 0,
            })),
            seizureEntries: data.seizureEntries || [],
          });
        }
        if (r.section === "delivery")
          setDelivery(normalizeDelivery(data));
        if (r.section === "operacion")
          setOperation({
            ...blankOperation(),
            ...data,
            auditFindings: data.auditFindings || [],
            auditActions: data.auditActions || [],
          });
        if (r.section === "cliente") setClient({ ...blankClient(), ...data });
        if (r.section === "personas") setPeople({ ...blankPeople(), ...data, rows: data.rows || [] });
        if (r.section === "mantenimiento") setMaintenance({ ...blankMaintenance(), ...data });
        setUpdatedAt(r.updatedAt);
      }
      const projectionRecord = (monthJson.records || []).find(
        (r) => r.section === "proyeccion",
      );
      const history = cleanSyntheticUnitProjection(projectionRecord
        ? (JSON.parse(projectionRecord.data) as ProjectionDay[])
        : []);
      setProjectionHistory(history);
      setSales(applyProjection(nextSales, history));
      setMonthly(monthJson.records || []);
    } finally {
      setLoading(false);
    }
  }
  async function saveProjection(history: ProjectionDay[]) {
    if (store === "all") return;
    const byDate = new Map(projectionHistory.map((item) => [item.date, item]));
    history.forEach((item) =>
      byDate.set(item.date, { ...byDate.get(item.date), ...item }),
    );
    const merged = cleanSyntheticUnitProjection([...byDate.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    ));
    setProjectionHistory(merged);
    setSales(applyProjection(sales, merged));
    await saveDashboardRecord({
      store,
      month,
      week: "0",
      section: "proyeccion",
      data: merged,
    });
  }
  async function save(
    sectionName: "ventas" | "rentabilidad" | "delivery" | "operacion" | "cliente" | "personas" | "mantenimiento",
    data: unknown,
  ) {
    if (store === "all") return;
    setSaving(true);
    setSaveError("");
    try {
      const json = await saveDashboardRecord({
        store,
        month,
        week,
        section: sectionName,
        data,
      });
      if (!json.ok) {
        setSaveError("No se pudo guardar en la base de datos. Si adjuntaste un PDF muy pesado, probá con uno más liviano.");
        return;
      }
      setUpdatedAt(json.updatedAt);
      await loadData();
    } finally {
      setSaving(false);
    }
  }
  async function saveCostsAndDelivery() {
    if (store === "all") return;
    setSaving(true);
    setSaveError("");
    try {
      const [costsRes, deliveryRes] = await Promise.all([
        saveDashboardRecord({ store, month, week, section: "rentabilidad", data: costs }),
        saveDashboardRecord({ store, month, week, section: "delivery", data: delivery }),
      ]);
      if (!costsRes.ok || !deliveryRes.ok) {
        setSaveError("No se pudo guardar en la base de datos. Revisá tu conexión e intentá nuevamente.");
        return;
      }
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  const totals = useMemo(
    () =>
      sales.reduce(
        (a, d) => ({
          projectedSales: a.projectedSales + d.projectedSales,
          actualSales: a.actualSales + d.actualSales,
          projectedUnits: a.projectedUnits + d.projectedUnits,
          units: a.units + d.units,
          projectedOrders: a.projectedOrders + d.projectedOrders,
          orders: a.orders + d.orders,
        }),
        {
          projectedSales: 0,
          actualSales: 0,
          projectedUnits: 0,
          units: 0,
          projectedOrders: 0,
          orders: 0,
        },
      ),
    [sales],
  );
  const monthlyTotals = useMemo(
    () => monthlySalesRows(monthly, month).reduce(
      (a, d) => ({
        sales: a.sales + (Number(d.actualSales) || 0),
        units: a.units + (Number(d.units) || 0),
        orders: a.orders + (Number(d.orders) || 0),
      }),
      { sales: 0, units: 0, orders: 0 },
    ),
    [monthly, month],
  );
  const totalStoreSales = totals.actualSales;
  const ticket = totals.orders ? totals.actualSales / totals.orders : 0;

  if (!authReady) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f7f3f4", color: "#5e0d1d" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 600 }}>
          <Loader2 size={18} className="spin" />
          Verificando sesión…
        </div>
      </main>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <main className="shell">
      <aside>
        <div className="brand">
          <div className="logo">
            <img src={`${BASE_PATH}/brand-reference.jpeg`} alt="Mi Gusto" />
          </div>
          <span>TIENDAS PROPIAS</span>
        </div>
        <nav>
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              className={section === key ? "active" : ""}
              onClick={() => setSection(store === "all" ? "resumen" : key)}
              disabled={store === "all" && key !== "resumen"}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <footer>
          <small>Coordinación de Operaciones</small>
          <strong>Lidya Tello</strong>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.16)", display: "flex", flexDirection: "column", gap: 6 }}>
            <small style={{ opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis" }}>{session.user.email}</small>
            <button
              type="button"
              onClick={() => void signOutUser()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(255,255,255,0.12)",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                padding: "6px 10px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <LogOut size={13} />
              Cerrar sesión
            </button>
          </div>
        </footer>
      </aside>
      <section className="work">
        <header>
          <div>
            <p className="eyebrow">TABLERO DE GESTIÓN</p>
            <h1>
              {store === "all"
                ? "Consolidado · 3 tiendas"
                : section === "resumen"
                  ? `Resumen · ${stores[store].name}`
                  : stores[store].name}
            </h1>
            <p>
              {store === "all"
                ? "Villa Crespo · Vicente López · Cañitas"
                : `Supervisión · ${stores[store].supervisor}`}
            </p>
          </div>
          <div className="controls">
            <Select
              label="Tienda"
              value={store}
              set={(v) => setStore(v as StoreFilter)}
              options={[
                ["all", "Consolidado · 3 tiendas"],
                ["vc", "Villa Crespo"],
                ["vl", "Vicente López"],
                ["canitas", "Cañitas"],
              ]}
            />
            <label className="select">
              <span>Mes</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </label>
            {store !== "all" && section !== "resumen" && (
              <Select
                label="Semana"
                value={week}
                set={setWeek}
                options={[1, 2, 3, 4, 5].map((n) => [String(n), `Semana ${n}`])}
              />
            )}
          </div>
        </header>
        <div className="content">
          <div className="updated">
            <span>
              {loading ? (
                <>
                  <Loader2 size={12} className="spin" />
                  Cargando
                </>
              ) : saveError ? (
                <>
                  <i style={{ background: "#b91c1c" }} />
                  <span style={{ color: "#b91c1c" }}>{saveError}</span>
                </>
              ) : (
                <>
                  <i />
                  Información guardada
                </>
              )}
            </span>
            <span>
              Última actualización ·{" "}
              {updatedAt
                ? new Date(updatedAt).toLocaleString("es-AR")
                : "Sin cargas"}
            </span>
          </div>
          {section === "resumen" && store === "all" && (
            <ConsolidatedOverview records={monthly} month={month} />
          )}
          {section === "resumen" && store !== "all" && (
            <Overview
              totals={totals}
              monthlyRecords={monthly}
              month={month}
              ticket={ticket}
              costs={costs}
              delivery={delivery}
              operation={operation}
              week={week}
              onOpen={setSection}
            />
          )}
          {store !== "all" && section === "ventas" && (
            <SalesSection
              rows={sales}
              setRows={setSales}
              totals={totals}
              ticket={ticket}
              onSave={() => save("ventas", sales)}
              onProjectionImport={saveProjection}
              saving={saving}
            />
          )}
          {store !== "all" && section === "rentabilidad" && (
            <CostsSection
              data={costs}
              setData={setCosts}
              delivery={delivery}
              setDelivery={setDelivery}
              sales={totalStoreSales}
              salesRows={sales}
              onSave={() => void saveCostsAndDelivery()}
              saving={saving}
            />
          )}
          {store !== "all" && section === "delivery" && (
            <DeliverySection
              data={delivery}
              setData={setDelivery}
              storeSales={totalStoreSales}
              onSave={() => save("delivery", delivery)}
              saving={saving}
            />
          )}
          {store !== "all" && section === "cliente" && (
            <ClientSection data={client} setData={setClient} onSave={() => save("cliente", client)} saving={saving} />
          )}
          {store !== "all" && section === "personas" && (
            <PeopleSection data={people} setData={setPeople} month={month} week={week} store={store} onSave={() => save("personas", people)} saving={saving} />
          )}
          {store !== "all" && section === "operacion" && (
            <OperationSection
              data={operation}
              setData={setOperation}
              monthlyRecords={monthly}
              store={store}
              month={month}
              week={week}
              onSave={() => save("operacion", operation)}
              saving={saving}
            />
          )}
          {store !== "all" && section === "mantenimiento" && (
            <MaintenanceSection
              data={maintenance}
              setData={setMaintenance}
              onSave={() => save("mantenimiento", maintenance)}
              saving={saving}
              store={store}
              month={month}
              week={week}
            />
          )}
          {![
            "resumen",
            "ventas",
            "rentabilidad",
            "delivery",
            "operacion",
            "cliente",
            "personas",
            "mantenimiento",
          ].includes(section) && (
            <Upcoming title={nav.find((x) => x[0] === section)?.[1] || ""} />
          )}
        </div>
      </section>
    </main>
  );
}

function ConsolidatedOverview({
  records,
  month,
}: {
  records: SavedRecord[];
  month: string;
}) {
  const rows = (Object.keys(stores) as StoreKey[]).map((key) => {
    const storeRecords = records.filter((r) => r.store === key);
    const projectionRecord = storeRecords.find((r) => r.section === "proyeccion");
    const projectionHistory = cleanSyntheticUnitProjection(projectionRecord
      ? (JSON.parse(projectionRecord.data) as ProjectionDay[])
      : []);
    const totals = monthlySalesRows(storeRecords, month, projectionHistory).reduce(
      (acc, day) => {
          acc.sales += Number(day.actualSales) || 0;
          if ((Number(day.actualSales) || 0) > 0)
            acc.projectedSales += Number(day.projectedSales) || 0;
          acc.units += Number(day.units) || 0;
          if ((Number(day.actualSales) || 0) > 0 && (Number(day.units) || 0) === 0)
            acc.daysWithMissingUnits += 1;
          if ((Number(day.units) || 0) > 0)
            acc.projectedUnits += Number(day.projectedUnits) || 0;
          acc.orders += Number(day.orders) || 0;
        return acc;
      },
      { sales: 0, projectedSales: 0, units: 0, projectedUnits: 0, orders: 0, daysWithMissingUnits: 0 },
    );
    const auditScores = records
      .filter((r) => r.store === key && r.section === "operacion")
      .map((r) => Number((JSON.parse(r.data) as OperationData).auditScore) || 0)
      .filter((score) => score > 0);
    const deliveryRows = records
      .filter((r) => r.store === key && r.section === "delivery" && isClosedWeekRecord(r))
      .map((r) => normalizeDelivery(JSON.parse(r.data) as DeliveryData))
      .filter(isClosedDeliveryWeek);
    const audit = auditScores.length
      ? auditScores.reduce((a, b) => a + b, 0) / auditScores.length
      : 0;
    return {
      key,
      ...totals,
      ticket: totals.orders ? totals.sales / totals.orders : 0,
      salesVariation: totals.projectedSales
        ? ((totals.sales - totals.projectedSales) / totals.projectedSales) * 100
        : 0,
      unitsVariation: totals.projectedUnits
        ? ((totals.units - totals.projectedUnits) / totals.projectedUnits) * 100
        : 0,
      audit,
      delivery: deliveryRows,
    };
  });
  const total = rows.reduce(
    (acc, row) => ({
      sales: acc.sales + row.sales,
      units: acc.units + row.units,
      orders: acc.orders + row.orders,
    }),
    { sales: 0, units: 0, orders: 0 },
  );
  const deliveryByStore = rows.map((row) => ({
    storeKey: row.key,
    apps: (["pedidosYa", "rappi", "mercadoPago"] as const).map((channelKey) => {
      const values = row.delivery.map((closedWeek) => closedWeek[channelKey]).filter(isLoadedChannel);
      const average = (field: "vendorLate" | "inaccuracy" | "bfr") =>
        values.length
          ? values.reduce((sum, item) => sum + (Number(item[field]) || 0), 0) / values.length
          : 0;
      return {
        channelKey,
        hasData: values.length > 0,
        vendorLate: average("vendorLate"),
        inaccuracy: average("inaccuracy"),
        claimAmount: values.reduce((sum, item) => sum + (Number(item.claimAmount) || 0), 0),
        bfr: average("bfr"),
      };
    }),
  }));
  const channelNames = {
    pedidosYa: "PedidosYa",
    rappi: "Rappi",
    mercadoPago: "Mercado Pago",
  };
  return (
    <>
      <section className="hero consolidated-hero">
        <div>
          <p className="eyebrow">CONSOLIDADO DEL MES</p>
          <h2>Las tres tiendas en un pantallazo</h2>
          <span>
            {new Date(`${month}-01T12:00:00`).toLocaleDateString("es-AR", {
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>
      </section>
      <section className="kpis">
        <Kpi
          l="Venta real total"
          v={money(total.sales)}
          s="VC + VL + Cañitas"
        />
        <Kpi l="Unidades" v={num(total.units)} s="Acumulado mensual" />
        <Kpi l="Comandas" v={num(total.orders)} s="Acumulado mensual" />
        <Kpi
          l="Ticket promedio"
          v={money(total.orders ? total.sales / total.orders : 0)}
          s="Consolidado"
        />
      </section>
      <section className="panel store-comparison">
        <Title
          over="DESEMPEÑO VS. PROYECCIÓN"
          title="Comparativo mensual por tienda"
        />
        <div className="comparison-grid">
          {rows.map((row) => (
            <article key={row.key}>
              <div className="comparison-title">
                <strong>{stores[row.key].name}</strong>
                <span>{money(row.sales)}</span>
              </div>
              <ComparisonLine
                label="Venta"
                value={row.salesVariation}
                detail={money(row.sales)}
              />
              <ComparisonLine
                label="Unidades"
                value={row.unitsVariation}
                detail={num(row.units)}
              />
              <div className="comparison-meta">
                <span>{num(row.orders)} comandas</span>
                <span>Ticket {money(row.ticket)}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="panel delivery-board">
        <Title
          over="KPIS DE APPS"
          title="Promedio mensual y reclamos acumulados por tienda"
        />
        {deliveryByStore.map((storeRow) => (
          <div className="store-app-block" key={storeRow.storeKey}>
            <h4>{stores[storeRow.storeKey].name}</h4>
            <div className="delivery-kpi-grid">
              {storeRow.apps.map((item) => (
                <ExternalKpiCard
                  key={item.channelKey}
                  name={channelNames[item.channelKey]}
                  vendorLate={item.vendorLate}
                  inaccuracy={item.inaccuracy}
                  claimAmount={item.claimAmount}
                  bfr={item.bfr}
                  hasData={item.hasData}
                />
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="panel delivery-board audit-consolidated">
        <Title over="AUDITORÍAS" title="Resultado mensual de las tres tiendas" />
        <div className="delivery-kpi-grid">
          {rows.map((row) => (
            <article key={row.key} className={row.audit ? (row.audit >= 85 ? "audit-ok" : "audit-bad") : "audit-empty"}>
              <strong>{stores[row.key].name}</strong>
              <b>{row.audit ? `${row.audit.toFixed(1)}%` : "Pendiente"}</b>
              <small>{row.audit ? (row.audit >= 85 ? "Aprobado" : "Desaprobado") : "Sin nota cargada"}</small>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function ComparisonLine({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  const state = value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
  return (
    <div className="comparison-line">
      <span>{label}</span>
      <strong className={state}>
        {value > 0 ? "+" : ""}
        {value.toFixed(1)}%
      </strong>
      <small>{detail}</small>
    </div>
  );
}

function ExternalKpiCard({
  name,
  vendorLate,
  inaccuracy,
  claimAmount,
  bfr,
  hasData,
}: {
  name: string;
  vendorLate: number;
  inaccuracy: number;
  claimAmount: number;
  bfr: number;
  hasData: boolean;
}) {
  return (
    <article>
      <strong>{name}</strong>
      <ExternalKpiRow
        label="Demoras / Vendor Late"
        value={vendorLate}
        ok={8}
        follow={12}
        hasData={hasData}
      />
      <ExternalKpiRow
        label="Reclamos / Inaccuracy"
        value={inaccuracy}
        ok={2}
        follow={3}
        hasData={hasData}
      />
      <div className="external-claim-amount">
        <span>Dinero devuelto por reclamos</span>
        <b>{money(claimAmount)}</b>
        <small>Acumulado del mes</small>
      </div>
      <ExternalKpiRow
        label="Cancelaciones / BFR"
        value={bfr}
        ok={1}
        follow={2}
        hasData={hasData}
      />
    </article>
  );
}

function RatingCard({ name, rating }: { name: string; rating: number }) {
  const filled = Math.round(Math.max(0, Math.min(5, rating)));
  const ratingLabel = rating > 0
    ? new Intl.NumberFormat("es-AR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2,
      }).format(rating)
    : "—";
  return (
    <article className="rating-card">
      <span>{name}</span>
      <strong>{ratingLabel}</strong>
      <div className="rating-stars" aria-label={rating > 0 ? `${ratingLabel} de 5 estrellas` : "Sin valoración"}>
        {Array.from({ length: 5 }, (_, index) => (
          <Star key={index} size={20} className={index < filled ? "filled" : ""} />
        ))}
      </div>
      <small>{rating > 0 ? "Promedio de semanas cerradas" : "Sin carga"}</small>
    </article>
  );
}

function AuditSummary({ audit }: { audit?: OperationData & { week: string } }) {
  const [findings, setFindings] = useState<string[]>(
    () => (audit?.auditFindings || []).filter(Boolean).slice(0, 5),
  );
  const [analyzing, setAnalyzing] = useState(false);
  useEffect(() => {
    const stored = (audit?.auditFindings || []).filter(Boolean).slice(0, 5);
    setFindings(stored);
    if ((!audit?.auditFilePath && !audit?.auditFileData) || stored.length > 0) return;
    let active = true;
    setAnalyzing(true);
    void (async () => {
      try {
        const sourceUrl = audit.auditFilePath
          ? await getPdfSignedUrl(audit.auditFilePath)
          : audit.auditFileData;
        if (!sourceUrl) return;
        const response = await fetch(sourceUrl);
        const blob = await response.blob();
        const items = await extractAuditInsights(
          new File([blob], audit.auditFileName || "auditoria.pdf", { type: "application/pdf" }),
        );
        if (active) setFindings(items);
      } catch {
        // Ignora errores de extraccion automatica en PDFs escaneados
      } finally {
        if (active) setAnalyzing(false);
      }
    })();
    return () => { active = false; };
  }, [audit?.auditFilePath, audit?.auditFileData, audit?.auditFileName]);

  if (!audit) return <div className="detail-empty">Todavía no hay una auditoría cargada en el mes.</div>;
  return (
    <>
      <div className="audit-summary-head">
        <div>
          <strong>{audit.auditFileName || "Auditoría cargada"}</strong>
          <span>Semana {audit.week}{audit.auditDate ? ` · ${displayDate(audit.auditDate)}` : ""}</span>
        </div>
        {(audit.auditFilePath || audit.auditFileData) && (
          <a
            href="#abrir-pdf"
            onClick={(e) => {
              e.preventDefault();
              void openPdfResource({
                path: audit.auditFilePath,
                dataUrl: audit.auditFileData,
                fileName: audit.auditFileName || "auditoria.pdf",
              });
            }}
          >
            Abrir PDF
          </a>
        )}
      </div>
      {findings.length > 0 ? (
        <div className="audit-insight-grid">
          {findings.map((finding, index) => (
            <article key={`${finding}-${index}`}><span>{index + 1}</span><p>{finding}</p></article>
          ))}
        </div>
      ) : (
        <p className="audit-analysis-pending">
          {analyzing ? "Analizando el PDF y preparando los hallazgos…" : "El PDF no contiene texto legible. Los hallazgos pueden completarse en Auditoría de tienda."}
        </p>
      )}
    </>
  );
}

function ExternalKpiRow({
  label,
  value,
  ok,
  follow,
  hasData,
}: {
  label: string;
  value: number;
  ok: number;
  follow: number;
  hasData: boolean;
}) {
  const status = externalKpiStatus(value, ok, follow, hasData);
  return (
    <div className={`external-kpi-row ${status.className}`}>
      <span>{label}</span>
      <b>{hasData ? `${value.toFixed(2)}%` : "—"}</b>
      <small>
        <i />
        {status.label} · objetivo ≤ {ok.toFixed(2)}%
      </small>
    </div>
  );
}

function Overview({
  totals,
  monthlyRecords,
  month,
  ticket,
  operation,
  week,
  onOpen,
}: {
  totals: any;
  monthlyRecords: SavedRecord[];
  month: string;
  ticket: number;
  costs: CostData;
  delivery: DeliveryData;
  operation: OperationData;
  week: string;
  onOpen: (s: Section) => void;
}) {
  const projectionRecord = monthlyRecords.find(
    (record) => record.section === "proyeccion",
  );
  const projectionHistory = cleanSyntheticUnitProjection(projectionRecord
    ? (JSON.parse(projectionRecord.data) as ProjectionDay[])
    : []);
  const cumulative = monthlySalesRows(monthlyRecords, month, projectionHistory)
    .reduce(
      (acc, day) => {
          acc.actualSales += Number(day.actualSales) || 0;
          if ((Number(day.actualSales) || 0) > 0)
            acc.projectedSales += Number(day.projectedSales) || 0;
          acc.units += Number(day.units) || 0;
          if ((Number(day.actualSales) || 0) > 0 && (Number(day.units) || 0) === 0)
            acc.daysWithMissingUnits += 1;
          if ((Number(day.units) || 0) > 0)
            acc.projectedUnits += Number(day.projectedUnits) || 0;
          acc.orders += Number(day.orders) || 0;
          if ((Number(day.orders) || 0) > 0)
            acc.projectedOrders += Number(day.projectedOrders) || 0;
        return acc;
      },
      {
        actualSales: 0,
        projectedSales: 0,
        units: 0,
        projectedUnits: 0,
        orders: 0,
        projectedOrders: 0,
        daysWithMissingUnits: 0,
      },
    );
  const cumulativeTicket = cumulative.orders
    ? cumulative.actualSales / cumulative.orders
    : 0;
  const monthlyDelivery = monthlyRecords
    .filter((record) => record.section === "delivery" && isClosedWeekRecord(record))
    .map((record) => normalizeDelivery(JSON.parse(record.data) as DeliveryData))
    .filter(isClosedDeliveryWeek);
  const monthlyAudits = monthlyRecords
    .filter((record) => record.section === "operacion")
    .map((record) => ({ week: record.week, ...(JSON.parse(record.data) as OperationData) }))
    .filter((audit) => Number(audit.auditScore) > 0 || Boolean(audit.auditFileData) || Boolean(audit.auditDate))
    .sort((a, b) => Number(a.week) - Number(b.week));
  const latestAudit = [...monthlyAudits].reverse().find((audit) => audit.auditFilePath || audit.auditFileData || audit.auditDate) || monthlyAudits.at(-1);
  const scoredAudits = monthlyAudits.filter((audit) => Number(audit.auditScore) > 0);
  const monthlyAuditAverage = scoredAudits.length
    ? scoredAudits.reduce((sum, audit) => sum + Number(audit.auditScore), 0) / scoredAudits.length
    : 0;
  const ratingAverage = (values: number[]) => {
    const valid = values.filter((value) => value > 0 && value <= 5);
    return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
  };
  const googleRatings = monthlyRecords
    .filter((record) => record.section === "cliente" && isClosedWeekRecord(record))
    .map((record) => Number((JSON.parse(record.data) as ClientData).googleRating) || 0);
  const monthlyRatings = [
    ["PedidoYa", ratingAverage(monthlyDelivery.map((item) => Number(item.pedidosYa.rating) || 0))],
    ["Rappi", ratingAverage(monthlyDelivery.map((item) => Number(item.rappi.rating) || 0))],
    ["Mercado Pago", ratingAverage(monthlyDelivery.map((item) => Number(item.mercadoPago.rating) || 0))],
    ["Te Pido", ratingAverage(monthlyDelivery.map((item) => Number(item.tePido.rating) || 0))],
    ["Google Maps", ratingAverage(googleRatings)],
  ] as [string, number][];
  const appKpis = (["pedidosYa", "rappi", "mercadoPago"] as const).map(
    (key) => {
      const values = monthlyDelivery.map((week) => week[key]).filter(isLoadedChannel);
      const average = (field: "vendorLate" | "inaccuracy" | "bfr") =>
        values.length
          ? values.reduce(
              (sum, value) => sum + (Number(value[field]) || 0),
              0,
            ) / values.length
          : 0;
      return {
        key,
        hasData: values.length > 0,
        vendorLate: average("vendorLate"),
        inaccuracy: average("inaccuracy"),
        claimAmount: values.reduce((sum, value) => sum + (Number(value.claimAmount) || 0), 0),
        bfr: average("bfr"),
      };
    },
  );
  const projectedSales = Number(cumulative.projectedSales) || 0;
  const projectedUnits = Number(cumulative.projectedUnits) || 0;
  const insights = [
    cumulative.daysWithMissingUnits > 0
      ? `Hay ${cumulative.daysWithMissingUnits} días con venta cargada pero unidades en cero. El acumulado de unidades está incompleto.`
      : "Las unidades están cargadas en todos los días que tienen venta real.",
    projectedSales
      ? `La venta acumulada está ${cumulative.actualSales >= projectedSales ? "por encima" : "por debajo"} de la proyección en ${Math.abs(((cumulative.actualSales - projectedSales) / projectedSales) * 100).toFixed(1)}%.`
      : "Falta cargar la proyección de venta para medir el desempeño mensual.",
    projectedUnits
      ? `Las unidades acumuladas están ${cumulative.units >= projectedUnits ? "por encima" : "por debajo"} de la proyección en ${Math.abs(((cumulative.units - projectedUnits) / projectedUnits) * 100).toFixed(1)}%.`
      : "Falta cargar la proyección de unidades para detectar desvíos.",
    ticket > 0
      ? `El ticket promedio acumulado es ${money(cumulativeTicket)}.`
      : "Todavía no hay comandas suficientes para calcular el ticket promedio.",
    latestAudit
      ? `La última auditoría está en ${latestAudit.auditScore.toFixed(1)}% y figura como ${latestAudit.auditScore >= 85 ? "aprobada" : "desaprobada"}.`
      : "Todavía no hay una nota de auditoría cargada en el mes.",
  ];
  const names = {
    pedidosYa: "PedidosYa",
    rappi: "Rappi",
    mercadoPago: "Mercado Pago",
  };
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">CONSOLIDADO DEL MES</p>
          <h2>Desempeño de la tienda</h2>
          <span>Todas las semanas y todos los días cargados del mes.</span>
        </div>
      </section>
      <section className="kpis">
        <Kpi
          l="Venta real"
          v={money(cumulative.actualSales)}
          s="Acumulado del mes"
        />
        <Kpi l="Unidades" v={num(cumulative.units)} s="Acumulado del mes" />
        <Kpi l="Comandas" v={num(cumulative.orders)} s="Acumulado del mes" />
        <Kpi l="Ticket promedio" v={money(cumulativeTicket)} s="Acumulado" />
      </section>
      <section className="panel store-comparison">
        <Title over="DESEMPEÑO ACUMULADO" title="Variación versus proyección" />
        <div className="comparison-grid">
          <article>
            <ComparisonLine
              label="Venta"
              value={projectedSales ? ((cumulative.actualSales - projectedSales) / projectedSales) * 100 : 0}
              detail={`${money(cumulative.actualSales)} vs. ${money(projectedSales)}`}
            />
            <ComparisonLine
              label="Unidades"
              value={projectedUnits ? ((cumulative.units - projectedUnits) / projectedUnits) * 100 : 0}
              detail={`${num(cumulative.units)} vs. ${num(projectedUnits)}`}
            />
            <ComparisonLine
              label="Comandas"
              value={cumulative.projectedOrders ? ((cumulative.orders - cumulative.projectedOrders) / cumulative.projectedOrders) * 100 : 0}
              detail={`${num(cumulative.orders)} vs. ${num(cumulative.projectedOrders)}`}
            />
          </article>
        </div>
      </section>
      <section className="kpis operational-kpis">
        <Kpi
          l="Última nota de auditoría"
          v={
            latestAudit && Number(latestAudit.auditScore) > 0
              ? `${latestAudit.auditScore.toFixed(1)}%`
              : "Pendiente"
          }
          s={
            latestAudit && Number(latestAudit.auditScore) > 0
              ? `${latestAudit.auditScore >= 85 ? "Aprobado" : "Desaprobado"} · Semana ${latestAudit.week}`
              : latestAudit ? `PDF cargado · Semana ${latestAudit.week}` : "Sin auditoría cargada"
          }
        />
        <Kpi
          l="Promedio mensual de auditoría"
          v={monthlyAuditAverage ? `${monthlyAuditAverage.toFixed(1)}%` : "Pendiente"}
          s={monthlyAuditAverage ? (monthlyAuditAverage >= 85 ? "Aprobado" : "Desaprobado") : "Sin auditorías"}
        />
      </section>
      <section className="panel ratings-panel">
        <Title over="VALORACIÓN DE NUESTROS CLIENTES" title="Promedio mensual por canal" />
        <div className="ratings-grid">
          {monthlyRatings.map(([name, rating]) => (
            <RatingCard key={name} name={name} rating={rating} />
          ))}
        </div>
      </section>
      <section className="panel audit-summary-panel">
        <Title over="AUDITORÍA DE TIENDA" title="Último resultado y hallazgos prioritarios" />
        <AuditSummary audit={latestAudit} />
      </section>
      <section className="panel insight-panel">
        <Title
          over="HALLAZGOS PARA LA TOMA DE DECISIONES"
          title="Qué mirar en el mes"
        />
        <div className="insight-grid">
          {insights.map((insight, index) => (
            <article key={insight}>
              <span>{index + 1}</span>
              <p>{insight}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="panel delivery-board">
        <Title
          over="CONSOLIDADO MENSUAL"
          title="KPIs de aplicaciones externas"
        />
        <div className="delivery-kpi-grid">
          {appKpis.map((item) => (
            <ExternalKpiCard
              key={item.key}
              name={names[item.key]}
              vendorLate={item.vendorLate}
              inaccuracy={item.inaccuracy}
              claimAmount={item.claimAmount}
              bfr={item.bfr}
              hasData={item.hasData}
            />
          ))}
        </div>
      </section>
      <section className="panel quick-panel">
        <Title over="ACCESOS RÁPIDOS" title="Carga de información" />
        <div className="quick quick-inline">
          <button onClick={() => onOpen("ventas")}>Ventas diarias</button>
          <button onClick={() => onOpen("rentabilidad")}>
            Costos semanales
          </button>
          <button onClick={() => onOpen("delivery")}>Delivery semanal</button>
          <button onClick={() => onOpen("operacion")}>
            Auditoría de estándares
          </button>
        </div>
      </section>
    </>
  );
}

function SalesSection({
  rows,
  setRows,
  totals,
  ticket,
  onSave,
  onProjectionImport,
  saving,
}: {
  rows: DailyRow[];
  setRows: (v: DailyRow[]) => void;
  totals: any;
  ticket: number;
  onSave: () => void;
  onProjectionImport: (history: ProjectionDay[]) => Promise<void>;
  saving: boolean;
}) {
  const [fileName, setFileName] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [projectionMessage, setProjectionMessage] = useState("");
  const [unitsMessage, setUnitsMessage] = useState("");
  const edit = (i: number, k: keyof DailyRow, v: string) =>
    setRows(
      rows.map((r, n) => {
        if (n !== i) return r;
        if (k === "date") {
          const parsed = new Date(`${v}T00:00:00Z`);
          return {
            ...r,
            date: v,
            day: Number.isNaN(parsed.getTime())
              ? r.day
              : dayNames[parsed.getUTCDay()],
          };
        }
        return { ...r, [k]: Number(v) };
      }),
    );
  const header = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ");
  const find = (record: Record<string, unknown>, names: string[]) => {
    const entry = Object.entries(record).find(([key]) =>
      names.includes(header(key)),
    );
    return entry?.[1];
  };
  const excelDate = (value: unknown, XLSX: any) => {
    if (typeof value === "number") {
      const d = XLSX.SSF.parse_date_code(value);
      return d
        ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`
        : "";
    }
    if (typeof value !== "string") return "";
    const raw = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const match = raw.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    return match
      ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`
      : "";
  };
  const importExcel = async (file: File) => {
    setImportMessage("Procesando el reporte…");
    try {
      const { XLSX, records } = await readReport(file);
      if (!records.length) throw new Error("El archivo no contiene filas legibles.");
      const datedRecords = records.map((record) => ({
        record,
        date: excelDate(find(record, ["fecha", "dia", "fecha venta"]), XLSX),
      }));
      const hasDates = datedRecords.some((item) => item.date);
      const supported = records.some((record) =>
        [
          "venta proyectada", "proyeccion de venta", "venta real", "venta",
          "importe", "total venta", "total vtas", "unidades proyectadas", "unidades vendidas",
          "unidades", "comandas proyectadas", "comandas reales", "comandas", "tot. comandas", "pedidos",
        ].some((name) => find(record, [name]) !== undefined),
      );
      if (!supported || (!hasDates && records.length > rows.length)) {
        throw new Error(
          "Este archivo es un reporte de volumen por producto y no trae el detalle diario de venta y comandas. Descargá de Data Live el reporte diario de ventas/comandas, o usá este archivo en Consumo interno.",
        );
      }
      const byDate = new Map(
        datedRecords.filter((item) => item.date).map((item) => [item.date, item.record]),
      );
      let changed = 0;
      const next = rows.map((current, i) => {
        const record = hasDates ? byDate.get(current.date) : records[i];
        if (!record) return current;
        const date = excelDate(find(record, ["fecha"]), XLSX) || current.date;
        const parsed = new Date(`${date}T00:00:00Z`);
        const projectedSales = reportNumber(find(record, ["venta proyectada", "proyeccion de venta"]));
        const actualSales = reportNumber(find(record, ["venta real", "venta", "importe", "total venta", "total vtas"]));
        const projectedUnits = reportNumber(find(record, ["unidades proyectadas", "proyeccion de unidades"]));
        const units = reportNumber(find(record, ["unidades vendidas", "unidades", "volumen"]));
        const projectedOrders = reportNumber(find(record, ["comandas proyectadas", "proyeccion de comandas"]));
        const orders = reportNumber(find(record, ["comandas reales", "comandas", "tot. comandas", "pedidos", "cantidad de comandas"]));
        if (projectedSales || actualSales || projectedUnits || units || projectedOrders || orders) changed += 1;
        return {
          ...current,
          date,
          day: Number.isNaN(parsed.getTime())
            ? current.day
            : dayNames[parsed.getUTCDay()],
          projectedSales: projectedSales || current.projectedSales,
          actualSales: actualSales || current.actualSales,
          projectedUnits: projectedUnits || current.projectedUnits,
          units: units || current.units,
          projectedOrders: projectedOrders || current.projectedOrders,
          orders: orders || current.orders,
        };
      });
      if (!changed) throw new Error("No encontré importes, unidades ni comandas para cargar.");
      setRows(next);
      setFileName(file.name);
      setImportMessage(`${changed} días cargados. Revisalos y tocá Guardar semana.`);
    } catch (error) {
      setFileName("");
      setImportMessage(error instanceof Error ? error.message : "No pude leer el archivo.");
    }
  };
  const importProjection = async (file: File) => {
    setProjectionMessage("Calculando la proyección…");
    try {
      const { XLSX, records } = await readReport(file);
      const history = records
        .map((record) => ({
          date: excelDate(find(record, ["fecha", "dia", "fecha venta"]), XLSX),
          sales: reportNumber(
            find(record, ["venta real", "venta", "importe", "total venta", "total vtas"]),
          ),
          orders: reportNumber(
            find(record, ["comandas reales", "comandas", "tot. comandas", "pedidos"]),
          ),
        }))
        .filter((item) => item.date && (item.sales > 0 || item.orders > 0));
      if (!history.length) {
        throw new Error("No encontré fechas, ventas ni comandas en el archivo.");
      }
      await onProjectionImport(history);
      setProjectionMessage(
        `${history.length} días del mes anterior guardados. La proyección se calculó por el mismo día de semana.`,
      );
    } catch (error) {
      setProjectionMessage(
        error instanceof Error ? error.message : "No pude calcular la proyección.",
      );
    }
  };
  const importUnits = async (file: File) => {
    setUnitsMessage("Procesando las unidades…");
    try {
      const bytes = await file.arrayBuffer();
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(bytes, {
        type: "array",
        cellDates: false,
      });
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(
        workbook.Sheets[workbook.SheetNames[0]],
        { header: 1, defval: "" },
      );
      const { values } = dailyUnitsFromMatrix(matrix);
      if (values.length < 7 || values.every((value) => value === 0)) {
        throw new Error(
          "El reporte no contiene siete días con unidades. Descargalo para una sola semana, con las siete fechas visibles.",
        );
      }
      setRows(rows.map((row, index) => ({ ...row, units: values[index] ?? 0 })));
      setUnitsMessage(
        `7 días cargados · ${num(values.slice(0, 7).reduce((sum, value) => sum + value, 0))} unidades. Revisalos y guardá la semana.`,
      );
    } catch (error) {
      setUnitsMessage(error instanceof Error ? error.message : "No pude leer las unidades.");
    }
  };
  const importUnitsProjection = async (file: File) => {
    setUnitsMessage("Guardando la proyección de unidades…");
    try {
      const { XLSX, matrix, records } = await readReport(file);
      let history = records
        .map((record) => ({
          date: excelDate(find(record, ["fecha", "dia"]), XLSX),
          units: reportNumber(
            find(record, ["unidades proyectadas", "unidades", "total unidades"]),
          ),
        }))
        .filter((item) => item.date && item.units > 0);

      // Data Live exports "Ventas volumen" horizontally: each dated column is
      // one day and the TOTAL row contains the projected units for that day.
      if (!history.length) {
        const { header: reportHeader, values } = dailyUnitsFromMatrix(matrix);
        const productColumn = reportHeader.findIndex(
          (cell) => normalizeText(String(cell)) === "producto",
        );
        const totalColumn = reportHeader.findIndex(
          (cell, index) => index > productColumn && normalizeText(String(cell)) === "total",
        );
        const currentDate = rows.find((row) => row.date)?.date;
        if (reportHeader.length && values.length && totalColumn > productColumn + 1 && currentDate) {
          const current = new Date(`${currentDate}T00:00:00Z`);
          const headings = reportHeader.slice(productColumn + 1, totalColumn);
          const parsedDates = headings.map((heading) => {
            const match = String(heading).match(/(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?/);
            if (!match) return "";
            const monthNumber = Number(match[2]);
            let year = match[3]
              ? Number(match[3].length === 2 ? `20${match[3]}` : match[3])
              : current.getUTCFullYear();
            if (!match[3] && monthNumber > current.getUTCMonth() + 1) year -= 1;
            return `${year}-${String(monthNumber).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
          });
          const anchorIndex = parsedDates.findIndex(Boolean);
          history = headings.map((_, index) => {
            let date = parsedDates[index];
            if (!date && anchorIndex >= 0) {
              const inferred = new Date(`${parsedDates[anchorIndex]}T00:00:00Z`);
              inferred.setUTCDate(inferred.getUTCDate() + index - anchorIndex);
              date = inferred.toISOString().slice(0, 10);
            }
            return { date, units: values[index] || 0 };
          }).filter((item) => item.date && item.units > 0);
        }
      }
      if (!history.length) {
        throw new Error("Este reporte no trae el detalle diario. Descargalo con las siete columnas de fechas visibles.");
      }
      await onProjectionImport(history);
      setUnitsMessage(
        `${history.length} días de referencia guardados · ${num(history.reduce((sum, day) => sum + (day.units || 0), 0))} unidades proyectadas.`,
      );
    } catch (error) {
      setUnitsMessage(error instanceof Error ? error.message : "No pude guardar la proyección.");
    }
  };
  const downloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const data = rows.map((r) => ({
      Fecha: r.date,
      "Venta proyectada": r.projectedSales || "",
      "Unidades proyectadas": r.projectedUnits || "",
      "Comandas proyectadas": r.projectedOrders || "",
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(data),
      "Proyección",
    );
    XLSX.writeFile(workbook, "Modelo_proyeccion_ventas.xlsx");
  };
  return (
    <section className="panel full">
      <Title over="CARGA DIARIA" title="Ventas" />
      <div className="projection-box">
        <div>
          <FileSpreadsheet size={24} />
          <div>
            <strong>Carga automática desde Data Live</strong>
            <p>
              Subí el archivo Reporte_ventas descargado de Data Live. El tablero
              completará la venta real y las comandas reales de cada fecha.
            </p>
            {fileName && <small>Archivo cargado: {fileName}</small>}
            {importMessage && <small>{importMessage}</small>}
          </div>
        </div>
        <div className="projection-actions">
          <button onClick={downloadTemplate}>
            <Download size={16} />
            Descargar modelo
          </button>
          <label>
            <Upload size={16} />
            Subir venta real
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const input = e.currentTarget;
                if (file) void importExcel(file).finally(() => { input.value = ""; });
              }}
            />
          </label>
          <label>
            <Upload size={16} />
            Subir Excel de proyección
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const input = e.currentTarget;
                if (file) void importProjection(file).finally(() => { input.value = ""; });
              }}
            />
          </label>
        </div>
      </div>
      {projectionMessage && <p className="help">{projectionMessage}</p>}
      <div className="projection-box instructions-box">
        <div>
          <FileSpreadsheet size={24} />
          <div>
            <strong>Unidades desde Data Live</strong>
            <p>
              Para las unidades reales, subí el reporte Ventas volumen de la
              semana. Para proyectarlas, subí el mismo reporte de Data Live de
              los primeros siete días del mes anterior.
            </p>
            {unitsMessage && <small>{unitsMessage}</small>}
          </div>
        </div>
        <div className="projection-actions">
          <label>
            <Upload size={16} />
            Subir reporte de unidades
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const input = e.currentTarget;
                if (file) void importUnits(file).finally(() => { input.value = ""; });
              }}
            />
          </label>
          <label>
            <Upload size={16} />
            Subir proyección de unidades
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const input = e.currentTarget;
                if (file) void importUnitsProjection(file).finally(() => { input.value = ""; });
              }}
            />
          </label>
        </div>
      </div>
      <p className="help">
        Completá diariamente la venta real, las unidades vendidas y las comandas
        reales. La variación y el ticket se calculan automáticamente.
      </p>
      <div className="table">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Día</th>
              <th>Venta proyectada</th>
              <th>Venta real</th>
              <th>Variación</th>
              <th>Unid. proyectadas</th>
              <th>Unid. vendidas</th>
              <th>Comandas proyectadas</th>
              <th>Comandas reales</th>
              <th>Ticket promedio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d, i) => {
              const variation = d.projectedSales
                ? ((d.actualSales - d.projectedSales) / d.projectedSales) * 100
                : 0;
              return (
                <tr key={`${d.date}-${i}`}>
                  <td className="date-input">
                    <input
                      type="date"
                      value={d.date}
                      onChange={(e) => edit(i, "date", e.target.value)}
                    />
                  </td>
                  <td>{d.day}</td>
                  <Input
                    v={d.projectedSales}
                    set={(v) => edit(i, "projectedSales", v)}
                    money
                  />
                  <Input
                    v={d.actualSales}
                    set={(v) => edit(i, "actualSales", v)}
                    money
                  />
                  <td>
                    <span
                      className={`variation ${variation > 0 ? "positive" : variation < 0 ? "negative" : ""}`}
                    >
                      {d.projectedSales
                        ? `${variation > 0 ? "+" : ""}${variation.toFixed(1)}%`
                        : "—"}
                    </span>
                  </td>
                  <Input
                    v={d.projectedUnits}
                    set={(v) => edit(i, "projectedUnits", v)}
                  />
                  <Input v={d.units} set={(v) => edit(i, "units", v)} />
                  <Input
                    v={d.projectedOrders}
                    set={(v) => edit(i, "projectedOrders", v)}
                  />
                  <Input v={d.orders} set={(v) => edit(i, "orders", v)} />
                  <td>{d.orders ? money(d.actualSales / d.orders) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>CIERRE SEMANAL</td>
              <td>{money(totals.projectedSales)}</td>
              <td>{money(totals.actualSales)}</td>
              <td>
                {totals.projectedSales
                  ? `${(((totals.actualSales - totals.projectedSales) / totals.projectedSales) * 100).toFixed(1)}%`
                  : "—"}
              </td>
              <td>{num(totals.projectedUnits)}</td>
              <td>{num(totals.units)}</td>
              <td>{num(totals.projectedOrders)}</td>
              <td>{num(totals.orders)}</td>
              <td>{money(ticket)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SaveButton onClick={onSave} saving={saving} />
    </section>
  );
}

function CostsSection({
  data,
  setData,
  delivery,
  setDelivery,
  sales,
  salesRows,
  onSave,
  saving,
}: {
  data: CostData;
  setData: (d: CostData) => void;
  delivery: DeliveryData;
  setDelivery: (d: DeliveryData) => void;
  sales: number;
  salesRows: DailyRow[];
  onSave: () => void;
  saving: boolean;
}) {
  const [view, setView] = useState<"weekly" | "prices">("weekly");
  const [detail, setDetail] = useState<CostDetailKey | null>(null);
  const expenseBars = groupBars(
    data.expenseEntries.map((r) => [r.category || "Sin categoría", r.amount]),
  );
  const seizureBars = groupBars(
    data.seizureEntries.map((r) => [r.channel || "Otros", r.amount]),
  );
  return (
    <>
      <section className="section-head cost-head">
        <div>
          <p className="eyebrow">GESTIÓN ECONÓMICA</p>
          <h2>Rentabilidad y costos</h2>
        </div>
        <div className="cost-tabs">
          <button
            className={view === "weekly" ? "active" : ""}
            onClick={() => setView("weekly")}
          >
            Carga semanal
          </button>
          <button
            className={view === "prices" ? "active" : ""}
            onClick={() => {
              setView("prices");
              setDetail(null);
            }}
          >
            Precios de productos
          </button>
        </div>
      </section>
      {view === "prices" ? (
        <PriceManager />
      ) : detail ? (
        <div className="cost-detail-view">
          <button className="back-to-summary" onClick={() => setDetail(null)}>
            ← Volver al resumen
          </button>
          {detail === "consumption" && (
            <ConsumptionDetail
              data={data}
              setData={setData}
              salesRows={salesRows}
            />
          )}{" "}
          {detail === "waste" && <WasteDetail data={data} setData={setData} />}{" "}
          {detail === "expenses" && (
            <ExpenseDetail data={data} setData={setData} delivery={delivery} setDelivery={setDelivery} salesRows={salesRows} />
          )}{" "}
          {detail === "returns" && (
            <ReturnsDetail data={data} setData={setData} />
          )}{" "}
          {detail === "seizures" && (
            <SeizureDetail data={data} setData={setData} />
          )}
          <SaveButton onClick={onSave} saving={saving} />
        </div>
      ) : (
        <>
          <div className="form-grid">
            <SummaryCostCard
              title="Consumo interno"
              metrics={[
                ["Unidades totales", num(data.internalUnits)],
                ["Unidades / empanadas", num((data.internalEntries || []).filter((r) => consumptionGroup(r.product) === "empanadas").reduce((sum, r) => sum + r.units, 0))],
                ["Pizzas", num((data.internalEntries || []).filter((r) => consumptionGroup(r.product) === "pizzas").reduce((sum, r) => sum + r.units, 0))],
                ["Bebidas", num((data.internalEntries || []).filter((r) => consumptionGroup(r.product) === "bebidas").reduce((sum, r) => sum + r.units, 0))],
                ["Importe total", money(data.internalAmount)],
                ["Sobre la venta", pct(data.internalAmount, sales)],
              ]}
              onDetail={() => setDetail("consumption")}
            />
            <SummaryCostCard
              title="Desperdicio"
              metrics={[
                ["Ítems cargados", num(data.wasteEntries.length)],
                ["Importe total", money(data.wasteAmount)],
                ["Sobre la venta", pct(data.wasteAmount, sales)],
              ]}
              onDetail={() => setDetail("waste")}
            />
            <SummaryCostCard
              title="Gastos del local"
              metrics={[
                ["Gastos totales", money(data.expenses)],
                ["Sobre la venta", pct(data.expenses, sales)],
              ]}
              bars={expenseBars}
              onDetail={() => setDetail("expenses")}
            />
            <SummaryCostCard
              title="Devoluciones"
              metrics={[
                ["Ítems totales", num(data.returnsCount)],
                ["Importe total", money(data.returnsAmount)],
                ["Sobre la venta", pct(data.returnsAmount, sales)],
                ...(data.returnsConfirmedEmpty ? [["Estado", "El local no tuvo devoluciones en este período"] as [string, string]] : []),
              ]}
              onDetail={() => setDetail("returns")}
            />
            <SummaryCostCard
              title="Decomisos"
              metrics={[
                ["Ítems totales", num(data.seizuresUnits)],
                ["Valor económico", money(data.seizuresAmount)],
                ["Sobre la venta", pct(data.seizuresAmount, sales)],
              ]}
              bars={seizureBars}
              onDetail={() => setDetail("seizures")}
            />
          </div>
          <SaveButton onClick={onSave} saving={saving} />
        </>
      )}
    </>
  );
}

const pct = (amount: number, sales: number) =>
  `${sales ? ((amount / sales) * 100).toFixed(2) : "0.00"}%`;
const groupBars = (rows: [string, number][]) =>
  Object.entries(
    rows.reduce(
      (a, [k, v]) => {
        const key = k || "Sin categoría";
        a[key] = (a[key] || 0) + v;
        return a;
      },
      {} as Record<string, number>,
    ),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
function SummaryCostCard({
  title,
  metrics,
  bars = [],
  onDetail,
}: {
  title: string;
  metrics: [string, string][];
  bars?: [string, number][];
  onDetail: () => void;
}) {
  const max = Math.max(...bars.map((x) => x[1]), 1);
  return (
    <article className="panel cost-card summary-cost">
      <Title over="INDICADOR" title={title} />
      <div className="summary-metrics">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {bars.length > 0 && (
        <div className="mini-bars">
          {bars.map(([label, value]) => (
            <div key={label}>
              <span title={label}>{label}</span>
              <i>
                <b style={{ width: `${(value / max) * 100}%` }} />
              </i>
              <strong>{money(value)}</strong>
            </div>
          ))}
        </div>
      )}
      <button className="detail-button" onClick={onDetail}>
        Ver detalle <span>→</span>
      </button>
    </article>
  );
}

const recordValue = (record: Record<string, unknown>, names: string[]) => {
  const entries = Object.entries(record);
  for (const name of names) {
    const normalizedName = normalizeText(name);
    const match = entries.find(([key]) => normalizeText(key) === normalizedName);
    if (match) return match[1];
  }
  return undefined;
};

const dailyUnitsFromMatrix = (matrix: unknown[][]) => {
  const reportHeader = matrix.find((line) =>
    line.some((cell) => normalizeText(String(cell)) === "producto") &&
    line.some((cell) => normalizeText(String(cell)) === "total"),
  );
  if (!reportHeader) return { header: [] as unknown[], values: [] as number[] };

  const productColumn = reportHeader.findIndex(
    (cell) => normalizeText(String(cell)) === "producto",
  );
  const totalColumn = reportHeader.findIndex(
    (cell, index) =>
      index > productColumn && normalizeText(String(cell)) === "total",
  );
  if (productColumn < 0 || totalColumn <= productColumn + 1) {
    return { header: reportHeader, values: [] as number[] };
  }

  const dayColumns = Array.from(
    { length: totalColumn - productColumn - 1 },
    (_, index) => productColumn + 1 + index,
  );
  const totalRows = matrix.filter((line) =>
    normalizeText(String(line[0] || "")).startsWith("total"),
  );
  const scored = totalRows.map((line, index) => ({
    line,
    index,
    sum: dayColumns.reduce(
      (total, column) => total + Math.max(0, reportNumber(line[column])),
      0,
    ),
  }));
  const grandTotal = scored.sort(
    (a, b) => b.sum - a.sum || b.index - a.index,
  )[0]?.line;

  return {
    header: reportHeader,
    values: grandTotal
      ? dayColumns.map((column) => reportNumber(grandTotal[column]))
      : [],
  };
};
const reportDateValue = (value: unknown, XLSX: any) => {
  if (typeof value === "number") {
    const d = XLSX.SSF.parse_date_code(value);
    return d
      ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`
      : "";
  }
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};
async function readReport(file: File) {
  // Copy the bytes immediately. Some browsers revoke the temporary file handle
  // while the spreadsheet library is loading asynchronously.
  const bytes = await file.arrayBuffer();
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(bytes, {
    type: "array",
    cellDates: false,
  });
  const known = [
    "fecha", "dia", "producto", "denominacion", "total", "cantidad",
    "venta", "venta real", "venta proyectada", "importe", "total vtas", "unidades",
    "unidades vendidas", "comandas", "comandas reales", "tot. comandas", "pedidos",
    "gasto", "concepto", "detalle", "descripcion", "monto", "valor",
    "tipo gasto", "grupo de gasto", "categoria",
    "nombre", "nombre y apellido", "apellido y nombre", "apellido", "nombre completo",
    "empleado", "colaborador", "personal", "staff", "puesto", "cargo", "rol",
    "posicion", "funcion", "estado", "situacion", "condicion", "legajo", "dni",
    "cuil", "sector", "area",
  ];
  const scoreSheetMatrix = (rows: unknown[][]) => {
    let bestRow = 0;
    let bestKnown = -1;
    let bestFilled = -1;
    rows.slice(0, 30).forEach((row, index) => {
      const knownScore = row.filter((cell) =>
        known.includes(normalizeText(String(cell))),
      ).length;
      const filledScore = row.filter((cell) => String(cell).trim()).length;
      if (
        knownScore > bestKnown ||
        (knownScore === bestKnown && filledScore > bestFilled)
      ) {
        bestKnown = knownScore;
        bestFilled = filledScore;
        bestRow = index;
      }
    });
    return { headerRow: bestRow, bestKnown, bestFilled };
  };

  let sheet = workbook.Sheets[workbook.SheetNames[0]];
  const sourceText = new TextDecoder("utf-8").decode(bytes);
  const isHtmlReport = /<table[\s>]/i.test(sourceText);
  const htmlMatrix = isHtmlReport
    ? Array.from(new DOMParser().parseFromString(sourceText, "text/html").querySelectorAll("tr"))
        .map((row) => Array.from(row.querySelectorAll("th,td")).map((cell) => cell.textContent?.trim() || ""))
        .filter((row) => row.some((cell) => cell))
    : [];
  let matrix: unknown[][] = isHtmlReport
    ? htmlMatrix
    : XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  if (!isHtmlReport && workbook.SheetNames.length > 1) {
    let bestSheetScore = scoreSheetMatrix(matrix);
    for (const sheetName of workbook.SheetNames.slice(1)) {
      const candidateSheet = workbook.Sheets[sheetName];
      const candidateMatrix = XLSX.utils.sheet_to_json<unknown[]>(candidateSheet, { header: 1, defval: "" });
      const candidateScore = scoreSheetMatrix(candidateMatrix);
      if (
        candidateScore.bestKnown > bestSheetScore.bestKnown ||
        (candidateScore.bestKnown === bestSheetScore.bestKnown &&
          candidateScore.bestFilled > bestSheetScore.bestFilled &&
          matrix.length <= 1)
      ) {
        sheet = candidateSheet;
        matrix = candidateMatrix;
        bestSheetScore = candidateScore;
      }
    }
  }
  const { headerRow } = scoreSheetMatrix(matrix);
  const records = isHtmlReport
    ? matrix.slice(headerRow + 1).map((row) =>
        Object.fromEntries((matrix[headerRow] || []).map((key, index) => [String(key), row[index] ?? ""])),
      )
    : XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", range: headerRow });
  return {
    XLSX,
    matrix,
    records,
  };
}
async function loadPrices() {
  try {
    const json = await fetchProductPrices();
    return (json.prices || []) as ProductPrice[];
  } catch {
    return [];
  }
}
function calculateCost(
  product: string,
  quantity: number,
  measure: Measure,
  prices: ProductPrice[],
) {
  const p = prices.find(
    (x) =>
      x.priceType === "cost" &&
      normalizeText(x.productName) === normalizeText(product),
  );
  if (!p || p.basePrice <= 0 || p.presentationQuantity <= 0)
    return { unitCost: 0, amount: 0, pending: true };
  const unit = p.basePrice / p.presentationQuantity;
  if (
    (p.calculationType === "unit" && measure !== "unidades") ||
    (p.calculationType === "yield" && measure === "unidades")
  )
    return { unitCost: unit, amount: 0, pending: true };
  const factor = measure === "kilos" ? 1000 : quantity;
  return {
    unitCost: unit,
    amount: unit * (measure === "kilos" ? quantity * 1000 : quantity),
    pending: false,
  };
}
function RangeFields({
  from,
  to,
  setFrom,
  setTo,
}: {
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
}) {
  const changeFrom = (value: string) => {
    setFrom(value);
    if (to && value > to) setTo(value);
  };
  return (
    <div className="range-fields">
      <label>
        <span>Desde</span>
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => changeFrom(e.target.value)}
        />
      </label>
      <label>
        <span>Hasta</span>
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
        />
      </label>
    </div>
  );
}

function WasteDetail({
  data,
  setData,
}: {
  data: CostData;
  setData: (d: CostData) => void;
}) {
  const [draft, setDraft] = useState({
    date: "",
    product: "",
    quantity: 0,
    measure: "unidades" as Measure,
  });
  const [saving, setSaving] = useState(false);
  const entries = data.wasteEntries || [];
  const apply = (next: WasteEntry[]) =>
    setData({
      ...data,
      wasteEntries: next,
      wasteUnits: Math.max(
        0,
        next.reduce((a, r) => a + r.quantity, 0),
      ),
      wasteAmount: Math.max(
        0,
        next.reduce((a, r) => a + r.amount, 0),
      ),
    });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const prices = await loadPrices();
      if (cancelled || !prices.length || !entries.length) return;
      const next = entries.map((entry) => {
        const cost = calculateCost(
          entry.product,
          entry.quantity,
          entry.measure,
          prices,
        );
        return {
          ...entry,
          ...cost,
          pricePending: cost.pending,
        };
      });
      const changed = next.some((entry, index) => {
        const previous = entries[index];
        return (
          entry.pricePending !== previous.pricePending ||
          entry.unitCost !== previous.unitCost ||
          entry.amount !== previous.amount
        );
      });
      if (changed && !cancelled) apply(next);
    })();
    return () => {
      cancelled = true;
    };
    // Revalue once whenever the detail is opened. Returning from the price
    // matrix remounts this panel and picks up the latest saved prices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const add = async () => {
    if (!draft.date || !draft.product || draft.quantity <= 0) return;
    setSaving(true);
    try {
      const cost = calculateCost(
        draft.product,
        draft.quantity,
        draft.measure,
        await loadPrices(),
      );
      apply([
        ...entries,
        {
          id: crypto.randomUUID(),
          ...draft,
          ...cost,
          pricePending: cost.pending,
        },
      ]);
      setDraft({ date: "", product: "", quantity: 0, measure: "unidades" });
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="panel indicator-detail">
      <DetailIntro
        title="Desperdicio"
        text="Carga manual semanal. El valor económico se calcula con la matriz compartida de precios de costo."
      />
      <div className="manual-entry">
        <label>
          <span>Fecha</span>
          <input
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
        <label>
          <span>Producto</span>
          <input
            value={draft.product}
            onChange={(e) => setDraft({ ...draft, product: e.target.value })}
            placeholder="Ej. Panceta"
          />
        </label>
        <label>
          <span>Medida</span>
          <select
            value={draft.measure}
            onChange={(e) =>
              setDraft({ ...draft, measure: e.target.value as Measure })
            }
          >
            <option value="unidades">Unidades</option>
            <option value="gramos">Gramos</option>
            <option value="kilos">Kilos</option>
          </select>
        </label>
        <label>
          <span>Cantidad</span>
          <input
            type="number"
            step="0.01"
            value={draft.quantity || ""}
            onChange={(e) =>
              setDraft({ ...draft, quantity: Number(e.target.value) })
            }
          />
        </label>
        <button onClick={() => void add()} disabled={saving}>
          <Plus size={16} />
          Agregar a la tabla
        </button>
      </div>
      <EntryStats items={entries.length} amount={data.wasteAmount} />
      <DetailRows
        headers={[
          "Fecha",
          "Producto",
          "Cantidad",
          "Medida",
          "Costo aplicado",
          "Importe",
          "Estado",
          "",
        ]}
        empty="Todavía no cargaste desperdicios."
      >
        {entries.map((r) => (
          <tr key={r.id}>
            <td>{r.date}</td>
            <td>{r.product}</td>
            <td>{num(r.quantity)}</td>
            <td>{r.measure}</td>
            <td>{r.pricePending ? "—" : money(r.unitCost)}</td>
            <td>{r.pricePending ? "—" : money(r.amount)}</td>
            <td>
              <span
                className={`price-status ${r.pricePending ? "pending" : "complete"}`}
              >
                {r.pricePending ? "Precio pendiente" : "Valorizado"}
              </span>
            </td>
            <td>
              <button
                className="icon-delete"
                onClick={() => apply(entries.filter((x) => x.id !== r.id))}
              >
                <Trash2 size={15} />
              </button>
            </td>
          </tr>
        ))}
      </DetailRows>
    </section>
  );
}

function ExpenseDetail({
  data,
  setData,
  delivery,
  setDelivery,
  salesRows,
}: {
  data: CostData;
  setData: (d: CostData) => void;
  delivery: DeliveryData;
  setDelivery: (d: DeliveryData) => void;
  salesRows: DailyRow[];
}) {
  const weekStart = salesRows[0]?.date || "";
  const weekEnd = salesRows.at(-1)?.date || "";
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const entries = data.expenseEntries || [];
  const apply = (next: ExpenseEntry[]) =>
    setData({
      ...data,
      expenseEntries: next,
      expenses: Math.max(
        0,
        next.reduce((a, r) => a + r.amount, 0),
      ),
    });
  const upload = async (file: File) => {
    setImporting(true);
    setImportMessage("Procesando el reporte…");
    try {
      const { XLSX, records } = await readReport(file);
      const allParsed = records
        .map((r) => {
          const sourceConcept = String(recordValue(r, ["gasto", "concepto", "detalle", "descripcion", "motivo"]) || "").trim();
          const category = String(recordValue(r, ["tipo gasto", "categoria", "grupo de gasto"]) || "Gastos varios").trim();
          const date = reportDateValue(recordValue(r, ["fecha", "dia"]), XLSX);
          return {
          id: crypto.randomUUID(),
          date,
          concept: sourceConcept,
          category,
          amount: dataLiveMoney(
            recordValue(r, ["importe", "monto", "total", "valor"]),
          ),
        };})
        .filter((r) => r.amount !== 0 && r.date && r.concept);
      const inSelectedWeek = allParsed.filter(
        (r) => r.date >= weekStart && r.date <= weekEnd,
      );
      if (!allParsed.length) {
        throw new Error("No encontré gastos con fecha, descripción e importe en el archivo.");
      }
      if (!inSelectedWeek.length) {
        throw new Error(
          `El archivo tiene ${allParsed.length} gastos, pero ninguno corresponde al período ${displayDate(weekStart)} al ${displayDate(weekEnd)}.`,
        );
      }
      const isCommission = (r: ExpenseEntry) => /comisi[oó]n|agencia/.test(normalizeText(`${r.concept} ${r.category}`));
      const isSalary = (r: ExpenseEntry) => /sueldo|jornal|horas? moto|pago moto/.test(normalizeText(`${r.concept} ${r.category}`)) && !isCommission(r);
      const salaries = inSelectedWeek.filter(isSalary).reduce((sum, r) => sum + r.amount, 0);
      const commission = inSelectedWeek.filter(isCommission).reduce((sum, r) => sum + r.amount, 0);
      const parsed = inSelectedWeek.filter((r) => !isSalary(r) && !isCommission(r));
      setDelivery({
        ...delivery,
        tePido: { ...delivery.tePido, salaries, commission },
      });
      apply(parsed);
      setImportMessage(
        `${inSelectedWeek.length} gastos leídos para la semana · ${parsed.length} quedan en gastos del local${salaries || commission ? " · sueldos y comisión se trasladaron a Delivery" : ""}.`,
      );
    } catch (error) {
      setImportMessage(
        error instanceof Error ? error.message : "No pude leer el reporte de gastos.",
      );
    } finally {
      setImporting(false);
    }
  };
  const editCategory = (id: string, value: string) =>
    apply(entries.map((r) => (r.id === id ? { ...r, category: value } : r)));
  return (
    <section className="panel indicator-detail">
      <DetailIntro
        title="Gastos del local"
        text={`Subí el reporte completo de Data Live. Para esta pantalla se tomarán solamente los gastos del ${displayDate(weekStart)} al ${displayDate(weekEnd)}.`}
      />
      <div className="report-note">
        <AlertTriangle size={18} />
        <span>
          Subí el archivo sin depurar. Sueldos y comisión se trasladan automáticamente a <strong>Te Pido</strong>.
        </span>
      </div>
      <div className="report-toolbar">
        <div className="week-scope">
          <span>Semana seleccionada</span>
          <strong>{displayDate(weekStart)} al {displayDate(weekEnd)}</strong>
        </div>
        <UploadButton
          disabled={!weekStart || !weekEnd || importing}
          text={importing ? "Procesando…" : "Subir reporte"}
          onFile={upload}
        />
      </div>
      {importMessage && <p className="help">{importMessage}</p>}
      <EntryStats items={entries.length} amount={data.expenses} />
      <DetailRows
        headers={["Fecha", "Descripción del reporte", "Concepto editable", "Importe", ""]}
        empty="Todavía no hay gastos cargados."
      >
        {entries.map((r) => (
          <tr key={r.id}>
            <td>{displayDate(r.date)}</td>
            <td>{r.concept}</td>
            <td>
              <input
                className="table-edit"
                list="expense-categories"
                value={r.category ?? ""}
                placeholder="Escribí o elegí una categoría"
                onChange={(e) => editCategory(r.id, e.target.value)}
              />
            </td>
            <td>{money(r.amount)}</td>
            <td>
              <button
                className="icon-delete"
                onClick={() => apply(entries.filter((x) => x.id !== r.id))}
              >
                <Trash2 size={15} />
              </button>
            </td>
          </tr>
        ))}
      </DetailRows>
      <datalist id="expense-categories">
        <option value="Gastos varios" />
        <option value="Verdulería" />
        <option value="Transporte / Uber" />
        <option value="Proveedores" />
        <option value="Almacén" />
        <option value="Mantenimiento" />
      </datalist>
    </section>
  );
}

function ReturnsDetail({
  data,
  setData,
}: {
  data: CostData;
  setData: (d: CostData) => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [importing, setImporting] = useState(false);
  const entries = data.returnEntries || [];
  const groupSummary = Object.values(entries.reduce((acc, entry) => {
    const group = entry.group || returnGroup(entry.product, entry.concept);
    acc[group] ||= { group, total: 0, approved: 0, rejected: 0, pending: 0 };
    acc[group].total += entry.quantity;
    if (entry.status === "Aprobado") acc[group].approved += entry.quantity;
    else if (entry.status === "Rechazado") acc[group].rejected += entry.quantity;
    else acc[group].pending += entry.quantity;
    return acc;
  }, {} as Record<string, { group: string; total: number; approved: number; rejected: number; pending: number }>));
  const apply = (next: ReturnEntry[], confirmedEmpty = false) =>
    setData({
      ...data,
      returnEntries: next,
      returnsCount: Math.max(
        0,
        next.reduce((a, r) => a + r.quantity, 0),
      ),
      returnsAmount: Math.max(
        0,
        next.reduce((a, r) => a + r.amount, 0),
      ),
      returnsConfirmedEmpty: confirmedEmpty,
    });
  const upload = async (file: File) => {
    setImporting(true);
    try {
      const { XLSX, records } = await readReport(file);
      const prices = await loadPrices();
      const parsed = records
        .map((r) => {
          const product = String(recordValue(r, ["producto", "denominacion", "detalle"]) || "").trim();
          const quantity = reportNumber(recordValue(r, ["cantidad", "unidades", "total unidades"]));
          const rawDate = recordValue(r, ["fecha", "dia"]);
          const motive = String(recordValue(r, ["motivo devolucion", "motivo de devolucion", "motivo"]) || "Sin motivo informado").trim();
          const concept = String(recordValue(r, ["concepto"]) || "").trim();
          const conceptDates = [...concept.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
          const lastDate = conceptDates.at(-1);
          const date = typeof rawDate === "number" && lastDate
            ? `${lastDate[3]}-${lastDate[2].padStart(2, "0")}-${lastDate[1].padStart(2, "0")}`
            : reportDateValue(rawDate, XLSX);
          const price = prices.find((p) => p.priceType === "sale" && normalizeText(p.productName) === normalizeText(product));
          const unitPrice = price && price.presentationQuantity > 0 ? price.basePrice / price.presentationQuantity : 0;
          const reportedAmount = reportNumber(recordValue(r, ["importe", "monto", "total", "valor"]));
          return {
          id: crypto.randomUUID(),
          date,
          motive,
          concept,
          product,
          quantity,
          status: returnStatus(recordValue(r, ["estado", "status"])),
          group: returnGroup(product, concept),
          amount: reportedAmount || unitPrice * quantity,
          pricePending: !reportedAmount && unitPrice <= 0,
        };})
        .filter((r) => r.product && r.date && r.quantity > 0 && r.date >= from && r.date <= to);
      apply([
        ...entries.filter((r) => r.date < from || r.date > to),
        ...parsed,
      ]);
    } finally {
      setImporting(false);
    }
  };
  return (
    <section className="panel indicator-detail">
      <DetailIntro
        title="Devoluciones"
        text="Subí el reporte de Data Live correspondiente al período seleccionado."
      />
      <div className="report-toolbar">
        <RangeFields from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <UploadButton
          disabled={!from || !to || importing}
          text={importing ? "Procesando…" : "Subir reporte"}
          onFile={upload}
        />
        <button
          className={`no-returns ${data.returnsConfirmedEmpty ? "active" : ""}`}
          onClick={() => apply([], true)}
        >
          Sin devoluciones cargadas
        </button>
      </div>
      {data.returnsConfirmedEmpty && (
        <p className="empty-confirmation">El local no tuvo devoluciones en este período.</p>
      )}
      <EntryStats items={data.returnsCount} amount={data.returnsAmount} itemsLabel="Unidades totales" />
      <DetailRows
        headers={["Fecha", "Motivo de devolución", "Concepto", "Producto", "Cantidad", "Estado", "Importe", ""]}
        empty="Todavía no hay devoluciones cargadas."
      >
        {entries.map((r) => (
          <tr key={r.id}>
            <td>{displayDate(r.date)}</td>
            <td>{r.motive || "Sin motivo informado"}</td>
            <td>{r.concept || "—"}</td>
            <td>{r.product}</td>
            <td>{num(r.quantity)}</td>
            <td><span className={`return-status return-${normalizeText(r.status)}`}>{r.status}</span></td>
            <td>{r.pricePending ? "Precio pendiente" : money(r.amount)}</td>
            <td>
              <button
                className="icon-delete"
                onClick={() => apply(entries.filter((x) => x.id !== r.id))}
              >
                <Trash2 size={15} />
              </button>
            </td>
          </tr>
        ))}
      </DetailRows>
      <div className="return-summary">
        <h4>Consolidado por grupo y estado</h4>
        <DetailRows
          headers={["Grupo", "Unidades totales", "Aprobadas", "Rechazadas", "Pendientes"]}
          empty="Todavía no hay devoluciones para consolidar."
        >
          {groupSummary.map((row) => (
            <tr key={row.group}>
              <td><strong>{row.group}</strong></td>
              <td>{num(row.total)}</td>
              <td><span className="return-status return-aprobado">{num(row.approved)}</span></td>
              <td><span className="return-status return-rechazado">{num(row.rejected)}</span></td>
              <td><span className="return-status return-pendiente">{num(row.pending)}</span></td>
            </tr>
          ))}
        </DetailRows>
      </div>
    </section>
  );
}

function SeizureDetail({
  data,
  setData,
}: {
  data: CostData;
  setData: (d: CostData) => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [draft, setDraft] = useState({
    date: "",
    product: "",
    quantity: 0,
    measure: "unidades" as Measure,
    reason: "",
    channel: "Te Pido",
  });
  const entries = data.seizureEntries || [];
  const apply = (next: SeizureEntry[]) =>
    setData({
      ...data,
      seizureEntries: next,
      seizuresUnits: Math.max(
        0,
        next.reduce((a, r) => a + r.quantity, 0),
      ),
      seizuresAmount: Math.max(
        0,
        next.reduce((a, r) => a + r.amount, 0),
      ),
    });
  const make = async (
    base: Omit<SeizureEntry, "id" | "unitCost" | "amount" | "pricePending">,
  ) => {
    const cost = calculateCost(
      base.product,
      base.quantity,
      base.measure,
      await loadPrices(),
    );
    return {
      id: crypto.randomUUID(),
      ...base,
      ...cost,
      pricePending: cost.pending,
    };
  };
  const add = async () => {
    if (!draft.date || !draft.product || draft.quantity <= 0) return;
    apply([...entries, await make(draft)]);
    setDraft({
      date: "",
      product: "",
      quantity: 0,
      measure: "unidades",
      reason: "",
      channel: "Te Pido",
    });
  };
  const upload = async (file: File) => {
    const { XLSX, records } = await readReport(file);
    const parsed = await Promise.all(
      records.map(async (r) =>
        make({
          date: reportDateValue(recordValue(r, ["fecha", "dia"]), XLSX) || from,
          product: String(
            recordValue(r, ["producto", "denominacion", "descripcion", "decripcion"]) || "",
          ).trim(),
          quantity: reportNumber(
            recordValue(r, ["cantidad", "unidades", "total", "decomiso total"]),
          ),
          measure: normalizeText(
            String(
              recordValue(r, ["medida", "unidad de medida"]) || "unidades",
            ),
          ) as Measure,
          reason: String(recordValue(r, ["motivo", "tipo decomiso", "observaciones"]) || "").trim(),
          channel: String(
            recordValue(r, ["canal", "canal de origen"]) || "Otros",
          ).trim(),
        }),
      ),
    );
    apply([
      ...entries.filter((r) => r.date < from || r.date > to),
      ...parsed.filter((r) => r.product && r.date && r.quantity > 0),
    ]);
  };
  return (
    <section className="panel indicator-detail">
      <DetailIntro
        title="Decomisos"
        text="Podés subir un Excel o cargar cada decomiso manualmente. El valor se toma de la matriz de precios de costo."
      />
      <div className="report-toolbar">
        <RangeFields from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <UploadButton
          disabled={!from || !to}
          text="Subir Excel"
          onFile={upload}
        />
      </div>
      <div className="manual-entry seizure-form">
        <label>
          <span>Fecha</span>
          <input
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
        <label>
          <span>Producto</span>
          <input
            value={draft.product}
            onChange={(e) => setDraft({ ...draft, product: e.target.value })}
          />
        </label>
        <label>
          <span>Medida</span>
          <select
            value={draft.measure}
            onChange={(e) =>
              setDraft({ ...draft, measure: e.target.value as Measure })
            }
          >
            <option value="unidades">Unidades</option>
            <option value="gramos">Gramos</option>
            <option value="kilos">Kilos</option>
          </select>
        </label>
        <label>
          <span>Cantidad</span>
          <input
            type="number"
            step="0.01"
            value={draft.quantity || ""}
            onChange={(e) =>
              setDraft({ ...draft, quantity: Number(e.target.value) })
            }
          />
        </label>
        <label>
          <span>Motivo</span>
          <input
            value={draft.reason}
            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
          />
        </label>
        <label>
          <span>Canal</span>
          <select
            value={draft.channel}
            onChange={(e) => setDraft({ ...draft, channel: e.target.value })}
          >
            {[
              "Te Pido",
              "PedidosYa",
              "Rappi",
              "Mercado Pago Delivery",
              "Otros",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button onClick={() => void add()}>
          <Plus size={16} />
          Agregar a la tabla
        </button>
      </div>
      <EntryStats items={data.seizuresUnits} amount={data.seizuresAmount} />
      <DetailRows
        headers={[
          "Fecha",
          "Producto",
          "Cantidad",
          "Medida",
          "Importe",
          "Motivo",
          "Canal",
          "Estado",
          "",
        ]}
        empty="Todavía no hay decomisos cargados."
      >
        {entries.map((r) => (
          <tr key={r.id}>
            <td>{displayDate(r.date)}</td>
            <td>{r.product}</td>
            <td>{num(r.quantity)}</td>
            <td>{r.measure}</td>
            <td>{r.pricePending ? "—" : money(r.amount)}</td>
            <td>{r.reason || "—"}</td>
            <td>{r.channel}</td>
            <td>
              <span
                className={`price-status ${r.pricePending ? "pending" : "complete"}`}
              >
                {r.pricePending ? "Precio pendiente" : "Valorizado"}
              </span>
            </td>
            <td>
              <button
                className="icon-delete"
                onClick={() => apply(entries.filter((x) => x.id !== r.id))}
              >
                <Trash2 size={15} />
              </button>
            </td>
          </tr>
        ))}
      </DetailRows>
    </section>
  );
}

function DetailIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="detail-head">
      <div>
        <p className="eyebrow">DETALLE DEL INDICADOR</p>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
function EntryStats({ items, amount, itemsLabel = "Ítems totales" }: { items: number; amount: number; itemsLabel?: string }) {
  return (
    <div className="entry-stats">
      <div>
        <span>{itemsLabel}</span>
        <strong>{num(items)}</strong>
      </div>
      <div>
        <span>Importe total</span>
        <strong>{money(amount)}</strong>
      </div>
    </div>
  );
}
function UploadButton({
  disabled,
  text,
  onFile,
}: {
  disabled: boolean;
  text: string;
  onFile: (f: File) => void | Promise<void>;
}) {
  return (
    <label className={`upload-report ${disabled ? "disabled" : ""}`}>
      <Upload size={16} />
      {text}
      <input
        type="file"
        accept=".xlsx,.xls,.csv"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          const input = e.currentTarget;
          if (f) {
            void Promise.resolve(onFile(f)).finally(() => {
              input.value = "";
            });
          }
        }}
      />
    </label>
  );
}
function DetailRows({
  headers,
  empty,
  children,
}: {
  headers: string[];
  empty: string;
  children: React.ReactNode;
}) {
  const has = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="detail-table">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {has ? (
            children
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty-table-cell">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ConsumptionDetail({
  data,
  setData,
  salesRows,
}: {
  data: CostData;
  setData: (d: CostData) => void;
  salesRows: DailyRow[];
}) {
  const [dateFrom, setDateFrom] = useState(salesRows[0]?.date || "");
  const [dateTo, setDateTo] = useState(salesRows.at(-1)?.date || "");
  const [fileName, setFileName] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const entries = data.internalEntries || [];
  const find = (record: Record<string, unknown>, names: string[]) =>
    Object.entries(record).find(([key]) =>
      names.includes(normalizeText(key)),
    )?.[1];
  const parseDate = (value: unknown, XLSX: any) => {
    if (typeof value === "number") {
      const d = XLSX.SSF.parse_date_code(value);
      return d
        ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`
        : "";
    }
    if (typeof value !== "string") return "";
    const raw = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const m = raw.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
  };
  const getPrices = async () => {
    return loadPrices();
  };
  const unitPrice = (product: string, prices: ProductPrice[]) => {
    const p = prices.find(
      (x) =>
        x.priceType === "sale" &&
        normalizeText(x.productName) === normalizeText(product),
    );
    return p && p.basePrice > 0 && p.presentationQuantity > 0
      ? p.basePrice / p.presentationQuantity
      : 0;
  };
  const applyEntries = (next: ConsumptionEntry[]) => {
    const internalUnits = next.reduce((a, r) => a + r.units, 0);
    const internalAmount = next.reduce((a, r) => a + r.amount, 0);
    setData({ ...data, internalEntries: next, internalUnits, internalAmount });
  };
  const importFile = async (file: File) => {
    setImporting(true);
    setImportMessage("Procesando el reporte…");
    try {
      const { matrix } = await readReport(file);
      const prices = await getPrices();
      const productHeaderRows = matrix
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => normalizeText(String(row[0] || "")) === "producto");
      const compactFormat = productHeaderRows.length > 0 && productHeaderRows.some(({ row }) =>
        row.some((cell) => normalizeText(String(cell)) === "id") &&
        row.some((cell) => normalizeText(String(cell)) === "total"),
      );
      const headerIndex = matrix.findIndex((row) =>
        row.some((cell) => normalizeText(String(cell)) === "producto"),
      );
      if (headerIndex < 0) throw new Error("No encontré la columna Producto en el reporte.");
      const start = new Date(`${dateFrom}T12:00:00Z`);
      const end = new Date(`${dateTo}T12:00:00Z`);
      const parsed: ConsumptionEntry[] = [];
      if (compactFormat) {
        let categoryContext = "";
        let productIndex = 0;
        let totalIndex = 3;
        matrix.forEach((row) => {
          const first = String(row[0] || "").trim();
          const normalizedFirst = normalizeText(first);
          if (normalizedFirst === "producto") {
            productIndex = row.findIndex((cell) => normalizeText(String(cell)) === "producto");
            totalIndex = row.findIndex((cell) => normalizeText(String(cell)) === "total");
            return;
          }
          if (first && !String(row[1] || "").trim() && !normalizedFirst.startsWith("total")) {
            categoryContext = first;
            return;
          }
          const product = String(row[productIndex] || "").trim();
          const units = totalIndex >= 0 ? reportNumber(row[totalIndex]) : 0;
          if (!product || normalizedFirst.startsWith("total") || units <= 0) return;
          const price = unitPrice(product, prices);
          parsed.push({
            date: dateFrom,
            product,
            units,
            unitPrice: price,
            amount: price * units,
            pricePending: price <= 0,
            group: consumptionGroup(product, categoryContext),
          });
        });
      } else {
        const header = matrix[headerIndex];
        const productIndex = header.findIndex((cell) => normalizeText(String(cell)) === "producto");
        const totalIndex = header.findIndex((cell) => normalizeText(String(cell)) === "total");
        const dayColumns = header.map((_, index) => index)
          .filter((index) => index > productIndex && (totalIndex < 0 || index < totalIndex));
        let categoryContext = "";
        matrix.slice(headerIndex + 1).forEach((row) => {
          const category = normalizeText(String(row[0] || ""));
          const product = String(row[productIndex] || "").trim();
          if (!product && category) { categoryContext = category; return; }
          if (!product || normalizeText(product).startsWith("total")) return;
          dayColumns.forEach((columnIndex, dayOffset) => {
            const units = reportNumber(row[columnIndex]);
            if (units <= 0) return;
            const day = new Date(start);
            day.setUTCDate(start.getUTCDate() + dayOffset);
            if (day > end) return;
            const date = day.toISOString().slice(0, 10);
            const price = unitPrice(product, prices);
            parsed.push({ date, product, units, unitPrice: price, amount: price * units,
              pricePending: price <= 0, group: consumptionGroup(product, `${categoryContext} ${category}`) });
          });
        });
      }
      if (!parsed.length) {
        throw new Error("No encontré productos con cantidades mayores a cero en el reporte.");
      }
      const missing = [
        ...new Set(parsed.filter((r) => r.pricePending).map((r) => r.product)),
      ];
      await Promise.allSettled(
        missing.map((product) =>
          createProductPrice({ productName: product, priceType: "sale" }),
        ),
      );
      applyEntries(
        [
          ...entries.filter((r) => r.date < dateFrom || r.date > dateTo),
          ...parsed,
        ].sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.product.localeCompare(b.product),
        ),
      );
      setFileName(file.name);
      setImportMessage(
        compactFormat
          ? `${parsed.length} productos absorbidos · ${num(parsed.reduce((sum, row) => sum + row.units, 0))} unidades totales del período ${displayDate(dateFrom)} al ${displayDate(dateTo)}. El archivo no trae desglose diario.`
          : `${parsed.length} registros absorbidos · ${num(parsed.reduce((sum, row) => sum + row.units, 0))} unidades entre ${displayDate(dateFrom)} y ${displayDate(dateTo)}.`,
      );
    } catch (error) {
      setFileName("");
      setImportMessage(error instanceof Error ? error.message : "No pude leer el reporte.");
    } finally {
      setImporting(false);
    }
  };
  const refreshPrices = async () => {
    const prices = await getPrices();
    applyEntries(
      entries.map((r) => {
        const price = unitPrice(r.product, prices);
        return {
          ...r,
          unitPrice: price,
          amount: price * r.units,
          pricePending: price <= 0,
        };
      }),
    );
  };
  const days = Object.values(
    entries.reduce(
      (acc, r) => {
        acc[r.date] ??= {
          date: r.date,
          units: 0,
          amount: 0,
          lines: 0,
          pending: 0,
        };
        acc[r.date].units += r.units;
        acc[r.date].amount += r.amount;
        acc[r.date].lines += 1;
        if (r.pricePending) acc[r.date].pending += 1;
        return acc;
      },
      {} as Record<
        string,
        {
          date: string;
          units: number;
          amount: number;
          lines: number;
          pending: number;
        }
      >,
    ),
  ).sort((a, b) => a.date.localeCompare(b.date));
  const salesByDate = new Map(salesRows.map((r) => [r.date, r.actualSales]));
  const highest = [...days]
    .map((d) => ({
      ...d,
      ratio:
        salesByDate.get(d.date) || 0
          ? (d.amount / (salesByDate.get(d.date) || 0)) * 100
          : 0,
    }))
    .sort((a, b) => b.ratio - a.ratio)[0];
  const entryGroups = [
    { key: "pizzas" as const, label: "Pizzas" },
    { key: "empanadas" as const, label: "Unidades / empanadas" },
    { key: "bebidas" as const, label: "Bebidas" },
  ].map((group) => ({
    ...group,
    entries: entries.filter(
      (entry) => consumptionGroup(entry.product) === group.key,
    ),
  }));
  return (
    <section className="panel consumption-detail">
      <div className="detail-head">
        <div>
          <p className="eyebrow">DETALLE DEL INDICADOR</p>
          <h3>Consumo interno por día</h3>
          <p>
            Subí el reporte semanal de Data Live. Si el archivo no incluye
            fechas, el tablero tomará la fecha inicial del período.
          </p>
        </div>
        <div className="detail-actions">
          <RangeFields
            from={dateFrom}
            to={dateTo}
            setFrom={setDateFrom}
            setTo={setDateTo}
          />
          <label className="upload-report">
            <Upload size={16} />
            {importing ? "Procesando…" : "Subir reporte"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={!dateFrom || !dateTo || importing}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importFile(file);
              }}
            />
          </label>
          <button
            onClick={() => void refreshPrices()}
            disabled={!entries.length}
          >
            Actualizar precios
          </button>
        </div>
      </div>
      {fileName && (
        <p className="loaded-file">Último archivo procesado: {fileName}</p>
      )}
      {importMessage && <p className="loaded-file">{importMessage}</p>}
      {highest && highest.ratio > 0 && (
        <div className="analysis-alert">
          <AlertTriangle size={18} />
          <div>
            <strong>Mayor incidencia de la semana</strong>
            <span>
              {new Date(`${highest.date}T12:00:00`).toLocaleDateString(
                "es-AR",
                { weekday: "long", day: "numeric", month: "long" },
              )}
              : {highest.units} unidades, {money(highest.amount)} y{" "}
              {highest.ratio.toFixed(2)}% sobre la venta del día.
            </span>
          </div>
        </div>
      )}
      {!entries.length ? (
        <div className="detail-empty">
          Todavía no hay reportes de consumo interno cargados para esta semana.
        </div>
      ) : (
        <>
          <div className="daily-summary">
            {days.map((d) => (
              <article key={d.date}>
                <span>
                  {new Date(`${d.date}T12:00:00`).toLocaleDateString("es-AR", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                  })}
                </span>
                <strong>{num(d.units)} unidades</strong>
                <small>
                  {money(d.amount)} ·{" "}
                  {salesByDate.get(d.date)
                    ? `${((d.amount / (salesByDate.get(d.date) || 1)) * 100).toFixed(2)}% venta`
                    : "venta diaria pendiente"}
                </small>
                {d.pending > 0 && <em>{d.pending} precios pendientes</em>}
              </article>
            ))}
          </div>
          <div className="consumption-groups">
            {entryGroups.filter((group) => group.entries.length).map((group) => (
              <section className="consumption-group" key={group.key}>
                <div className="consumption-group-title">
                  <strong>{group.label}</strong>
                  <span>{num(group.entries.reduce((sum, row) => sum + row.units, 0))} unidades</span>
                </div>
                <div className="detail-table consumption-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Producto</th>
                        <th>Unidades</th>
                        <th>Precio unitario</th>
                        <th>Importe</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.entries.map((r, i) => (
                        <tr key={`${r.date}-${r.product}-${i}`}>
                          <td>{new Date(`${r.date}T12:00:00`).toLocaleDateString("es-AR")}</td>
                          <td>{r.product}</td>
                          <td>{num(r.units)}</td>
                          <td>{r.pricePending ? "—" : money(r.unitPrice)}</td>
                          <td>{r.pricePending ? "—" : money(r.amount)}</td>
                          <td>
                            <span className={`price-status ${r.pricePending ? "pending" : "complete"}`}>
                              {r.pricePending ? "Precio pendiente" : "Valorizado"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PriceManager() {
  const [prices, setPrices] = useState<ProductPrice[]>([]);
  const [name, setName] = useState("");
  const [priceType, setPriceType] = useState<"sale" | "cost">("sale");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [editing, setEditing] = useState<Set<string>>(new Set());
  const load = async () => {
    setLoading(true);
    try {
      const json = await fetchProductPrices();
      setPrices((json.prices || []) as ProductPrice[]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const add = async () => {
    if (!name.trim()) return;
    await createProductPrice({ productName: name, priceType });
    setName("");
    await load();
  };
  const edit = (id: string, key: keyof ProductPrice, value: string) =>
    setPrices(
      prices.map((p) =>
        p.id === id
          ? {
              ...p,
              [key]:
                key === "basePrice" || key === "presentationQuantity"
                  ? Number(value)
                  : value,
            }
          : p,
      ),
    );
  const savePrice = async (p: ProductPrice) => {
    setSavingId(p.id);
    try {
      await updateProductPrice(p);
      setEditing((prev) => {
        const next = new Set(prev);
        next.delete(p.id);
        return next;
      });
      await load();
    } finally {
      setSavingId("");
    }
  };
  const remove = async (p: ProductPrice) => {
    if (!window.confirm(`¿Eliminar ${p.productName} de la matriz de precios?`))
      return;
    await deleteProductPrice(p.id);
    await load();
  };
  return (
    <section className="panel prices-panel">
      <div className="price-intro">
        <div>
          <p className="eyebrow">MATRIZ COMPARTIDA</p>
          <h3>Precios de productos</h3>
          <p>
            La matriz comienza vacía. Agregá productos a medida que aparezcan;
            mientras no tengan valores completos quedarán como precio pendiente.
          </p>
        </div>
      </div>
      <div className="add-product">
        <label>
          <span>Producto</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Barbacoa"
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
            }}
          />
        </label>
        <label>
          <span>Tipo de precio</span>
          <select
            value={priceType}
            onChange={(e) => setPriceType(e.target.value as "sale" | "cost")}
          >
            <option value="sale">Venta · consumo interno</option>
            <option value="cost">
              Costo · desperdicio, devolución y decomiso
            </option>
          </select>
        </label>
        <button onClick={() => void add()}>
          <Plus size={17} />
          Agregar producto
        </button>
      </div>
      {loading ? (
        <div className="price-empty">
          <Loader2 className="spin" />
          Cargando precios
        </div>
      ) : prices.length === 0 ? (
        <div className="price-empty">
          <FileSpreadsheet size={30} />
          <strong>Todavía no hay productos cargados</strong>
          <span>Agregá el primero cuando tengas un precio para registrar.</span>
        </div>
      ) : (
        <div className="price-table">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Aplicación</th>
                <th>Cálculo</th>
                <th>Precio de la presentación</th>
                <th>Presentación / rendimiento</th>
                <th>Precio calculado</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((p) => {
                const calculated =
                  p.basePrice > 0 && p.presentationQuantity > 0
                    ? p.basePrice / p.presentationQuantity
                    : 0;
                const complete = calculated > 0;
                const isEditing = editing.has(p.id);
                return (
                  <tr key={p.id}>
                    <td>
                      <input
                        disabled={!isEditing}
                        value={p.productName}
                        onChange={(e) =>
                          edit(p.id, "productName", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <select
                        disabled={!isEditing}
                        value={p.priceType}
                        onChange={(e) =>
                          edit(p.id, "priceType", e.target.value)
                        }
                      >
                        <option value="sale">Consumo interno</option>
                        <option value="cost">
                          Desperdicio / devolución / decomiso
                        </option>
                      </select>
                    </td>
                    <td>
                      <select
                        disabled={!isEditing}
                        value={p.calculationType}
                        onChange={(e) =>
                          edit(p.id, "calculationType", e.target.value)
                        }
                      >
                        <option value="unit">Por unidad</option>
                        <option value="yield">Por rendimiento</option>
                      </select>
                    </td>
                    <td className="money-cell">
                      <span>$</span>
                      <input
                        disabled={!isEditing}
                        type="number"
                        value={p.basePrice || ""}
                        onChange={(e) =>
                          edit(p.id, "basePrice", e.target.value)
                        }
                        placeholder="0"
                      />
                    </td>
                    <td>
                      <div className="dynamic-field">
                        <input
                          disabled={!isEditing}
                          type="number"
                          value={p.presentationQuantity || ""}
                          onChange={(e) =>
                            edit(p.id, "presentationQuantity", e.target.value)
                          }
                          placeholder={
                            p.calculationType === "unit" ? "Ej. 32" : "Ej. 500"
                          }
                        />
                        <small>
                          {p.calculationType === "unit"
                            ? "unidades por caja/presentación"
                            : "gramos o ml totales de la presentación"}
                        </small>
                      </div>
                    </td>
                    <td>
                      <strong>{complete ? money(calculated) : "—"}</strong>
                      <small>
                        {p.calculationType === "unit"
                          ? "por unidad"
                          : "por gramo o ml"}
                      </small>
                    </td>
                    <td>
                      <span
                        className={`price-status ${complete ? "complete" : "pending"}`}
                      >
                        {complete ? "Precio completo" : "Precio pendiente"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {isEditing ? (
                          <button
                            className="row-save"
                            onClick={() => void savePrice(p)}
                            disabled={savingId === p.id}
                          >
                            {savingId === p.id ? (
                              <Loader2 className="spin" size={15} />
                            ) : (
                              <Save size={15} />
                            )}
                            Guardar
                          </button>
                        ) : (
                          <button
                            className="row-edit"
                            onClick={() =>
                              setEditing((prev) => new Set(prev).add(p.id))
                            }
                          >
                            <Pencil size={14} />
                            Modificar
                          </button>
                        )}
                        <button
                          className="row-delete"
                          onClick={() => void remove(p)}
                        >
                          <Trash2 size={14} />
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function DeliverySection({
  data,
  setData,
  storeSales,
  onSave,
  saving,
}: {
  data: DeliveryData;
  setData: (d: DeliveryData) => void;
  storeSales: number;
  onSave: () => void;
  saving: boolean;
}) {
  const channels = [
    ["pedidosYa", "PedidosYa"],
    ["rappi", "Rappi"],
    ["mercadoPago", "Mercado Pago"],
    ["tePido", "Te Pido"],
  ] as const;
  const set = (c: DeliveryChannelKey, k: string, v: string) =>
    setData({ ...data, [c]: { ...data[c], [k]: Number(v) } });
  const importChannel = async (file: File, key: DeliveryChannelKey) => {
    const { records } = await readReport(file);
    const totalRecord = records.find((record) =>
      normalizeText(String(recordValue(record, ["fecha", "dia"]) || "")).startsWith("total -"),
    ) || records.find((record) => normalizeText(String(recordValue(record, ["fecha", "dia"]) || "")) === "totales");
    const source = totalRecord ? [totalRecord] : records.filter((record) => {
      const label = normalizeText(String(recordValue(record, ["fecha", "dia"]) || ""));
      return !label.startsWith("total") && /\d{2}\/\d{2}\/\d{4}/.test(String(recordValue(record, ["fecha", "dia"]) || ""));
    });
    const sales = source.reduce((sum, record) => sum + reportNumber(recordValue(record, ["venta", "venta total", "importe", "monto", "total venta", "total vtas"])), 0);
    const orders = source.reduce((sum, record) => sum + reportNumber(recordValue(record, ["comandas", "cantidad de comandas", "pedidos", "ordenes", "órdenes", "tot. comandas"])), 0);
    setData({ ...data, [key]: { ...data[key], sales, orders } });
  };
  const tePidoAverage = data.tePido.orders
    ? (data.tePido.salaries +
        data.tePido.commission +
        data.tePido.courierInvestment -
        data.tePido.shippingRevenue) /
      data.tePido.orders
    : 0;
  return (
    <>
      <section className="section-head">
        <p className="eyebrow">CARGA SEMANAL</p>
        <h2>Gestión de delivery</h2>
      </section>
      <section className="panel delivery-total-sale">
        <Title over="BASE DE CÁLCULO" title="Venta total de la tienda" />
        <p>Completá la venta total de todos los canales correspondiente al mismo período de los archivos.</p>
        <Field label="Venta total del período" value={data.storeTotalSales} set={(v) => setData({ ...data, storeTotalSales: Number(v) })} money />
      </section>
      <div className="channel-grid">
        {channels.map(([key, label]) => (
          <div className="panel channel" key={key}>
            <Title over="CANAL" title={label} />
            <label className="channel-upload">
              <Upload size={15} />
              Subir Excel con venta y comandas de {label}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void importChannel(file, key);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <Field
              label={`Venta del canal ${label}`}
              value={data[key].sales}
              set={(v) => set(key, "sales", v)}
              money
            />
            <Field
              label="Comandas"
              value={data[key].orders}
              set={(v) => set(key, "orders", v)}
            />
            <p className="calculated">
              Participación sobre venta total{" "}
              <strong>
                {data.storeTotalSales
                  ? ((data[key].sales / data.storeTotalSales) * 100).toFixed(1)
                  : "0.0"}
                %
              </strong>
            </p>
            <Field
              label="Reseñas"
              value={data[key].rating}
              set={(v) => set(key, "rating", v)}
            />
            {key !== "tePido" && (
              <>
                <Field
                  label="Vendor Late %"
                  value={data[key].vendorLate}
                  set={(v) => set(key, "vendorLate", v)}
                />
                <Field
                  label="Inaccuracy %"
                  value={data[key].inaccuracy}
                  set={(v) => set(key, "inaccuracy", v)}
                />
                <Field
                  label="Dinero devuelto por reclamos"
                  value={data[key].claimAmount}
                  set={(v) => set(key, "claimAmount", v)}
                  money
                />
                <Field
                  label="BFR / Cancelaciones %"
                  value={data[key].bfr}
                  set={(v) => set(key, "bfr", v)}
                />
              </>
            )}
            {key === "tePido" && (
              <>
                <Field
                  label="Reclamos"
                  value={data.tePido.claims}
                  set={(v) => set(key, "claims", v)}
                />
                <Field
                  label="Recaudación costo de envío"
                  value={data.tePido.shippingRevenue}
                  set={(v) => set(key, "shippingRevenue", v)}
                  money
                />
                <Field
                  label="Inversión en sueldos"
                  value={data.tePido.salaries}
                  set={(v) => set(key, "salaries", v)}
                  money
                />
                <Field
                  label="Inversión en comisión"
                  value={data.tePido.commission}
                  set={(v) => set(key, "commission", v)}
                  money
                />
                <Field
                  label="Inversión en courier / envíos externos"
                  value={data.tePido.courierInvestment}
                  set={(v) => set(key, "courierInvestment", v)}
                  money
                />
                <p className="calculated average-cost">
                  <span>Costo promedio por comanda</span>
                  <strong>{money(tePidoAverage)}</strong>
                </p>
              </>
            )}
          </div>
        ))}
      </div>
      <SaveButton onClick={onSave} saving={saving} />
    </>
  );
}

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

function openPdfDataUrl(dataUrl: string, fileName = "documento.pdf") {
  if (!dataUrl) return;
  if (
    dataUrl.startsWith("http://") ||
    dataUrl.startsWith("https://") ||
    dataUrl.startsWith("blob:")
  ) {
    window.open(dataUrl, "_blank", "noopener,noreferrer");
    return;
  }
  if (!dataUrl.startsWith("data:")) {
    window.open(dataUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex < 0) return;
  const header = dataUrl.slice(5, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const mimeType = header.split(";")[0] || "application/pdf";
  let blob: Blob;
  if (header.includes(";base64")) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    blob = new Blob([bytes], { type: mimeType });
  } else {
    blob = new Blob([decodeURIComponent(payload)], { type: mimeType });
  }
  const blobUrl = URL.createObjectURL(blob);
  const opened = window.open(blobUrl, "_blank", "noopener,noreferrer");
  if (!opened) {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

async function openPdfResource({
  path,
  dataUrl,
  fileName,
}: {
  path?: string;
  dataUrl?: string;
  fileName?: string;
}) {
  if (path) {
    const signedUrl = await getPdfSignedUrl(path);
    if (signedUrl) {
      const opened = window.open(signedUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        const link = document.createElement("a");
        link.href = signedUrl;
        link.download = fileName || "documento.pdf";
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      return;
    }
  }
  if (dataUrl) {
    openPdfDataUrl(dataUrl, fileName);
  }
}

function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const res = await signInWithEmail(email.trim(), password);
    if (!res.ok) {
      setError(res.error || "Credenciales inválidas.");
    }
    setSubmitting(false);
  };

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f7f3f4", padding: 20 }}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{
          width: "100%",
          maxWidth: 400,
          background: "#fff",
          border: "1px solid #e7dcdf",
          borderRadius: 16,
          padding: 28,
          boxShadow: "0 12px 30px rgba(94, 13, 29, 0.08)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img
            src={`${BASE_PATH}/brand-reference.jpeg`}
            alt="Mi Gusto"
            style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover" }}
          />
          <div>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "#8b1e34" }}>
              TIENDAS PROPIAS
            </p>
            <h1 style={{ margin: 0, fontSize: 20, color: "#2d0c13" }}>Tablero de Gestión</h1>
          </div>
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600, color: "#4a252d" }}>
          Correo electrónico
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="supervisor@migusto.com.ar"
            style={{ border: "1px solid #d7c7cb", borderRadius: 8, padding: "10px 12px", fontSize: 14 }}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600, color: "#4a252d" }}>
          Contraseña
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            style={{ border: "1px solid #d7c7cb", borderRadius: 8, padding: "10px 12px", fontSize: 14 }}
          />
        </label>
        {error && (
          <p style={{ margin: 0, fontSize: 13, color: "#b91c1c", fontWeight: 600 }}>{error}</p>
        )}
        <button
          type="submit"
          disabled={submitting}
          style={{
            background: "#6e0f23",
            color: "#fff",
            border: "none",
            borderRadius: 10,
            padding: "11px 16px",
            fontSize: 14,
            fontWeight: 700,
            cursor: submitting ? "wait" : "pointer",
          }}
        >
          {submitting ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </main>
  );
}

async function extractAuditInsights(file: File) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    lines.push(...text.split(/(?<=[.!?])\s+/));
  }
  const useful = lines
    .map((line) => line.trim())
    .filter((line) => line.length >= 24 && line.length <= 260);
  const priority = /no cumple|incumpl|observ|hallazgo|desv[ií]o|falta|incorrect|vencid|limpieza|temperatura|rotul|uniform|orden|higiene|mantenimiento|mejora/i;
  const selected = [...useful.filter((line) => priority.test(line)), ...useful]
    .filter((line, index, all) => all.findIndex((item) => normalizeText(item) === normalizeText(line)) === index)
    .slice(0, 5);
  return selected;
}

function ClientSection({ data, setData, onSave, saving }: { data: ClientData; setData: (d: ClientData) => void; onSave: () => void; saving: boolean }) {
  return <>
    <section className="section-head"><p className="eyebrow">CLIENTE</p><h2>Google Maps</h2></section>
    <section className="panel simple-section">
      <p>Completá únicamente la puntuación y las reseñas nuevas de la semana.</p>
      <div className="simple-grid">
        <Field label="Puntuación Google Maps" value={data.googleRating} set={(v) => setData({ ...data, googleRating: Number(v) })} />
        <Field label="Cantidad de reseñas de la semana" value={data.weeklyReviews} set={(v) => setData({ ...data, weeklyReviews: Number(v) })} />
      </div>
      <SaveButton onClick={onSave} saving={saving} />
    </section>
  </>;
}

function PeopleSection({ data, setData, month, week, store, onSave, saving }: { data: PeopleData; setData: (d: PeopleData) => void; month: string; week: string; store: StoreKey; onSave: () => void; saving: boolean }) {
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const pickFlexible = (record: Record<string, unknown>, exactNames: string[], partialTerms: string[]) => {
    const exact = recordValue(record, exactNames);
    if (exact !== undefined && String(exact).trim()) return String(exact).trim();
    const entries = Object.entries(record);
    for (const term of partialTerms) {
      const normalizedTerm = normalizeText(term);
      const match = entries.find(([key, val]) => normalizeText(key).includes(normalizedTerm) && String(val ?? "").trim());
      if (match) return String(match[1]).trim();
    }
    return "";
  };
  const upload = async (file: File) => {
    setImporting(true);
    setImportError("");
    try {
      const { records } = await readReport(file);
      const rows = records.map((r) => {
        const fullName = pickFlexible(
          r,
          ["nombre y apellido", "apellido y nombre", "nombre completo", "nombre", "empleado", "colaborador", "personal", "staff", "agente"],
          ["nombre", "apellido", "empleado", "colaborador", "personal"],
        );
        const firstName = String(recordValue(r, ["nombre", "nombres"]) || "").trim();
        const lastName = String(recordValue(r, ["apellido", "apellidos"]) || "").trim();
        const combinedName =
          lastName && firstName && normalizeText(fullName) !== normalizeText(`${lastName} ${firstName}`)
            ? `${lastName} ${firstName}`
            : fullName;
        return {
          id: crypto.randomUUID(),
          name: combinedName.trim(),
          role: pickFlexible(r, ["puesto", "cargo", "rol", "posicion", "funcion", "categoria", "sector", "area"], ["puesto", "cargo", "rol", "posicion", "funcion"]) || "Staff",
          status: pickFlexible(r, ["estado", "situacion", "condicion"], ["estado", "situacion", "condicion"]) || "Activo",
        };
      }).filter((r) => {
        const n = normalizeText(r.name);
        return Boolean(n) && !n.startsWith("total") && !n.startsWith("subtotal") && n !== "nombre" && n !== "nombre y apellido" && n !== "apellido y nombre";
      });
      if (!rows.length) {
        const detectedHeaders = records[0] ? Object.keys(records[0]).filter(Boolean).join(", ") : "sin columnas detectadas";
        setImportError(`No se encontraron colaboradores en "${file.name}". Columnas detectadas: ${detectedHeaders}.`);
        return;
      }
      setData({ ...data, rows, fileName: file.name });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "No se pudo leer el archivo de inventario.");
    } finally {
      setImporting(false);
    }
  };
  const copyPrevious = async () => {
    if (Number(week) <= 1) return;
    const json = await fetchDashboardRecords({ store, month, week: String(Number(week) - 1) });
    const previous = json.records.find((r) => r.section === "personas");
    if (previous) setData({ ...blankPeople(), ...(JSON.parse(previous.data) as PeopleData) });
  };
  const active = data.rows.filter((r) => normalizeText(r.status) !== "baja");
  const staff = active.filter((r) => normalizeText(r.role).includes("staff"));
  return <>
    <section className="section-head"><p className="eyebrow">PERSONAS</p><h2>Inventario de personal</h2></section>
    <section className="panel people-panel">
      <div className="people-actions"><UploadButton disabled={importing} text={importing ? "Procesando…" : "Subir Excel de inventario de personal"} onFile={upload} />{Number(week) > 1 && <button className="copy-week" onClick={() => void copyPrevious()}>Copiar semana anterior</button>}</div>
      {importError && <p className="loaded-file" style={{ color: "#b91c1c", fontWeight: 600 }}>{importError}</p>}
      {data.fileName && <p className="loaded-file">Último archivo: {data.fileName}</p>}
      <div className="entry-stats"><div><span>Dotación total</span><strong>{num(active.length)}</strong></div><div><span>Staff</span><strong>{num(staff.length)}</strong></div><div><span>Staff + estructura gerencial</span><strong>{num(active.length)}</strong></div><div><span>Vacantes a cubrir</span><input className="mini-input" type="number" value={data.vacancies || ""} onChange={(e) => setData({ ...data, vacancies: Number(e.target.value) })} /></div></div>
      <DetailRows headers={["Nombre", "Puesto", "Estado"]} empty="Todavía no hay inventario cargado.">{data.rows.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.role}</td><td>{r.status}</td></tr>)}</DetailRows>
      <SaveButton onClick={onSave} saving={saving} />
    </section>
  </>;
}

function MaintenanceSection({ data, setData, onSave, saving, store, month, week }: { data: MaintenanceData; setData: (d: MaintenanceData) => void; onSave: () => void; saving: boolean; store: StoreKey; month: string; week: string }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const upload = async (file: File) => {
    setUploading(true);
    setUploadError("");
    try {
      const res = await uploadPdfReport(file, `${store}/${month}/semana-${week}/mantenimiento`);
      if (res.error || !res.path) {
        setUploadError(`No se pudo subir el PDF a Storage (${res.error || "error desconocido"}). Verificá que el bucket "reportes-pdf" esté creado en Supabase.`);
        return;
      }
      setData({ fileName: file.name, filePath: res.path });
    } finally {
      setUploading(false);
    }
  };
  return <>
    <section className="section-head"><p className="eyebrow">MANTENIMIENTO</p><h2>Trabajos realizados · Semana {week}</h2></section>
    <section className="panel simple-section"><p>Subí el reporte en PDF con los trabajos realizados durante la semana.</p><label className={`upload-report ${uploading ? "disabled" : ""}`}><Upload size={16}/>{uploading ? "Subiendo PDF…" : "Subir reporte PDF"}<input type="file" accept="application/pdf,.pdf" disabled={uploading} onChange={(e) => { const f=e.target.files?.[0]; if(f) void upload(f); e.currentTarget.value = ""; }} /></label>{uploadError && <p className="loaded-file" style={{ color: "#b91c1c", fontWeight: 600 }}>{uploadError}</p>}{data.fileName && <div className="audit-file"><FileSpreadsheet size={24}/><div><strong>{data.fileName}</strong>{(data.filePath || data.fileData) && <a href="#abrir-pdf" onClick={(e) => { e.preventDefault(); void openPdfResource({ path: data.filePath, dataUrl: data.fileData, fileName: data.fileName || "mantenimiento.pdf" }); }}>Abrir PDF</a>}</div></div>}<SaveButton onClick={onSave} saving={saving}/></section>
  </>;
}

function OperationSection({
  data,
  setData,
  monthlyRecords,
  store,
  month,
  week,
  onSave,
  saving,
}: {
  data: OperationData;
  setData: (d: OperationData) => void;
  monthlyRecords: SavedRecord[];
  store: StoreKey;
  month: string;
  week: string;
  onSave: () => void;
  saving: boolean;
}) {
  const [processing, setProcessing] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const monthAudits = monthlyRecords
    .filter((record) => record.section === "operacion")
    .map((record) => ({ week: record.week, ...(JSON.parse(record.data) as OperationData) }))
    .filter((audit) => audit.auditFileName || audit.auditDate)
    .sort((a, b) => Number(a.week) - Number(b.week));
  const upload = async (file: File) => {
    setProcessing(true);
    setUploadError("");
    try {
      const storageRes = await uploadPdfReport(file, `${store}/${month}/semana-${week}/auditoria`);
      if (storageRes.error || !storageRes.path) {
        setUploadError(`No se pudo subir el PDF a Storage (${storageRes.error || "error desconocido"}). Verificá que el bucket "reportes-pdf" esté creado en Supabase.`);
        return;
      }
      let findings: string[] = [];
      try {
        findings = await extractAuditInsights(file);
      } catch {
        findings = [];
      }
      setData({
        ...data,
        auditFileName: file.name,
        auditFilePath: storageRes.path,
        auditFileData: undefined,
        auditFindings: findings,
        auditActions: [],
      });
    } finally {
      setProcessing(false);
    }
  };
  return (
    <>
      <section className="section-head">
        <p className="eyebrow">ESTÁNDARES OPERATIVOS</p>
        <h2>Auditoría de tienda</h2>
      </section>
      <section className="panel audit-panel">
        <div className="audit-upload-head">
          <div>
            <p className="eyebrow">CARGA DE AUDITORÍA</p>
            <h3>Resultado de la sucursal</h3>
            <p>
              Indicá la fecha auditada y subí el PDF enviado por el auditor.
            </p>
          </div>
          <div className="audit-controls">
            <label>
              <span>Fecha auditada</span>
              <input
                type="date"
                value={data.auditDate}
                onChange={(e) =>
                  setData({ ...data, auditDate: e.target.value })
                }
              />
            </label>
            <label>
              <span>Nota de auditoría (%)</span>
              <input type="number" min="0" max="100" step="0.1" value={data.auditScore || ""} onChange={(e) => setData({ ...data, auditScore: Number(e.target.value) })} />
            </label>
            <label
              className={`upload-report ${!data.auditDate ? "disabled" : ""}`}
            >
              <Upload size={16} />
              {processing ? "Procesando…" : "Subir PDF"}
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={!data.auditDate || processing}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          </div>
        </div>
        {uploadError && (
          <p className="loaded-file" style={{ color: "#b91c1c", fontWeight: 600 }}>{uploadError}</p>
        )}
        {data.auditFileName ? (
          <div className="audit-file">
            <FileSpreadsheet size={24} />
            <div>
              <strong>{data.auditFileName}</strong>
              <span>
                {data.auditScore ? `${data.auditScore.toFixed(1)}% · ${data.auditScore >= 85 ? "Aprobado" : "Desaprobado"}` : "PDF cargado · nota pendiente"}
              </span>
              {(data.auditFilePath || data.auditFileData) && (
                <a
                  href="#abrir-pdf"
                  onClick={(e) => {
                    e.preventDefault();
                    void openPdfResource({
                      path: data.auditFilePath,
                      dataUrl: data.auditFileData,
                      fileName: data.auditFileName || "auditoria.pdf",
                    });
                  }}
                >
                  Abrir PDF
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="detail-empty">
            Todavía no hay una auditoría cargada para esta semana.
          </div>
        )}
        <div className="audit-findings-editor">
          <h4>Cinco hallazgos prioritarios</h4>
          <p>El tablero los propone desde el PDF. Podés corregirlos antes de guardar.</p>
          {Array.from({ length: 5 }, (_, index) => (
            <label key={index}>
              <span>{index + 1}</span>
              <textarea
                value={data.auditFindings[index] || ""}
                placeholder={`Hallazgo prioritario ${index + 1}`}
                onChange={(event) => {
                  const next = [...data.auditFindings];
                  next[index] = event.target.value;
                  setData({ ...data, auditFindings: next });
                }}
              />
            </label>
          ))}
        </div>
        {monthAudits.length > 0 && (
          <div className="monthly-audit-files">
            <h4>Auditorías guardadas del mes</h4>
            {monthAudits.map((audit) => (
              <div key={`${audit.week}-${audit.auditDate}-${audit.auditFileName}`}>
                <span>Semana {audit.week} · {audit.auditDate ? displayDate(audit.auditDate) : "Sin fecha"}</span>
                <strong>{audit.auditScore > 0 ? `${audit.auditScore.toFixed(1)}%` : "Nota pendiente"}</strong>
                {(audit.auditFilePath || audit.auditFileData) && (
                  <a
                    href="#abrir-pdf"
                    onClick={(e) => {
                      e.preventDefault();
                      void openPdfResource({
                        path: audit.auditFilePath,
                        dataUrl: audit.auditFileData,
                        fileName: audit.auditFileName || "auditoria.pdf",
                      });
                    }}
                  >
                    Abrir PDF
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
        <SaveButton onClick={onSave} saving={saving} />
      </section>
    </>
  );
}

function Upcoming({ title }: { title: string }) {
  return (
    <section className="panel upcoming">
      <ClipboardCheck size={32} />
      <p className="eyebrow">PRÓXIMA ETAPA</p>
      <h2>{title}</h2>
      <p>
        Esta sección está identificada y será habilitada en el siguiente bloque
        de desarrollo.
      </p>
    </section>
  );
}
function CostCard({
  title,
  fields,
  data,
  set,
  extra,
  onDetail,
}: {
  title: string;
  fields: [keyof CostData, string][];
  data: CostData;
  set: (k: keyof CostData, v: string) => void;
  extra?: string;
  onDetail: () => void;
}) {
  return (
    <div className="panel cost-card">
      <Title over="INDICADOR" title={title} />
      {fields.map(([k, l]) => (
        <Field
          key={k}
          label={l}
          value={data[k] as any}
          set={(v) => set(k, v)}
          money={String(k).toLowerCase().includes("amount") || k === "expenses"}
        />
      ))}
      {extra && <p className="calculated">{extra}</p>}
      <button className="detail-button" onClick={onDetail}>
        Ver detalle <span>→</span>
      </button>
    </div>
  );
}
function Select({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: string[][];
}) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map(([v, l]) => (
          <option value={v} key={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}
function Kpi({ l, v, s }: { l: string; v: string; s: string }) {
  return (
    <article className="kpi">
      <span>{l}</span>
      <strong>{v}</strong>
      <small>{s}</small>
    </article>
  );
}
function Input({
  v,
  set,
  money: cash,
  suffix,
}: {
  v: number;
  set: (v: string) => void;
  money?: boolean;
  suffix?: string;
}) {
  const [focused, setFocused] = useState(false);
  const display =
    cash && !focused && v
      ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(v)
      : v || "";
  return (
    <td className="input">
      {cash && "$"}
      <input
        type={cash ? "text" : "number"}
        inputMode={cash ? "decimal" : undefined}
        value={display}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = cash
            ? e.target.value.replace(/\./g, "").replace(",", ".")
            : e.target.value;
          set(raw);
        }}
      />
      {suffix}
    </td>
  );
}
function Field({
  label,
  value,
  set,
  money: cash,
}: {
  label: string;
  value: number | string;
  set: (v: string) => void;
  money?: boolean;
}) {
  const numeric = typeof value === "number";
  const displayValue = numeric
    ? Number(value) === 0
      ? ""
      : String(value).replace(".", ",")
    : String(value ?? "");
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(displayValue);

  useEffect(() => {
    if (!focused) setDraft(displayValue);
  }, [displayValue, focused]);

  return (
    <label className="field">
      <span>{label}</span>
      <div>
        {cash && <b>$</b>}
        <input
          type="text"
          inputMode={numeric ? "decimal" : undefined}
          value={focused ? draft : displayValue}
          onFocus={() => {
            setFocused(true);
            setDraft(displayValue);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const raw = e.target.value;
            if (!numeric) {
              setDraft(raw);
              set(raw);
              return;
            }
            if (!/^\d*(?:[.,]\d*)?$/.test(raw)) return;
            setDraft(raw);
            set(raw === "" ? "" : raw.replace(",", "."));
          }}
        />
      </div>
    </label>
  );
}
function Title({ over, title }: { over: string; title: string }) {
  return (
    <div className="title">
      <div>
        <p className="eyebrow">{over}</p>
        <h3>{title}</h3>
      </div>
    </div>
  );
}
function Metric({ l, v }: { l: string; v: string }) {
  return (
    <div>
      <span>{l}</span>
      <strong>{v}</strong>
    </div>
  );
}
function SaveButton({
  onClick,
  saving,
}: {
  onClick: () => void;
  saving: boolean;
}) {
  return (
    <button className="save" onClick={onClick} disabled={saving}>
      {saving ? <Loader2 className="spin" size={17} /> : <Save size={17} />}{" "}
      {saving ? "Guardando" : "Guardar semana"}
    </button>
  );
}
