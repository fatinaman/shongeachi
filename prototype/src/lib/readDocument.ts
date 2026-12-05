/*
  Browser side of document reading: shrink the photo, send it to the local server and
  tidy what comes back. The model's answer is treated as untrusted text: every field is
  checked here, and nothing is acted on until a person has looked at it.
*/
import { TODAY } from "../data/seed";
import type { DraftInstruction, DraftMedicine, ItemKind } from "../data/types";

export const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf";
const MAX_BYTES = 6 * 1024 * 1024;

export interface PreparedFile {
  name: string;
  mimeType: string;
  data: string;
  /** Small image to show beside the result. Empty for PDFs. */
  preview: string;
}

export interface Prescription {
  documentType: string;
  readable: boolean;
  /** Printed prescriptions read well; handwriting is often misread, so the screens warn about it. */
  handwriting: "printed" | "handwritten" | "mixed" | "";
  date: string;
  doctor: string;
  patientName: string;
  medicines: DraftMedicine[];
  instructions: DraftInstruction[];
  warnings: string[];
}

export interface ScannedReceipt {
  documentType: string;
  readable: boolean;
  date: string;
  vendor: string;
  number: string;
  currency: string;
  lines: { label: string; amount: number }[];
  total: number;
  warnings: string[];
}

const asDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That file could not be opened."));
    reader.readAsDataURL(blob);
  });

function shrink(image: ImageBitmap, longest: number, quality: number) {
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // transparent PNGs would otherwise turn black as JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function prepareFile(file: File): Promise<PreparedFile> {
  // Redrawing also drops the photo's hidden details, such as where it was taken.
  const image = file.type.startsWith("image/") ? await createImageBitmap(file).catch(() => null) : null;
  if (image) {
    const full = shrink(image, 1800, 0.85);
    const preview = shrink(image, 900, 0.7);
    image.close();
    return { name: file.name, mimeType: "image/jpeg", data: full.split(",")[1], preview };
  }
  if (!ACCEPT.split(",").includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or PDF file.");
  if (file.size > MAX_BYTES) throw new Error("That file is too large. Use one under 6 MB.");
  return { name: file.name, mimeType: file.type, data: (await asDataUrl(file)).split(",")[1], preview: "" };
}

const NO_SERVER = "Reading needs the server. Start it with npm start and open the page from there.";

async function call(kind: "prescription" | "receipt", file: PreparedFile) {
  if (location.protocol === "file:") throw new Error(NO_SERVER);
  let response: Response;
  try {
    response = await fetch("/api/read-document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, mimeType: file.mimeType, data: file.data }),
    });
  } catch {
    throw new Error("Could not reach the reading service. Check that the server is running.");
  }
  const body = (await response.json().catch(() => null)) as { model?: string; result?: Record<string, unknown>; error?: string } | null;
  if (!response.ok || !body?.result) throw new Error(body?.error ?? NO_SERVER);
  return { model: body.model ?? "Gemini", result: body.result };
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const rows = (v: unknown) => (Array.isArray(v) ? (v.slice(0, 40) as Record<string, unknown>[]) : []);
const strings = (v: unknown) =>
  Array.isArray(v)
    ? v
        .map((x) => str(x, 300))
        .filter(Boolean)
        .slice(0, 10)
    : [];
const money = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 10_000_000 ? v : 0);
const isoDate = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) && !Number.isNaN(Date.parse(str(v))) ? str(v) : "");

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** When an instruction should be done by. A person can change it before confirming. */
function dueDate(documentDate: string, dueInDays: unknown) {
  const days = typeof dueInDays === "number" && dueInDays >= 0 && dueInDays <= 730 ? Math.round(dueInDays) : -1;
  if (days < 0) return addDays(TODAY, 7);
  const due = addDays(documentDate || TODAY, days);
  return due < TODAY ? TODAY : due;
}

const KINDS: ItemKind[] = ["test", "appointment", "medicine", "home", "errand"];

export async function readPrescription(file: PreparedFile): Promise<{ model: string; data: Prescription }> {
  const { model, result } = await call("prescription", file);
  const date = isoDate(result.date);
  return {
    model,
    data: {
      documentType: str(result.documentType),
      readable: result.readable !== false,
      handwriting: (["printed", "handwritten", "mixed"] as const).find((h) => h === result.handwriting) ?? "",
      date,
      doctor: str(result.doctor, 80),
      patientName: str(result.patientName, 80),
      medicines: rows(result.medicines)
        .map((m) => ({
          name: [str(m.name, 60), str(m.strength, 30)].filter(Boolean).join(" "),
          dose: capital(str(m.dose, 60)),
          timing: capital(str(m.timing, 120)),
          duration: capital(str(m.duration, 40)),
          written: str(m.written, 160),
          unclear: m.unclear === true,
        }))
        .filter((m) => m.name),
      instructions: rows(result.instructions)
        .map((i) => ({ text: str(i.text), kind: KINDS.includes(i.kind as ItemKind) ? (i.kind as ItemKind) : "errand", due: dueDate(date, i.dueInDays) }))
        .filter((i) => i.text),
      warnings: strings(result.warnings),
    },
  };
}

export async function readReceipt(file: PreparedFile): Promise<{ model: string; data: ScannedReceipt }> {
  const { model, result } = await call("receipt", file);
  return {
    model,
    data: {
      documentType: str(result.documentType),
      readable: result.readable !== false,
      date: isoDate(result.date),
      vendor: str(result.vendor, 80),
      number: str(result.number, 40),
      currency: str(result.currency, 8).toUpperCase(),
      lines: rows(result.lines)
        .map((l) => ({ label: str(l.label, 80), amount: money(l.amount) }))
        .filter((l) => l.label && l.amount),
      total: money(result.total),
      warnings: strings(result.warnings),
    },
  };
}
