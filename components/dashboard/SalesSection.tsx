"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  dailyUnitsFromMatrix,
  dayNames,
  money,
  normalizeText,
  num,
  readReport,
  recordValue,
  reportDateValue,
  reportNumber,
} from "@/lib/dashboard-helpers";
import type { DailyRow, ProjectionDay } from "@/types/dashboard";
import { Input, Kpi, SaveButton, Title, UploadButton } from "./SharedControls";

export function SalesSection({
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

