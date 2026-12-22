"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createProductPrice,
  deleteProductPrice,
  fetchProductPrices,
  updateProductPrice,
} from "@/lib/supabase-client";
import {
  calculateCost,
  consumptionGroup,
  dataLiveMoney,
  displayDate,
  loadPrices,
  money,
  normalizeText,
  num,
  readReport,
  recordValue,
  reportDateValue,
  reportNumber,
  returnGroup,
  returnStatus,
} from "@/lib/dashboard-helpers";
import type {
  ConsumptionEntry,
  CostData,
  CostDetailKey,
  DailyRow,
  DeliveryData,
  ExpenseEntry,
  Measure,
  ProductPrice,
  ReturnEntry,
  SeizureEntry,
  WasteEntry,
} from "@/types/dashboard";
import {
  CostCard,
  DetailIntro,
  DetailRows,
  EntryStats,
  Field,
  SaveButton,
  Title,
  UploadButton,
} from "./SharedControls";

export function CostsSection({
  data,
  setData,
  delivery,
  setDelivery,
  sales,
  salesRows,
  onSave,
  saving,
  canManagePrices = true,
}: {
  data: CostData;
  setData: (d: CostData) => void;
  delivery: DeliveryData;
  setDelivery: (d: DeliveryData) => void;
  sales: number;
  salesRows: DailyRow[];
  onSave: () => void;
  saving: boolean;
  canManagePrices?: boolean;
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
          {canManagePrices && (
            <button
              className={view === "prices" ? "active" : ""}
              onClick={() => {
                setView("prices");
                setDetail(null);
              }}
            >
              Precios de productos
            </button>
          )}
        </div>
      </section>
      {view === "prices" && canManagePrices ? (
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

export const pct = (amount: number, sales: number) =>
  `${sales ? ((amount / sales) * 100).toFixed(2) : "0.00"}%`;
export const groupBars = (rows: [string, number][]) =>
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
export function SummaryCostCard({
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


export function RangeFields({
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

export function WasteDetail({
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

export function ExpenseDetail({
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

export function ReturnsDetail({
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

export function SeizureDetail({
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


export function ConsumptionDetail({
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

export function PriceManager() {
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

