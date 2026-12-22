"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { getPdfSignedUrl } from "@/lib/supabase-client";
import {
  cleanSyntheticUnitProjection,
  displayDate,
  externalKpiStatus,
  extractAuditInsights,
  isClosedDeliveryWeek,
  isClosedWeekRecord,
  isLoadedChannel,
  money,
  monthlySalesRows,
  normalizeDelivery,
  num,
  openPdfResource,
  safeJsonParse,
  stores,
} from "@/lib/dashboard-helpers";
import type {
  ClientData,
  CostData,
  DeliveryData,
  OperationData,
  ProjectionDay,
  SalesTotals,
  SavedRecord,
  Section,
  StoreKey,
} from "@/types/dashboard";
import { Kpi, Title } from "./SharedControls";

export function ConsolidatedOverview({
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
      ? safeJsonParse<ProjectionDay[]>(projectionRecord.data, [])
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
      .map((r) => Number(safeJsonParse<Partial<OperationData>>(r.data, {}).auditScore) || 0)
      .filter((score) => score > 0);
    const deliveryRows = records
      .filter((r) => r.store === key && r.section === "delivery" && isClosedWeekRecord(r))
      .map((r) => normalizeDelivery(safeJsonParse<Partial<DeliveryData>>(r.data, {})))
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

export function ComparisonLine({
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

export function ExternalKpiCard({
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

export function RatingCard({ name, rating }: { name: string; rating: number }) {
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

export function AuditSummary({ audit }: { audit?: OperationData & { week: string } }) {
  const stored = (audit?.auditFindings || []).filter(Boolean).slice(0, 5);
  const [extracted, setExtracted] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  useEffect(() => {
    if ((!audit?.auditFilePath && !audit?.auditFileData) || stored.length > 0) return;
    let active = true;
    void (async () => {
      if (active) setAnalyzing(true);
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
        if (active) setExtracted(items);
      } catch {
        // Ignora errores de extraccion automatica en PDFs escaneados
      } finally {
        if (active) setAnalyzing(false);
      }
    })();
    return () => { active = false; };
  }, [audit?.auditFilePath, audit?.auditFileData, audit?.auditFileName, stored.length]);

  const findings = stored.length > 0 ? stored : extracted;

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

export function ExternalKpiRow({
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

export function Overview({
  monthlyRecords,
  month,
  ticket,
  onOpen,
}: {
  totals: SalesTotals;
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
    ? safeJsonParse<ProjectionDay[]>(projectionRecord.data, [])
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
    .map((record) => normalizeDelivery(safeJsonParse<Partial<DeliveryData>>(record.data, {})))
    .filter(isClosedDeliveryWeek);
  const monthlyAudits = monthlyRecords
    .filter((record) => record.section === "operacion")
    .map((record) => ({ week: record.week, ...safeJsonParse<Partial<OperationData>>(record.data, {}) } as OperationData & { week: string }))
    .filter((audit) => Number(audit.auditScore) > 0 || Boolean(audit.auditFileData) || Boolean(audit.auditFilePath) || Boolean(audit.auditDate))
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
    .map((record) => Number(safeJsonParse<Partial<ClientData>>(record.data, {}).googleRating) || 0);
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

