"use client";

import { useEffect, useMemo, useState } from "react";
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
  monthlySalesRows,
  nav,
  normalizeDelivery,
  normalizeSales,
  resolveUserAccess,
  returnGroup,
  returnStatus,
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
  const [monthly, setMonthly] = useState<any[]>([]);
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
    if (userAccess.role === "supervisor" && userAccess.assignedStore && store !== userAccess.assignedStore) {
      setStore(userAccess.assignedStore);
      return;
    }
    void loadData();
  }, [session, userAccess.role, userAccess.assignedStore, store, month, week]);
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
        setSectionUpdatedAt({});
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
      const nextSectionUpdatedAt: Record<string, string> = {};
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
        if (r.updatedAt) nextSectionUpdatedAt[r.section] = r.updatedAt;
      }
      setSectionUpdatedAt(nextSectionUpdatedAt);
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
    if (store === "all") return;
    setSaving(true);
    setSaveError("");
    try {
      const [costsRes, deliveryRes] = await Promise.all([
        saveDashboardRecord({
          store,
          month,
          week,
          section: "rentabilidad",
          data: costs,
          expectedUpdatedAt: sectionUpdatedAt.rentabilidad,
        }),
        saveDashboardRecord({
          store,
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
              canManagePrices={userAccess.canManagePrices}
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

