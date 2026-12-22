import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  applyProjection,
  calculateCost,
  dailyUnitsFromMatrix,
  dataLiveMoney,
  monthlySalesRows,
  readReport,
  reportDateValue,
  reportNumber,
  resolveUserAccess,
} from "@/lib/dashboard-helpers";
import type { ProductPrice, SavedRecord } from "@/types/dashboard";

function createXlsxFile(
  sheets: Array<{ name: string; rows: unknown[][] }>,
  fileName = "reporte.xlsx",
): File {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }
  const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const file = new File([buffer], fileName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  // Ensure arrayBuffer works consistently across jsdom/node File implementations
  if (typeof file.arrayBuffer !== "function") {
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => buffer,
    });
  }
  return file;
}

describe("reportNumber & dataLiveMoney", () => {
  it("parses Argentine and US formatted numbers correctly", () => {
    expect(reportNumber("1.234,56")).toBe(1234.56);
    expect(reportNumber("$ 14.821,00")).toBe(14821);
    expect(reportNumber("1,234.50")).toBe(1234.5);
    expect(reportNumber("250,5")).toBe(250.5);
    expect(reportNumber(42)).toBe(42);
    expect(reportNumber("")).toBe(0);
  });

  it("scales numeric Data Live amounts under 1000 by 1000 and preserves strings", () => {
    expect(dataLiveMoney(15.5)).toBe(15500);
    expect(dataLiveMoney("15.000,50")).toBe(15000.5);
    expect(dataLiveMoney("-15.000,50")).toBe(-15000.5);
    expect(dataLiveMoney(3200)).toBe(3200);
  });
});

describe("reportDateValue", () => {
  it("parses DD/MM/YYYY, ISO, and Excel serial dates", () => {
    expect(reportDateValue("07/10/2026", XLSX)).toBe("2026-10-07");
    expect(reportDateValue("2026-12-01", XLSX)).toBe("2026-12-01");
    expect(reportDateValue(46357, XLSX)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(reportDateValue("", XLSX)).toBe("");
  });
});

describe("dailyUnitsFromMatrix", () => {
  it("picks the grand total row over intermediate subtotals", () => {
    const matrix: unknown[][] = [
      ["Reporte de Unidades"],
      ["Producto", "01/12", "02/12", "03/12", "04/12", "05/12", "06/12", "07/12", "Total"],
      ["Empanada Carne", 100, 120, 110, 130, 140, 200, 180, 980],
      ["Total Empanadas", 500, 600, 550, 650, 700, 900, 800, 4700],
      ["Total General", 1000, 1100, 1050, 1200, 1300, 1600, 1500, 8750],
    ];
    const result = dailyUnitsFromMatrix(matrix);
    expect(result.values).toEqual([1000, 1100, 1050, 1200, 1300, 1600, 1500]);
  });
});

describe("calculateCost", () => {
  const prices: ProductPrice[] = [
    {
      id: "cost::empanada carne",
      productName: "Empanada Carne",
      priceType: "cost",
      calculationType: "unit",
      basePrice: 450,
      presentationQuantity: 1,
      updatedAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "cost::queso barra",
      productName: "Queso Barra",
      priceType: "cost",
      calculationType: "yield",
      basePrice: 20000,
      presentationQuantity: 4000,
      updatedAt: "2026-12-01T00:00:00Z",
    },
  ];

  it("calculates unit and yield costs and marks missing products as pending", () => {
    expect(calculateCost("Empanada Carne", 10, "unidades", prices)).toEqual({
      unitCost: 450,
      amount: 4500,
      pending: false,
    });
    expect(calculateCost("Queso Barra", 500, "gramos", prices)).toEqual({
      unitCost: 5,
      amount: 2500,
      pending: false,
    });
    expect(calculateCost("Queso Barra", 2, "kilos", prices)).toEqual({
      unitCost: 5,
      amount: 10000,
      pending: false,
    });
    expect(calculateCost("Producto Inexistente", 3, "unidades", prices)).toEqual({
      unitCost: 0,
      amount: 0,
      pending: true,
    });
  });
});

describe("monthlySalesRows & applyProjection", () => {
  it("deduplicates overlapping dates using the latest updatedAt and preserves saved projections", () => {
    const records: SavedRecord[] = [
      {
        store: "canitas",
        month: "2026-12",
        week: "1",
        section: "ventas",
        updatedAt: "2026-12-08T10:00:00Z",
        data: JSON.stringify([
          {
            date: "2026-12-01",
            day: "Martes",
            projectedSales: 100000,
            actualSales: 90000,
            projectedUnits: 100,
            units: 95,
            projectedOrders: 30,
            orders: 28,
          },
          {
            date: "2026-12-08",
            day: "Martes",
            projectedSales: 0,
            actualSales: 50000,
            projectedUnits: 0,
            units: 50,
            projectedOrders: 0,
            orders: 15,
          },
        ]),
      },
      {
        store: "canitas",
        month: "2026-12",
        week: "2",
        section: "ventas",
        updatedAt: "2026-12-15T10:00:00Z",
        data: JSON.stringify([
          {
            date: "2026-12-08",
            day: "Martes",
            projectedSales: 120000,
            actualSales: 130000,
            projectedUnits: 110,
            units: 120,
            projectedOrders: 40,
            orders: 42,
          },
        ]),
      },
    ];

    const rows = monthlySalesRows(records, "2026-12");
    expect(rows).toHaveLength(2);
    expect(rows[1].actualSales).toBe(130000);

    const projected = applyProjection(rows, [
      { date: "2026-11-03", sales: 999999, orders: 99, units: 999 },
    ]);
    // Saved projections (> 0) must not be overwritten by history
    expect(projected[0].projectedSales).toBe(100000);
    expect(projected[1].projectedSales).toBe(120000);
  });
});

describe("readReport (multi-sheet HR Excel & HTML table)", () => {
  it("detects the staff sheet in a multi-sheet workbook with cover sheet", async () => {
    const file = createXlsxFile(
      [
        {
          name: "Resumen",
          rows: [
            ["Mi Gusto - Cañitas"],
            ["Reporte mensual generado automáticamente"],
          ],
        },
        {
          name: "Dotacion",
          rows: [
            ["Listado de Personal - Diciembre"],
            [],
            ["Apellido", "Nombre", "Puesto", "Estado"],
            ["Pérez", "Juan", "Staff", "Activo"],
            ["Gómez", "Lucía", "Encargada", "Activo"],
            ["López", "Carlos", "Staff", "Baja"],
          ],
        },
      ],
      "INVENTARIO PERSONAL CAÑITAS.xlsx",
    );

    const { records } = await readReport(file);
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({
      Apellido: "Pérez",
      Nombre: "Juan",
      Puesto: "Staff",
      Estado: "Activo",
    });
  });

  it("parses HTML-formatted .xls exports from Data Live", async () => {
    const html = `
      <html><body><table>
        <tr><td>Reporte de Gastos</td></tr>
        <tr><th>Fecha</th><th>Tipo Gasto</th><th>Concepto</th><th>Importe</th></tr>
        <tr><td>01/12/2026</td><td>Limpieza</td><td>Lavandina</td><td>-4.500,00</td></tr>
      </table></body></html>
    `;
    const buffer = new TextEncoder().encode(html).buffer;
    const file = new File([buffer], "gastos.xls", { type: "application/vnd.ms-excel" });
    if (typeof file.arrayBuffer !== "function") {
      Object.defineProperty(file, "arrayBuffer", {
        value: async () => buffer,
      });
    }

    const { records } = await readReport(file);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      Fecha: "01/12/2026",
      "Tipo Gasto": "Limpieza",
      Concepto: "Lavandina",
      Importe: "-4.500,00",
    });
  });
});

describe("resolveUserAccess (roles y tiendas)", () => {
  it("grants full admin access to admin, Maria Salazar, and Lidya Tello", () => {
    expect(resolveUserAccess("admin@migusto.com.ar")).toEqual({
      role: "admin",
      fullName: "Administrador",
      roleLabel: "Administración",
      assignedStore: null,
      canManagePrices: true,
    });
    expect(resolveUserAccess("mariasalazar@migusto.com.ar").role).toBe("admin");
    expect(resolveUserAccess("lidyatello@migusto.com.ar").canManagePrices).toBe(true);
  });

  it("restricts each supervisor to their assigned store and disables price editing", () => {
    expect(resolveUserAccess("sashaalfini@migusto.com.ar")).toMatchObject({
      role: "supervisor",
      fullName: "Sasha Alfini",
      assignedStore: "vc",
      canManagePrices: false,
    });
    expect(resolveUserAccess("martinsastre@migusto.com.ar")).toMatchObject({
      role: "supervisor",
      assignedStore: "vl",
      canManagePrices: false,
    });
    expect(resolveUserAccess("selenehernandez@migusto.com.ar")).toMatchObject({
      role: "supervisor",
      assignedStore: "canitas",
      canManagePrices: false,
    });
  });
});
