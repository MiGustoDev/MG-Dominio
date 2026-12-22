"use client";

import {
  BarChart3,
  CircleDollarSign,
  ClipboardCheck,
  LayoutDashboard,
  ShoppingBag,
  Star,
  Users,
  Wrench,
} from "lucide-react";
import { fetchProductPrices, getPdfSignedUrl } from "@/lib/supabase-client";
import type {
  Channel,
  ClientData,
  CostData,
  DailyRow,
  DeliveryData,
  MaintenanceData,
  Measure,
  OperationData,
  PeopleData,
  ProductPrice,
  ProjectionDay,
  ReturnEntry,
  SavedRecord,
  Section,
  StoreKey,
  XlsxDateLib,
} from "@/types/dashboard";

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "/operaciones/tiendaspropias";

export const stores: Record<StoreKey, { name: string; supervisor: string }> = {
  vc: { name: "Villa Crespo", supervisor: "Sasha Alfini" },
  vl: { name: "Vicente López", supervisor: "Martín Sastre" },
  canitas: { name: "Cañitas", supervisor: "Selene Hernández" },
};

export type UserAccess = {
  role: "admin" | "supervisor";
  fullName: string;
  roleLabel: string;
  assignedStore: StoreKey | null;
  canManagePrices: boolean;
};

const USER_DIRECTORY: Record<string, UserAccess> = {
  "admin@migusto.com.ar": {
    role: "admin",
    fullName: "Administrador",
    roleLabel: "Administración",
    assignedStore: null,
    canManagePrices: true,
  },
  "mariasalazar@migusto.com.ar": {
    role: "admin",
    fullName: "María Salazar",
    roleLabel: "Dirección de Operaciones",
    assignedStore: null,
    canManagePrices: true,
  },
  "lidyatello@migusto.com.ar": {
    role: "admin",
    fullName: "Lidya Tello",
    roleLabel: "Coordinación de Operaciones",
    assignedStore: null,
    canManagePrices: true,
  },
  "sashaalfini@migusto.com.ar": {
    role: "supervisor",
    fullName: "Sasha Alfini",
    roleLabel: "Supervisión · Villa Crespo",
    assignedStore: "vc",
    canManagePrices: false,
  },
  "martinsastre@migusto.com.ar": {
    role: "supervisor",
    fullName: "Martín Sastre",
    roleLabel: "Supervisión · Vicente López",
    assignedStore: "vl",
    canManagePrices: false,
  },
  "selenehernandez@migusto.com.ar": {
    role: "supervisor",
    fullName: "Selene Hernández",
    roleLabel: "Supervisión · Cañitas",
    assignedStore: "canitas",
    canManagePrices: false,
  },
};

export function resolveUserAccess(
  email?: string | null,
  metadata?: Record<string, unknown>,
): UserAccess {
  const normalized = String(email || "").trim().toLowerCase();
  const known = USER_DIRECTORY[normalized];
  if (known) {
    return {
      ...known,
      fullName: String(metadata?.full_name || known.fullName),
      roleLabel: String(metadata?.role_label || known.roleLabel),
    };
  }
  const metaStore = metadata?.store;
  const assignedStore: StoreKey | null =
    metaStore === "vc" || metaStore === "vl" || metaStore === "canitas"
      ? metaStore
      : null;
  const isAdmin = metadata?.role === "admin";
  return {
    role: isAdmin ? "admin" : "supervisor",
    fullName: String(metadata?.full_name || normalized.split("@")[0] || "Usuario"),
    roleLabel: String(
      metadata?.role_label ||
        (assignedStore ? `Supervisión · ${stores[assignedStore].name}` : "Sesión activa"),
    ),
    assignedStore: isAdmin ? null : assignedStore,
    canManagePrices: isAdmin,
  };
}
export const nav: [Section, string, typeof LayoutDashboard][] = [
  ["resumen", "Resumen", LayoutDashboard],
  ["ventas", "Ventas", BarChart3],
  ["rentabilidad", "Rentabilidad y costos", CircleDollarSign],
  ["delivery", "Gestión de delivery", ShoppingBag],
  ["cliente", "Cliente", Star],
  ["personas", "Personas", Users],
  ["operacion", "Estándares y desarrollo operativo", ClipboardCheck],
  ["mantenimiento", "Mantenimiento", Wrench],
];
export const dayNames = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

export const currentDashboardMonth = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return year && month ? `${year}-${month}` : new Date().toISOString().slice(0, 7);
};

export const blankSales = (month = currentDashboardMonth(), week = "1"): DailyRow[] => {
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
export const normalizeSales = (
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
export const applyProjection = (rows: DailyRow[], history: ProjectionDay[]) => {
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
export const cleanSyntheticUnitProjection = (history: ProjectionDay[]) => {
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
export const monthlySalesRows = (
  records: SavedRecord[],
  month: string,
  projectionHistory: ProjectionDay[] = [],
) => {
  const byDate = new Map<string, { row: DailyRow; updatedAt: string }>();
  records
    .filter((record) => record.section === "ventas")
    .forEach((record) => {
      const rows = safeJsonParse<DailyRow[]>(record.data, []);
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
export const blankCosts = (): CostData => ({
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
export const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
export const consumptionGroup = (product: string, category = "") => {
  const name = normalizeText(product);
  const context = normalizeText(category);
  if (name.includes("matambre a la pizza")) return "empanadas" as const;
  if (/coca|sprite|agua|cerveza|gaseosa|fanta|schweppes/.test(name) || context.includes("bebida")) return "bebidas" as const;
  if (name.includes("muzza indi") || name.includes("muzzarella") || name.includes("jamon con morron") || context.includes("pizzas indi") || context.includes("pizzas al molde") || context.includes("family al molde")) return "pizzas" as const;
  return "empanadas" as const;
};
export const returnStatus = (value: unknown): ReturnEntry["status"] => {
  const status = normalizeText(String(value || ""));
  if (status.includes("aprob")) return "Aprobado";
  if (status.includes("rechaz")) return "Rechazado";
  return "Pendiente";
};
export const returnGroup = (product: string, concept = "") => {
  const category = String(concept).match(/\(([^()]+?)\s*->/i)?.[1]?.trim();
  if (category) return category;
  const name = normalizeText(product);
  if (/salsa|dip/.test(name)) return "Salsas";
  if (/pizza|muzza|muzzarella|fugazza|napolitana|jamon con morron/.test(name)) return "Pizzas";
  if (/coca|sprite|agua|cerveza|gaseosa|fanta|schweppes/.test(name)) return "Bebidas";
  return "Empanadas";
};
export const reportNumber = (value: unknown) => {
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
export const channel = (): Channel => ({
  sales: 0,
  orders: 0,
  rating: 0,
  vendorLate: 0,
  inaccuracy: 0,
  claimAmount: 0,
  prepTime: 0,
  bfr: 0,
});
export const blankDelivery = (): DeliveryData => ({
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
export const normalizeDelivery = (value: Partial<DeliveryData> = {}): DeliveryData => ({
  storeTotalSales: Number(value.storeTotalSales) || 0,
  mercadoPago: { ...channel(), ...(value.mercadoPago || {}) },
  pedidosYa: { ...channel(), ...(value.pedidosYa || {}) },
  rappi: { ...channel(), ...(value.rappi || {}) },
  tePido: { ...blankDelivery().tePido, ...(value.tePido || {}) },
});
export const isClosedDeliveryWeek = (value: DeliveryData) => {
  if (value.storeTotalSales > 0) return true;
  return (["pedidosYa", "rappi", "mercadoPago", "tePido"] as const).some((key) => {
    const item = value[key];
    return item.sales > 0 || item.orders > 0 || item.vendorLate !== 0 ||
      item.inaccuracy !== 0 || item.bfr !== 0 || item.claimAmount > 0;
  });
};
export const isLoadedChannel = (item: Channel) =>
  item.sales > 0 || item.orders > 0 || item.rating !== 0 ||
  item.vendorLate !== 0 || item.inaccuracy !== 0 || item.bfr !== 0 || item.claimAmount > 0;
export const isClosedWeekRecord = (record: Pick<SavedRecord, "month" | "week">) => {
  const [year, monthNumber] = record.month.split("-").map(Number);
  const closeDate = new Date(Date.UTC(year, monthNumber - 1, Number(record.week) * 7 + 1));
  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  return closeDate <= today;
};
export const money = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n || 0);
export const num = (n: number) =>
  new Intl.NumberFormat("es-AR").format(Math.max(0, Number(n) || 0));
export const externalKpiStatus = (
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
export const blankOperation = (): OperationData => ({
  auditDate: "",
  auditScore: 0,
  auditFileName: "",
  auditFindings: [],
  auditActions: [],
});
export const blankClient = (): ClientData => ({ googleRating: 0, weeklyReviews: 0 });
export const blankPeople = (): PeopleData => ({ rows: [], vacancies: 0, fileName: "" });
export const blankMaintenance = (): MaintenanceData => ({ fileName: "" });
export const displayDate = (date: string) =>
  date ? new Date(`${date}T12:00:00`).toLocaleDateString("es-AR") : "—";
export const dataLiveMoney = (value: unknown) => {
  const amount = reportNumber(value);
  return typeof value === "number" && amount > 0 && amount < 1000
    ? amount * 1000
    : amount;
};


export const recordValue = (record: Record<string, unknown>, names: string[]) => {
  const entries = Object.entries(record);
  for (const name of names) {
    const normalizedName = normalizeText(name);
    const match = entries.find(([key]) => normalizeText(key) === normalizedName);
    if (match) return match[1];
  }
  return undefined;
};

export const dailyUnitsFromMatrix = (matrix: unknown[][]) => {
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
export const reportDateValue = (value: unknown, XLSX: XlsxDateLib) => {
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
export async function readReport(file: File) {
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
export async function loadPrices() {
  try {
    const json = await fetchProductPrices();
    return (json.prices || []) as ProductPrice[];
  } catch {
    return [];
  }
}
export function calculateCost(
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
  return {
    unitCost: unit,
    amount: unit * (measure === "kilos" ? quantity * 1000 : quantity),
    pending: false,
  };
}

export const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function openPdfDataUrl(dataUrl: string, fileName = "documento.pdf") {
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

export async function openPdfResource({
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


export async function extractAuditInsights(file: File) {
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

