"use client";

import { useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { fetchDashboardRecords, uploadPdfReport } from "@/lib/supabase-client";
import {
  blankPeople,
  displayDate,
  extractAuditInsights,
  normalizeText,
  num,
  openPdfResource,
  readReport,
  recordValue,
  safeJsonParse,
} from "@/lib/dashboard-helpers";
import type {
  ClientData,
  MaintenanceData,
  OperationData,
  PeopleData,
  SavedRecord,
  StoreKey,
} from "@/types/dashboard";
import { DetailRows, Field, SaveButton, UploadButton } from "./SharedControls";

export function ClientSection({ data, setData, onSave, saving }: { data: ClientData; setData: (d: ClientData) => void; onSave: () => void; saving: boolean }) {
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

export function PeopleSection({ data, setData, month, week, store, onSave, saving }: { data: PeopleData; setData: (d: PeopleData) => void; month: string; week: string; store: StoreKey; onSave: () => void; saving: boolean }) {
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
    if (previous) setData({ ...blankPeople(), ...safeJsonParse<Partial<PeopleData>>(previous.data, {}) });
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

export function MaintenanceSection({ data, setData, onSave, saving, store, month, week }: { data: MaintenanceData; setData: (d: MaintenanceData) => void; onSave: () => void; saving: boolean; store: StoreKey; month: string; week: string }) {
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

export function OperationSection({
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
    .map((record) => ({ week: record.week, ...safeJsonParse<Partial<OperationData>>(record.data, {}) } as OperationData & { week: string }))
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

