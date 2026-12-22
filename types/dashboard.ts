
export type StoreKey = "vc" | "vl" | "canitas";
export type StoreFilter = StoreKey | "all";
export type Section =
  | "resumen"
  | "ventas"
  | "rentabilidad"
  | "delivery"
  | "cliente"
  | "personas"
  | "operacion"
  | "mantenimiento";
export type DailyRow = {
  date: string;
  day: string;
  projectedSales: number;
  actualSales: number;
  projectedUnits: number;
  units: number;
  projectedOrders: number;
  orders: number;
};
export type ProjectionDay = {
  date: string;
  sales?: number;
  orders?: number;
  units?: number;
};
export type ConsumptionEntry = {
  date: string;
  product: string;
  units: number;
  unitPrice: number;
  amount: number;
  pricePending: boolean;
  group?: "empanadas" | "pizzas" | "bebidas" | "otros";
};
export type Measure = "unidades" | "gramos" | "kilos";
export type WasteEntry = {
  id: string;
  date: string;
  product: string;
  quantity: number;
  measure: Measure;
  unitCost: number;
  amount: number;
  pricePending: boolean;
};
export type ExpenseEntry = {
  id: string;
  date: string;
  concept: string;
  category: string;
  amount: number;
};
export type ReturnEntry = {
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
export type SeizureEntry = {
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
export type CostData = {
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
export type CostDetailKey =
  | "consumption"
  | "waste"
  | "expenses"
  | "returns"
  | "seizures";
export type Channel = {
  sales: number;
  orders: number;
  rating: number;
  vendorLate: number;
  inaccuracy: number;
  claimAmount: number;
  prepTime: number;
  bfr: number;
};
export type DeliveryData = {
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
export type DeliveryChannelKey = "mercadoPago" | "tePido" | "pedidosYa" | "rappi";
export type SavedRecord = {
  store: StoreKey;
  month: string;
  week: string;
  section: string;
  data: string;
  updatedAt: string;
};
export type RecordsResponse = { records: SavedRecord[] };
export type SaveResponse = { ok: boolean; updatedAt: string };
export type ProductPrice = {
  id: string;
  productName: string;
  priceType: "sale" | "cost";
  calculationType: "unit" | "yield";
  basePrice: number;
  presentationQuantity: number;
  updatedAt: string;
};
export type OperationData = {
  auditDate: string;
  auditScore: number;
  auditFileName: string;
  auditFilePath?: string;
  auditFileData?: string;
  auditFindings: string[];
  auditActions: string[];
};
export type ClientData = { googleRating: number; weeklyReviews: number };
export type PersonRow = { id: string; name: string; role: string; status: string };
export type PeopleData = { rows: PersonRow[]; vacancies: number; fileName: string };
export type MaintenanceData = { fileName: string; filePath?: string; fileData?: string };
export type SalesTotals = {
  projectedSales: number;
  actualSales: number;
  projectedUnits: number;
  units: number;
  projectedOrders: number;
  orders: number;
};
export type XlsxDateLib = {
  SSF: { parse_date_code: (value: number) => { y: number; m: number; d: number } | null };
};

