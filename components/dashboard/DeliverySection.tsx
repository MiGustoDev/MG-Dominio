"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import {
  money,
  normalizeText,
  num,
  readReport,
  recordValue,
  reportNumber,
} from "@/lib/dashboard-helpers";
import type {
  Channel,
  DeliveryChannelKey,
  DeliveryData,
} from "@/types/dashboard";
import { Field, Metric, SaveButton, Title, UploadButton } from "./SharedControls";

export function DeliverySection({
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

