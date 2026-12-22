"use client";

import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PDF_BUCKET = "reportes-pdf";

let client: SupabaseClient | null = null;

function sb(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error(
      "Faltan las variables de entorno NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.",
    );
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

export async function getAuthSession(): Promise<Session | null> {
  const { data } = await sb().auth.getSession();
  return data.session;
}

export function onAuthSessionChange(callback: (session: Session | null) => void) {
  const { data } = sb().auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb().auth.signInWithPassword({ email, password });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function signOutUser(): Promise<void> {
  await sb().auth.signOut();
}

export async function uploadPdfReport(
  file: File,
  folder: string,
): Promise<{ path?: string; error?: string }> {
  const safeName = file.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_");
  const path = `${folder}/${Date.now()}-${safeName}`;
  const { error } = await sb()
    .storage.from(PDF_BUCKET)
    .upload(path, file, {
      contentType: file.type || "application/pdf",
      upsert: false,
    });
  if (error) {
    console.error("Error subiendo PDF a Storage:", error);
    return { error: error.message };
  }
  return { path };
}

export async function getPdfSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await sb()
    .storage.from(PDF_BUCKET)
    .createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    console.error("Error generando URL firmada de PDF:", error);
    return null;
  }
  return data.signedUrl;
}

export type DashboardRecordRow = {
  id: string;
  store: string;
  month: string;
  week: string;
  section: string;
  data: string;
  updatedAt: string;
};

export type ProductPriceRow = {
  id: string;
  productKey?: string;
  productName: string;
  priceType: "sale" | "cost";
  calculationType: "unit" | "yield";
  basePrice: number;
  presentationQuantity: number;
  updatedAt: string;
};

const keyFor = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

export async function fetchDashboardRecords(params: {
  store: string;
  month: string;
  week?: string;
  section?: string;
}): Promise<{ records: DashboardRecordRow[] }> {
  let query = sb()
    .from("dashboard_records")
    .select("id, store, month, week, section, data, updated_at")
    .eq("store", params.store)
    .eq("month", params.month)
    .order("week", { ascending: true })
    .order("section", { ascending: true });

  if (params.week) query = query.eq("week", params.week);
  if (params.section) query = query.eq("section", params.section);

  const { data, error } = await query;
  if (error) {
    console.error("Error leyendo dashboard_records:", error);
    return { records: [] };
  }
  return {
    records: (data ?? []).map((r) => ({
      id: r.id,
      store: r.store,
      month: r.month,
      week: r.week,
      section: r.section,
      data: r.data,
      updatedAt: r.updated_at,
    })),
  };
}

export async function saveDashboardRecord(body: {
  store: string;
  month: string;
  week: string;
  section: string;
  data: unknown;
  expectedUpdatedAt?: string;
}): Promise<{ ok: boolean; updatedAt: string; conflict?: boolean }> {
  const id = [body.store, body.month, body.week, body.section].join("::");
  if (body.expectedUpdatedAt) {
    const { data: existing, error: checkError } = await sb()
      .from("dashboard_records")
      .select("updated_at")
      .eq("id", id)
      .maybeSingle();
    if (!checkError && existing?.updated_at && existing.updated_at !== body.expectedUpdatedAt) {
      return { ok: false, updatedAt: existing.updated_at, conflict: true };
    }
  }
  const updatedAt = new Date().toISOString();
  const { error } = await sb().from("dashboard_records").upsert(
    {
      id,
      store: body.store,
      month: body.month,
      week: body.week,
      section: body.section,
      data: JSON.stringify(body.data ?? {}),
      updated_at: updatedAt,
    },
    { onConflict: "store,month,week,section" },
  );
  if (error) {
    console.error("Error guardando dashboard_records:", error);
    return { ok: false, updatedAt };
  }
  return { ok: true, updatedAt };
}

export async function fetchProductPrices(): Promise<{ prices: ProductPriceRow[] }> {
  const { data, error } = await sb()
    .from("product_prices")
    .select(
      "id, product_key, product_name, price_type, calculation_type, base_price, presentation_quantity, updated_at",
    )
    .order("product_name", { ascending: true })
    .order("price_type", { ascending: true });

  if (error) {
    console.error("Error leyendo product_prices:", error);
    return { prices: [] };
  }
  return {
    prices: (data ?? []).map((r) => ({
      id: r.id,
      productKey: r.product_key,
      productName: r.product_name,
      priceType: r.price_type === "cost" ? "cost" : "sale",
      calculationType: r.calculation_type === "yield" ? "yield" : "unit",
      basePrice: Number(r.base_price) || 0,
      presentationQuantity: Number(r.presentation_quantity) || 0,
      updatedAt: r.updated_at,
    })),
  };
}

export async function createProductPrice(body: {
  productName: string;
  priceType?: "sale" | "cost";
}): Promise<{ ok: boolean }> {
  const productName = body.productName?.trim();
  const priceType = body.priceType === "cost" ? "cost" : "sale";
  if (!productName) return { ok: false };
  const productKey = keyFor(productName);
  const id = `${priceType}::${productKey}`;
  const updatedAt = new Date().toISOString();
  const { error } = await sb().from("product_prices").upsert(
    {
      id,
      product_key: productKey,
      product_name: productName,
      price_type: priceType,
      calculation_type: "unit",
      base_price: 0,
      presentation_quantity: 0,
      updated_at: updatedAt,
    },
    { onConflict: "product_key,price_type", ignoreDuplicates: true },
  );
  if (error) {
    console.error("Error creando product_prices:", error);
    return { ok: false };
  }
  return { ok: true };
}

export async function updateProductPrice(body: {
  id: string;
  productName: string;
  priceType?: "sale" | "cost";
  calculationType?: "unit" | "yield";
  basePrice?: number;
  presentationQuantity?: number;
}): Promise<{ ok: boolean; updatedAt: string }> {
  const priceType = body.priceType === "cost" ? "cost" : "sale";
  const calculationType = body.calculationType === "yield" ? "yield" : "unit";
  const productName = body.productName.trim();
  const updatedAt = new Date().toISOString();
  const { error } = await sb()
    .from("product_prices")
    .update({
      product_key: keyFor(productName),
      product_name: productName,
      price_type: priceType,
      calculation_type: calculationType,
      base_price: Number(body.basePrice) || 0,
      presentation_quantity: Number(body.presentationQuantity) || 0,
      updated_at: updatedAt,
    })
    .eq("id", body.id);
  if (error) {
    console.error("Error actualizando product_prices:", error);
    return { ok: false, updatedAt };
  }
  return { ok: true, updatedAt };
}

export async function deleteProductPrice(id: string): Promise<{ ok: boolean }> {
  const { error } = await sb().from("product_prices").delete().eq("id", id);
  if (error) {
    console.error("Error eliminando product_prices:", error);
    return { ok: false };
  }
  return { ok: true };
}
