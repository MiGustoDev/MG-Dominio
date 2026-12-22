"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Loader2, LogOut } from "lucide-react";
import {
  fetchDashboardRecords,
  getAuthSession,
  onAuthSessionChange,
  saveDashboardRecord,
  signOutUser,
} from "@/lib/supabase-client";
import {
  applyProjection,
  BASE_PATH,
  blankClient,
  blankCosts,
  blankDelivery,
  blankMaintenance,
  blankOperation,
  blankPeople,
  blankSales,
  cleanSyntheticUnitProjection,
  currentDashboardMonth,
  nav,
  normalizeDelivery,
  normalizeSales,
  resolveUserAccess,
  returnGroup,
  returnStatus,
  safeJsonParse,
  stores,
} from "@/lib/dashboard-helpers";
import type {
  ClientData,
  CostData,
  DailyRow,
  DeliveryData,
  ExpenseEntry,
  MaintenanceData,
  OperationData,
  PeopleData,
  ProjectionDay,
  ReturnEntry,
  SavedRecord,
  Section,
  StoreFilter,
  StoreKey,
} from "@/types/dashboard";
import { ConsolidatedOverview, Overview } from "@/components/dashboard/OverviewSection";
import { SalesSection } from "@/components/dashboard/SalesSection";
import { CostsSection } from "@/components/dashboard/CostsSection";
import { DeliverySection } from "@/components/dashboard/DeliverySection";
import {
  ClientSection,
  MaintenanceSection,
  OperationSection,
  PeopleSection,
} from "@/components/dashboard/OperationsSections";
import { LoginScreen, Select, Upcoming } from "@/components/dashboard/SharedControls";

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
  const [monthly, setMonthly] = useState<SavedRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [sectionUpdatedAt, setSectionUpdatedAt] = useState<Record<string, string>>({});
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const userAccess = useMemo(
    () => resolveUserAccess(session?.user?.email, session?.user?.user_metadata),
    [session],
  );
  const effectiveStore: StoreFilter =
    userAccess.role === "supervisor" && userAccess.assignedStore
      ? userAccess.assignedStore
      : store;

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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (effectiveStore === "all") {
        const payloads = await Promise.all(
          (Object.keys(stores) as StoreKey[]).map((key) =>
            fetchDashboardRecords({ store: key, month }),
          ),
        );
        setMonthly(payloads.flatMap((payload) => (payload.records || []) as SavedRecord[]));
        setSales(blankSales(month, week));
        setCosts(blankCosts());
        setDelivery(blankDelivery());
        setOperation(blankOperation());
        setClient(blankClient());
        setPeople(blankPeople());
        setMaintenance(blankMaintenance());
        setUpdatedAt("");
        setSectionUpdatedAt({});
        setSection("resumen");
        return;
      }
      const [weekJson, monthJson] = await Promise.all([
        fetchDashboardRecords({ store: effectiveStore, month, week }),
        fetchDashboardRecords({ store: effectiveStore, month }),
      ]);
      let nextSales = blankSales(month, week);
      setCosts(blankCosts());
      setDelivery(blankDelivery());
      setOperation(blankOperation());
      setClient(blankClient());
      setPeople(blankPeople());
      setMaintenance(blankMaintenance());
      const nextSectionUpdatedAt: Record<string, string> = {};
      for (const r of weekJson.records || []) {
        const data = safeJsonParse<Record<string, unknown>>(r.data, {});
        if (r.section === "ventas") nextSales = normalizeSales(data, month, week);
        if (r.section === "rentabilidad") {
          const dates = blankSales(month, week).map((day) => day.date);
          const weekStart = dates[0];
          const weekEnd = dates.at(-1) || weekStart;
          const rawExpenseEntries = Array.isArray(data.expenseEntries) ? (data.expenseEntries as ExpenseEntry[]) : [];
          const expenseEntries = rawExpenseEntries.filter(
            (entry: ExpenseEntry) => entry.date >= weekStart && entry.date <= weekEnd,
          );
          const rawReturns = Array.isArray(data.returnEntries) ? (data.returnEntries as Partial<ReturnEntry>[]) : [];
          setCosts({
            ...blankCosts(),
            ...(data as Partial<CostData>),
            expenses: Math.max(0, expenseEntries.reduce((sum: number, entry: ExpenseEntry) => sum + (Number(entry.amount) || 0), 0)),
            internalEntries: Array.isArray(data.internalEntries) ? (data.internalEntries as CostData["internalEntries"]) : [],
            wasteEntries: Array.isArray(data.wasteEntries) ? (data.wasteEntries as CostData["wasteEntries"]) : [],
            expenseEntries,
            returnEntries: rawReturns.map((entry: Partial<ReturnEntry>) => ({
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
            seizureEntries: Array.isArray(data.seizureEntries) ? (data.seizureEntries as CostData["seizureEntries"]) : [],
          });
        }
        if (r.section === "delivery")
          setDelivery(normalizeDelivery(data as Partial<DeliveryData>));
        if (r.section === "operacion")
          setOperation({
            ...blankOperation(),
            ...(data as Partial<OperationData>),
            auditFindings: Array.isArray(data.auditFindings) ? (data.auditFindings as string[]) : [],
            auditActions: Array.isArray(data.auditActions) ? (data.auditActions as string[]) : [],
          });
        if (r.section === "cliente") setClient({ ...blankClient(), ...(data as Partial<ClientData>) });
        if (r.section === "personas") setPeople({ ...blankPeople(), ...(data as Partial<PeopleData>), rows: Array.isArray(data.rows) ? (data.rows as PeopleData["rows"]) : [] });
        if (r.section === "mantenimiento") setMaintenance({ ...blankMaintenance(), ...(data as Partial<MaintenanceData>) });
        setUpdatedAt(r.updatedAt);
        if (r.updatedAt) nextSectionUpdatedAt[r.section] = r.updatedAt;
      }
      setSectionUpdatedAt(nextSectionUpdatedAt);
      const projectionRecord = (monthJson.records || []).find(
        (r) => r.section === "proyeccion",
      );
      const history = cleanSyntheticUnitProjection(projectionRecord
        ? safeJsonParse<ProjectionDay[]>(projectionRecord.data, [])
        : []);
      setProjectionHistory(history);
      setSales(applyProjection(nextSales, history));
      setMonthly((monthJson.records || []) as SavedRecord[]);
    } finally {
      setLoading(false);
    }
  }, [effectiveStore, month, week]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadData();
    });
    return () => {
      active = false;
    };
  }, [session, loadData]);
  async function saveProjection(history: ProjectionDay[]) {
    if (effectiveStore === "all") return;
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
      store: effectiveStore,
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
    if (effectiveStore === "all") return;
    setSaving(true);
    setSaveError("");
    try {
      const json = await saveDashboardRecord({
        store: effectiveStore,
        month,
        week,
        section: sectionName,
        data,
        expectedUpdatedAt: sectionUpdatedAt[sectionName],
      });
      if (!json.ok) {
        setSaveError(
          json.conflict
            ? "Otro usuario actualizó esta sección recién. Cambiá de semana o recargá antes de guardar para no pisar sus cambios."
            : "No se pudo guardar en la base de datos. Si adjuntaste un PDF muy pesado, probá con uno más liviano.",
        );
        return;
      }
      setUpdatedAt(json.updatedAt);
      await loadData();
    } finally {
      setSaving(false);
    }
  }
  async function saveCostsAndDelivery() {
    if (effectiveStore === "all") return;
    setSaving(true);
    setSaveError("");
    try {
      const [costsRes, deliveryRes] = await Promise.all([
        saveDashboardRecord({
          store: effectiveStore,
          month,
          week,
          section: "rentabilidad",
          data: costs,
          expectedUpdatedAt: sectionUpdatedAt.rentabilidad,
        }),
        saveDashboardRecord({
          store: effectiveStore,
          month,
          week,
          section: "delivery",
          data: delivery,
          expectedUpdatedAt: sectionUpdatedAt.delivery,
        }),
      ]);
      if (!costsRes.ok || !deliveryRes.ok) {
        setSaveError(
          costsRes.conflict || deliveryRes.conflict
            ? "Otro usuario actualizó rentabilidad o delivery recién. Recargá antes de guardar para no pisar sus cambios."
            : "No se pudo guardar en la base de datos. Revisá tu conexión e intentá nuevamente.",
        );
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
              onClick={() => setSection(effectiveStore === "all" ? "resumen" : key)}
              disabled={effectiveStore === "all" && key !== "resumen"}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <footer>
          <small>{userAccess.roleLabel}</small>
          <strong>{userAccess.fullName}</strong>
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
              {effectiveStore === "all"
                ? "Consolidado · 3 tiendas"
                : section === "resumen"
                  ? `Resumen · ${stores[effectiveStore].name}`
                  : stores[effectiveStore].name}
            </h1>
            <p>
              {effectiveStore === "all"
                ? "Villa Crespo · Vicente López · Cañitas"
                : `Supervisión · ${stores[effectiveStore].supervisor}`}
            </p>
          </div>
          <div className="controls">
            <Select
              label="Tienda"
              value={effectiveStore}
              set={(v) => {
                if (userAccess.role === "supervisor" && userAccess.assignedStore) return;
                setStore(v as StoreFilter);
              }}
              options={
                userAccess.role === "supervisor" && userAccess.assignedStore
                  ? [[userAccess.assignedStore, stores[userAccess.assignedStore].name]]
                  : [
                      ["all", "Consolidado · 3 tiendas"],
                      ["vc", "Villa Crespo"],
                      ["vl", "Vicente López"],
                      ["canitas", "Cañitas"],
                    ]
              }
            />
            <label className="select">
              <span>Mes</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </label>
            {effectiveStore !== "all" && section !== "resumen" && (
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
          {section === "resumen" && effectiveStore === "all" && (
            <ConsolidatedOverview records={monthly} month={month} />
          )}
          {section === "resumen" && effectiveStore !== "all" && (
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
          {effectiveStore !== "all" && section === "ventas" && (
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
          {effectiveStore !== "all" && section === "rentabilidad" && (
            <CostsSection
              data={costs}
              setData={setCosts}
              delivery={delivery}
              setDelivery={setDelivery}
              sales={totalStoreSales}
              salesRows={sales}
              onSave={() => void saveCostsAndDelivery()}
              saving={saving}
              canManagePrices={userAccess.canManagePrices}
            />
          )}
          {effectiveStore !== "all" && section === "delivery" && (
            <DeliverySection
              data={delivery}
              setData={setDelivery}
              storeSales={totalStoreSales}
              onSave={() => save("delivery", delivery)}
              saving={saving}
            />
          )}
          {effectiveStore !== "all" && section === "cliente" && (
            <ClientSection data={client} setData={setClient} onSave={() => save("cliente", client)} saving={saving} />
          )}
          {effectiveStore !== "all" && section === "personas" && (
            <PeopleSection data={people} setData={setPeople} month={month} week={week} store={effectiveStore} onSave={() => save("personas", people)} saving={saving} />
          )}
          {effectiveStore !== "all" && section === "operacion" && (
            <OperationSection
              data={operation}
              setData={setOperation}
              monthlyRecords={monthly}
              store={effectiveStore}
              month={month}
              week={week}
              onSave={() => save("operacion", operation)}
              saving={saving}
            />
          )}
          {effectiveStore !== "all" && section === "mantenimiento" && (
            <MaintenanceSection
              data={maintenance}
              setData={setMaintenance}
              onSave={() => save("mantenimiento", maintenance)}
              saving={saving}
              store={effectiveStore}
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

