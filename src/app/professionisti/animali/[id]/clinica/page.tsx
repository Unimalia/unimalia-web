"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { isVetUser } from "@/app/professionisti/_components/ProShell";
import { authHeaders } from "@/lib/client/authHeaders";
import { multipartUpload } from "@/lib/client/imagingMultipartUpload";
import { getWorkstationKey } from "@/lib/client/workstationKey";
import { getOperatorSessionCurrent, type OperatorSession } from "@/lib/client/operatorSession";

type ClinicEventType =
  | "visit"
  | "vaccine"
  | "therapy"
  | "exam"
  | "surgery"
  | "note"
  | "chronic_condition"
  | "follow_up"
  | "imaging";

type ImagingOrthancMeta = {
  instance_id?: string | null;
  study_id?: string | null;
  series_id?: string | null;
  study_instance_uid?: string | null;
  series_instance_uid?: string | null;
  sop_instance_uid?: string | null;
  viewer_url?: string | null;
};

type ImagingFileMeta = {
  id?: string | null;
  path?: string | null;
  name?: string | null;
  mime?: string | null;
  size?: number | null;
  orthanc?: ImagingOrthancMeta | null;
};

type ClinicEventMeta = {
  weight_kg?: number | string | null;
  weightKg?: number | string | null;
  therapy_start_date?: string | null;
  therapy_end_date?: string | null;
  imaging?: {
    modality?: string | null;
    body_part?: string | null;
    files?: ImagingFileMeta[] | null;
  } | null;
  vaccine_types?: string[] | null;
  batch_number?: string | null;
  next_due_date?: string | null;
  active_operator_user_id?: string | null;
  active_operator_professional_id?: string | null;
  active_operator_label?: string | null;
  operator_session_id?: string | null;
  signature_mode?: string | null;
  created_by_member_label?: string | null;
  updated_by_member_label?: string | null;
} & Record<string, unknown>;

type ClinicEventRow = {
  id: string;
  animal_id: string;
  event_date: string;
  type: ClinicEventType;
  title: string;
  description: string | null;
  visibility: "owner" | "professionals" | "emergency";
  source: "owner" | "professional" | "veterinarian";
  verified_at: string | null;
  created_by_user_id: string | null;
  verified_by_user_id: string | null;
  verified_by_organization_id: string | null;
  verified_by_member_id: string | null;
  verified_by_label: string | null;
  created_at?: string | null;
  meta?: ClinicEventMeta | null;
};

type VetOption = {
  id: string;
  label: string;
};

type AnimalSummary = {
  id: string;
  name: string | null;
  species: string | null;
  breed: string | null;
  chip_number?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  owner_first_name?: string | null;
  owner_last_name?: string | null;
};

type FilterKey =
  | "all"
  | "visit"
  | "vaccine"
  | "exam"
  | "therapy"
  | "note"
  | "document"
  | "emergency"
  | "weight"
  | "allergy"
  | "feeding"
  | "surgery"
  | "chronic_condition"
  | "follow_up"
  | "imaging";

type UploadDraft = {
  uploadId: string;
  fileName: string;
  fileSize: number;
  modality?: string | null;
  bodyPart?: string | null;
  percent?: number | null;
  updatedAt?: string | null;
};

type DetailFile = {
  id: string;
  filename: string;
};

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "Tutti" },
  { key: "visit", label: "Visite" },
  { key: "vaccine", label: "Vaccini" },
  { key: "exam", label: "Esami" },
  { key: "imaging", label: "Imaging" },
  { key: "therapy", label: "Terapie" },
  { key: "chronic_condition", label: "Patologie croniche" },
  { key: "follow_up", label: "Ricontrolli" },
  { key: "surgery", label: "Chirurgia" },
  { key: "allergy", label: "Allergie" },
  { key: "feeding", label: "Alimentazione" },
  { key: "note", label: "Note" },
  { key: "document", label: "Documenti" },
  { key: "emergency", label: "Emergenze" },
  { key: "weight", label: "Peso" },
];

function typeLabel(t: ClinicEventType) {
  switch (t) {
    case "visit":
      return "Visita";
    case "vaccine":
      return "Vaccinazione";
    case "exam":
      return "Esame";
    case "therapy":
      return "Terapia";
    case "chronic_condition":
      return "Patologia cronica";
    case "follow_up":
      return "Ricontrollo";
    case "note":
      return "Nota";
    case "surgery":
      return "Intervento chirurgico";
    case "imaging":
      return "Imaging";
    default:
      return t;
  }
}

function typeIcon(t: ClinicEventType | string) {
  switch (t) {
    case "visit":
      return "🩺";
    case "vaccine":
      return "💉";
    case "exam":
      return "🔬";
    case "therapy":
      return "💊";
    case "surgery":
      return "🏥";
    case "note":
      return "📝";
    case "chronic_condition":
      return "📌";
    case "follow_up":
      return "🔁";
    case "imaging":
      return "🖼️";
    default:
      return "📄";
  }
}

function eventTypeDisplay(t: ClinicEventType | string) {
  return `${typeIcon(t)} ${typeLabel(t as ClinicEventType)}`;
}

const DOG_VACCINES = [
  { value: "rabies", label: "Rabbia" },
  { value: "dhpp", label: "Cimurro / Epatite / Parvo" },
  { value: "leptospirosis", label: "Leptospirosi" },
  { value: "bordetella", label: "Tosse dei canili" },
  { value: "leishmania", label: "Leishmaniosi" },
];

const CAT_VACCINES = [
  { value: "rcp", label: "Trivalente (RCP)" },
  { value: "felv", label: "Leucemia felina" },
  { value: "rabies", label: "Rabbia" },
  { value: "chlamydia", label: "Clamidia" },
];

function isCatSpecies(species?: string | null) {
  const s = String(species || "").trim().toLowerCase();
  return s === "cat" || s === "gatto";
}

function visibilityLabel(value: "owner" | "professionals" | "emergency" | string) {
  switch (value) {
    case "owner":
      return "Privato";
    case "professionals":
      return "Professionisti";
    case "emergency":
      return "Emergenza";
    default:
      return value;
  }
}

function formatDateIT(iso: string) {
  try {
    const s = String(iso || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-").map((x) => Number(x));
      const dt = new Date(y, (m || 1) - 1, d || 1);
      return dt.toLocaleDateString("it-IT", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    }
    return new Date(s).toLocaleString("it-IT", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatEventDateIT(dateStr?: string | null) {
  if (!dateStr) return "—";
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("it-IT", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  return new Date(s).toLocaleDateString("it-IT");
}

function formatInsertedAtIT(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("it-IT", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayGroupLabel(dateStr?: string | null) {
  if (!dateStr) return "Data non disponibile";
  const s = String(dateStr).trim();
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString("it-IT", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    }
    return new Date(s).toLocaleDateString("it-IT", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  } catch {
    return s;
  }
}

function normalizeChip(raw?: string | null) {
  return String(raw || "").replace(/\s+/g, "").trim();
}

function toRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

function readNested(source: unknown, key: string): unknown {
  const record = toRecord(source);
  if (!record) return undefined;
  return record[key];
}

function extractWeightKg(e: unknown): number | null {
  const direct =
    readNested(e, "weight_kg") ??
    readNested(e, "weightKg") ??
    readNested(readNested(e, "meta"), "weight_kg") ??
    readNested(readNested(e, "meta"), "weightKg") ??
    readNested(readNested(e, "data"), "weightKg") ??
    readNested(readNested(e, "data"), "weight_kg") ??
    readNested(readNested(e, "payload"), "weightKg") ??
    readNested(readNested(e, "payload"), "weight_kg");

  if (direct === null || direct === undefined) return null;
  const n = typeof direct === "number" ? direct : Number(String(direct).replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 10) / 10;
}

function extractTherapyStartDate(e: unknown): string | null {
  const value = readNested(readNested(e, "meta"), "therapy_start_date");
  return typeof value === "string" && value.trim() ? value : null;
}

function extractTherapyEndDate(e: unknown): string | null {
  const value = readNested(readNested(e, "meta"), "therapy_end_date");
  return typeof value === "string" && value.trim() ? value : null;
}

function formatWeightLabel(kg: number) {
  return Number.isInteger(kg) ? `${kg} kg` : `${kg} kg`;
}

function hasVerificationAudit(ev: ClinicEventRow) {
  return Boolean(
    ev.verified_at ||
      ev.verified_by_user_id ||
      ev.verified_by_organization_id ||
      ev.verified_by_member_id ||
      ev.verified_by_label
  );
}

function getEventAuthorLabel(ev: ClinicEventRow) {
  const activeOperatorLabel =
    typeof ev.meta?.active_operator_label === "string" ? ev.meta.active_operator_label.trim() : "";

  if (activeOperatorLabel) return activeOperatorLabel;
  if (ev.verified_by_label) return ev.verified_by_label;

  const createdByMemberLabel =
    typeof ev.meta?.created_by_member_label === "string"
      ? ev.meta.created_by_member_label.trim()
      : "";

  if (createdByMemberLabel) return createdByMemberLabel;

  if (ev.source === "owner") return "Proprietario";
  if (ev.source === "veterinarian") return "Veterinario";
  if (ev.source === "professional") return "Clinica";
  return "Clinica";
}

const FIELD_LABEL_CLASS =
  "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6f7d91]";
const FIELD_CLASS =
  "mt-1 w-full rounded-[1rem] border border-[#d7dfe9] bg-white px-3 py-2.5 text-sm text-[#30486f] shadow-sm outline-none transition focus:border-[#30486f] focus:ring-4 focus:ring-[#30486f]/10";
const TEXTAREA_CLASS =
  "mt-1 min-h-[120px] w-full rounded-[1rem] border border-[#d7dfe9] bg-white px-3 py-3 text-sm text-[#30486f] shadow-sm outline-none transition focus:border-[#30486f] focus:ring-4 focus:ring-[#30486f]/10";
const FILE_INPUT_CLASS =
  "block w-full rounded-[1rem] border border-dashed border-[#cfd8e3] bg-[#fbfdff] px-3.5 py-3 text-sm text-[#5f708a] file:mr-3 file:rounded-xl file:border-0 file:bg-[#30486f] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:border-[#bfcadb] focus-within:border-[#30486f] focus-within:ring-4 focus-within:ring-[#30486f]/10";

function SectionCard({
  title,
  subtitle,
  children,
  right,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="rounded-[1.75rem] border border-[#e3e9f0] bg-white p-5 shadow-[0_10px_28px_rgba(42,56,86,0.05)] md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#30486f]">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm leading-7 text-[#5f708a]">{subtitle}</p> : null}
        </div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function ClinicaPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [accessChecked, setAccessChecked] = useState(false);
  const [isVet, setIsVet] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [animal, setAnimal] = useState<AnimalSummary | null>(null);
  const [animalSpecies, setAnimalSpecies] = useState<string | null>(null);

  const [operatorSession, setOperatorSession] = useState<OperatorSession | null>(null);
  const [workstationKey, setWorkstationKey] = useState<string>("");

  const [eventsLoading, setEventsLoading] = useState(false);
  const [events, setEvents] = useState<ClinicEventRow[]>([]);
  const [eventsErr, setEventsErr] = useState<string | null>(null);
  const [canWriteClinicEvents, setCanWriteClinicEvents] = useState(true);

  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [vetFilter, setVetFilter] = useState("all");

  const PAGE_SIZE = 50;
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const [newType, setNewType] = useState<ClinicEventType>("visit");
  const [newDate, setNewDate] = useState<string>(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [newWeightKg, setNewWeightKg] = useState<string>("");
  const [newNotes, setNewNotes] = useState<string>("");
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newImagingModality, setNewImagingModality] = useState<string>("RX");
  const [newImagingBodyPart, setNewImagingBodyPart] = useState<string>("");
  const [uploadDrafts, setUploadDrafts] = useState<UploadDraft[]>([]);
  const [resumeHint, setResumeHint] = useState<string | null>(null);
  const [resumeDraft, setResumeDraft] = useState<UploadDraft | null>(null);
  const imagingInputRef = useRef<HTMLInputElement>(null);
  const [vetOptions] = useState<VetOption[]>([]);
  const [selectedVetId] = useState<string>("");

  const [therapyStartDate, setTherapyStartDate] = useState("");
  const [therapyEndDate, setTherapyEndDate] = useState("");
  const [selectedVaccines, setSelectedVaccines] = useState<string[]>([]);
  const [vaccineBatch, setVaccineBatch] = useState("");
  const [vaccineNextDue, setVaccineNextDue] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);
  const [uploadPhase, setUploadPhase] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [uploadPauseState, setUploadPauseState] = useState<"off" | "running" | "requested" | "paused">("off");
  const pauseRequested = useRef(false);
  const pauseRelease = useRef<(() => void) | null>(null);
  const releaseUploadPause = useCallback(() => {
    pauseRequested.current = false;
    pauseRelease.current?.();
    pauseRelease.current = null;
  }, []);
  const waitIfUploadPaused = useCallback(async () => {
    if (!pauseRequested.current) return;
    setUploadPauseState("paused");
    await new Promise<void>((resolve) => { pauseRelease.current = resolve; });
  }, []);

  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkVerifying, setBulkVerifying] = useState(false);

  const [detailEvent, setDetailEvent] = useState<ClinicEventRow | null>(null);
  const [detailFiles, setDetailFiles] = useState<DetailFile[]>([]);
  const [detailFilesLoading, setDetailFilesLoading] = useState(false);
  const [filesCountByEventId, setFilesCountByEventId] = useState<Record<string, number>>({});
  const [shareLoadingByFileId, setShareLoadingByFileId] = useState<Record<string, boolean>>({});
  const [shareLinkByFileId, setShareLinkByFileId] = useState<Record<string, string>>({});
  const [shareExpiresAtByFileId, setShareExpiresAtByFileId] = useState<Record<string, string>>({});
  const [shareCopiedByFileId, setShareCopiedByFileId] = useState<Record<string, boolean>>({});
  const [shareErrorByFileId, setShareErrorByFileId] = useState<Record<string, string>>({});

  const [isEditing, setIsEditing] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<ClinicEventType>("visit");
  const [editDate, setEditDate] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editTherapyStartDate, setEditTherapyStartDate] = useState("");
  const [editTherapyEndDate, setEditTherapyEndDate] = useState("");
  const [modalErr, setModalErr] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [remindAt, setRemindAt] = useState<string>("");
  const [remindEmail, setRemindEmail] = useState(true);
  const [reminderPresetDays, setReminderPresetDays] = useState<number | null>(null);

  function toggleSelectedVaccine(value: string) {
    setSelectedVaccines((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  }

  const buildClinicWriteHeaders = useCallback(async () => {
    const headers = await authHeaders();
    const wsKey = workstationKey || getWorkstationKey();
    return {
      ...headers,
      "x-workstation-key": wsKey,
    };
  }, [workstationKey]);

  const refreshOperatorSession = useCallback(async () => {
    try {
      const wsKey = getWorkstationKey();
      setWorkstationKey(wsKey);
      const data = await getOperatorSessionCurrent(wsKey);
      setOperatorSession(data.session || null);
    } catch {
      setOperatorSession(null);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const { data: authData } = await supabase.auth.getUser();
      const user = authData.user;

      if (!user) {
        router.replace(
          "/professionisti/login?next=" +
            encodeURIComponent(`/professionisti/animali/${id}/clinica`)
        );
        return;
      }

      const userIsVet = isVetUser(user);

      if (!userIsVet) {
        router.replace(`/professionisti/animali/${id}/storia`);
        return;
      }

      setIsVet(true);
      setCurrentUserId(user.id);
      setAccessChecked(true);

      const wsKey = getWorkstationKey();
      setWorkstationKey(wsKey);
      await refreshOperatorSession();
    })();
  }, [id, router, refreshOperatorSession]);

  useEffect(() => {
    if (!accessChecked) return;

    const timer = window.setInterval(() => {
      void refreshOperatorSession();
    }, 60 * 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [accessChecked, refreshOperatorSession]);

  useEffect(() => {
    const handleOperatorSessionUpdate = () => {
      void refreshOperatorSession();
    };

    window.addEventListener("unimalia:operator-session-updated", handleOperatorSessionUpdate);

    return () => {
      window.removeEventListener("unimalia:operator-session-updated", handleOperatorSessionUpdate);
    };
  }, [refreshOperatorSession]);

  const loadClinicEvents = useCallback(async () => {
    if (!id) return;
    setEventsLoading(true);
    setEventsErr(null);

    try {
      const res = await fetch(`/api/clinic-events/list?animalId=${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: {
          ...(await authHeaders()),
        },
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setEvents([]);
          setCanWriteClinicEvents(false);
          setEventsErr("Cartella clinica: accesso riservato ai veterinari autorizzati.");
          setEventsLoading(false);
          return;
        }
        setEvents([]);
        setEventsErr("Impossibile caricare la cartella clinica (errore server).");
        setEventsLoading(false);
        return;
      }

      const json = await res.json().catch(() => ({}));
      setEvents((json?.events as ClinicEventRow[]) ?? []);

      if (typeof json?.canWrite === "boolean") {
        setCanWriteClinicEvents(json.canWrite);
      } else {
        setCanWriteClinicEvents(true);
      }
    } catch {
      setEvents([]);
      setEventsErr("Errore di rete durante il caricamento eventi.");
    } finally {
      setEventsLoading(false);
    }
  }, [id]);

  const loadAnimal = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/professionisti/animal?animalId=${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: {
          ...(await authHeaders()),
        },
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      const a = json?.animal || null;
      setAnimal(
        a
          ? {
              id: a.id,
              name: a.name ?? null,
              species: a.species ?? null,
              breed: a.breed ?? null,
              chip_number: a.chip_number ?? a.chip_code ?? null,
              owner_name: a.owner_name ?? null,
              owner_email: a.owner_email ?? null,
              owner_phone: a.owner_phone ?? null,
              owner_first_name: a.owner_first_name ?? null,
              owner_last_name: a.owner_last_name ?? null,
            }
          : null
      );
      setAnimalSpecies(a?.species || null);
    } catch {
      // ignore
    }
  }, [id]);

  const loadFilesCount = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/clinic-events/files/count?animalId=${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: { ...(await authHeaders()) },
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      const counts = (json?.counts as Record<string, number>) ?? {};
      setFilesCountByEventId(counts);
    } catch {
      // no-op
    }
  }, [id]);

  const loadUploadDrafts = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(
        `/api/clinic/imaging/multipart/list-drafts?animalId=${encodeURIComponent(String(id))}`,
        {
          cache: "no-store",
          headers: {
            ...(await authHeaders()),
          },
        }
      );
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      setUploadDrafts(Array.isArray(json?.drafts) ? (json.drafts as UploadDraft[]) : []);
    } catch {
      // no-op
    }
  }, [id]);

  async function openImagingFile(eventId: string, filePath: string) {
    try {
      const res = await fetch("/api/clinic/imaging/download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders()),
        },
        body: JSON.stringify({
          eventId,
          filePath,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json?.url) {
        alert(json?.error || "Impossibile aprire il file imaging.");
        return;
      }

      window.open(json.url, "_blank", "noopener,noreferrer");
    } catch {
      alert("Errore di rete durante l'apertura del file imaging.");
    }
  }

  const buildOrthancViewerUrl = (eventId: string, fileId: string): string => {
    return `/api/clinic/imaging/view?eventId=${encodeURIComponent(
      eventId
    )}&fileId=${encodeURIComponent(fileId)}`;
  };

  async function openImagingViewerOrFile(eventId: string, file: ImagingFileMeta) {
    const fileId = String(file?.id || "").trim();

    if (fileId) {
      const viewerUrl = buildOrthancViewerUrl(eventId, fileId);
      window.open(viewerUrl, "_blank", "noopener,noreferrer");
      return;
    }

    await openImagingFile(eventId, String(file.path || ""));
  }

  async function createImagingShareLink(eventId: string, animalId: string, file: ImagingFileMeta) {
    const fileId = String(file?.id || "").trim();
    if (!fileId) {
      alert("File imaging non valido.");
      return;
    }

    setShareErrorByFileId((prev) => ({ ...prev, [fileId]: "" }));
    setShareCopiedByFileId((prev) => ({ ...prev, [fileId]: false }));
    setShareLoadingByFileId((prev) => ({ ...prev, [fileId]: true }));

    try {
      const res = await fetch("/api/clinic/imaging/share", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders()),
        },
        body: JSON.stringify({
          animalId,
          eventId,
          fileId,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json?.data?.shareUrl) {
        const msg = json?.error || "Impossibile creare il link imaging.";
        setShareErrorByFileId((prev) => ({ ...prev, [fileId]: msg }));
        return;
      }

      setShareLinkByFileId((prev) => ({
        ...prev,
        [fileId]: String(json.data.shareUrl),
      }));

      setShareExpiresAtByFileId((prev) => ({
        ...prev,
        [fileId]: String(json.data.expiresAt || ""),
      }));
    } catch {
      setShareErrorByFileId((prev) => ({
        ...prev,
        [fileId]: "Errore di rete durante la creazione del link.",
      }));
    } finally {
      setShareLoadingByFileId((prev) => ({ ...prev, [fileId]: false }));
    }
  }

  async function copyImagingShareLink(file: ImagingFileMeta) {
    const fileId = String(file?.id || "").trim();
    const shareUrl = String(shareLinkByFileId[fileId] || "").trim();

    if (!fileId || !shareUrl) {
      alert("Prima crea il link.");
      return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopiedByFileId((prev) => ({ ...prev, [fileId]: true }));
      setTimeout(() => {
        setShareCopiedByFileId((prev) => ({ ...prev, [fileId]: false }));
      }, 2000);
    } catch {
      alert("Impossibile copiare il link negli appunti.");
    }
  }

  function formatShareExpiry(iso?: string) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("it-IT", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  useEffect(() => {
    if (!accessChecked || !id) return;
    void (async () => {
      await loadAnimal();
      await loadClinicEvents();
      await loadFilesCount();
      await loadUploadDrafts();
    })();
  }, [accessChecked, id, loadAnimal, loadClinicEvents, loadFilesCount, loadUploadDrafts]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, events.length, search, vetFilter]);

  useEffect(() => {
    if (!detailEvent) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [detailEvent]);

  useEffect(() => {
    setShareLoadingByFileId({});
    setShareLinkByFileId({});
    setShareExpiresAtByFileId({});
    setShareCopiedByFileId({});
    setShareErrorByFileId({});
  }, [detailEvent?.id]);

  useEffect(() => {
    if (!detailEvent?.id) return;
    const eventId = detailEvent.id;
    setDetailFiles([]);
    setDetailFilesLoading(true);

    void (async () => {
      try {
        const res = await fetch(
          `/api/clinic-events/files/list?eventId=${encodeURIComponent(eventId)}`,
          {
            cache: "no-store",
            headers: {
              ...(await authHeaders()),
            },
          }
        );
        const j = await res.json().catch(() => ({}));
        setDetailFiles((j?.files as DetailFile[]) ?? []);
        setFilesCountByEventId((prev) => ({ ...prev, [eventId]: j?.files?.length ?? 0 }));
      } catch {
        setDetailFiles([]);
      } finally {
        setDetailFilesLoading(false);
      }
    })();
  }, [detailEvent?.id]);

  function addDaysISO(fromISO: string, days: number) {
    const base = new Date(fromISO || new Date().toISOString());
    base.setDate(base.getDate() + days);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
  }

  const showRecallQuickActions = newType === "vaccine" || newType === "visit";

  function onSuggestRecall(days: number) {
    setReminderEnabled(true);
    setReminderPresetDays(days);
    setRemindAt(addDaysISO(newDate, days));
  }

  async function saveClinicEvent() {
    if (!id) return;
    if (!canWriteClinicEvents) {
      setSaveErr("Grant revocato: puoi leggere solo gli eventi consentiti ma non puoi scrivere.");
      return;
    }

    if (!operatorSession?.id) {
      setSaveErr("Nessun operatore attivo su questa postazione. Attivalo dal menu professionisti.");
      return;
    }

    setSaving(true);
    setSaveErr(null);
    setSaveOk(null);
    setUploadPhase(null);
    setUploadProgress(0);
    setUploadStatus("");

    try {
      let weightKg: number | null = null;
      const w = newWeightKg.trim();

      if (w) {
        const parsed = Number(w.replace(",", "."));
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setSaveErr("Peso non valido. Inserisci un numero > 0 (es. 12.5).");
          setSaving(false);
          return;
        }
        weightKg = Math.round(parsed * 10) / 10;
      }

      const titleForPayload = typeLabel(newType);

      if (!newType || !newDate) {
        setSaveErr("Compila tipo e data.");
        setSaving(false);
        return;
      }

      if (newType === "imaging") {
        if (newFiles.length === 0) {
          setSaveErr("Per un evento imaging devi caricare almeno un file.");
          setSaving(false);
          return;
        }

        const file = newFiles[0];
        if (resumeDraft && (file.name !== resumeDraft.fileName || file.size !== resumeDraft.fileSize)) {
          setSaveErr(`Il file selezionato "${file.name}" (${file.size} byte) non coincide con la bozza "${resumeDraft.fileName}" (${resumeDraft.fileSize} byte). Puoi selezionare il file originale oppure annullare la ripresa e avviare un nuovo upload.`);
          setSaving(false);
          return;
        }

        const imagingAuthHeaders = await buildClinicWriteHeaders();

        setUploadPhase("Preparazione upload…");
        const prepareFd = new FormData();
        prepareFd.append("mode", "prepare");
        if (resumeDraft) prepareFd.append("resumeUploadId", resumeDraft.uploadId);
        prepareFd.append("animalId", String(id));
        prepareFd.append("eventDate", newDate);
        prepareFd.append("modality", newImagingModality);
        prepareFd.append("bodyPart", newImagingBodyPart.trim());
        prepareFd.append("description", newNotes.trim());
        prepareFd.append("visibility", "owner");
        prepareFd.append("fileName", file.name);
        prepareFd.append("fileType", file.type || "application/octet-stream");
        prepareFd.append("fileSize", String(file.size));

        const prepareRes = await fetch("/api/clinic/imaging/upload", {
          method: "POST",
          headers: {
            ...imagingAuthHeaders,
          },
          body: prepareFd,
        });

        const prepareJson = await prepareRes.json().catch(() => ({}));

        if (!prepareRes.ok) {
          setSaveErr(prepareJson?.error || "Errore preparazione upload imaging.");
          setSaving(false);
          return;
        }

        const uploadUrl = prepareJson?.upload?.url as string | undefined;
        const path = prepareJson?.upload?.path as string | undefined;
        const eventId = prepareJson?.upload?.eventId as string | undefined;
        const fileId = prepareJson?.upload?.fileId as string | undefined;
        const preparedFileName = prepareJson?.upload?.fileName as string | undefined;

        if (!uploadUrl || !path || !eventId || !fileId || !preparedFileName) {
          setSaveErr("Risposta upload imaging incompleta.");
          setSaving(false);
          return;
        }

        setUploadPhase("Caricamento file su storage…");

        try {
          setUploadPauseState("running");
          await multipartUpload({
            file,
            animalId: String(id),
            finalPath: path,
            resumeUploadId: resumeDraft?.uploadId,
            modality: newImagingModality,
            bodyPart: newImagingBodyPart.trim() || null,
            waitIfPaused: waitIfUploadPaused,
            onFinalizing: () => setUploadPauseState("off"),
            onProgress: (p) => setUploadProgress(p),
            onStatus: (msg) => setUploadStatus(msg),
          });
        } catch (err) {
          console.error("Multipart upload error", err);
          setSaveErr(err instanceof Error ? `Upload imaging fallito: ${err.message}` : "Upload imaging fallito.");
          setSaving(false);
          setUploadPhase(null);
          return;
        }

        const completeFd = new FormData();
        completeFd.append("mode", "complete");
        completeFd.append("animalId", String(id));
        completeFd.append("eventDate", newDate);
        completeFd.append("modality", newImagingModality);
        completeFd.append("bodyPart", newImagingBodyPart.trim());
        completeFd.append("description", newNotes.trim());
        completeFd.append("visibility", "owner");
        completeFd.append("eventId", eventId);
        completeFd.append("fileId", fileId);
        completeFd.append("path", path);
        completeFd.append("fileName", preparedFileName);
        completeFd.append("fileType", file.type || "application/octet-stream");
        completeFd.append("fileSize", String(file.size));

        setUploadPhase("Registrazione imaging…");
        const completeRes = await fetch("/api/clinic/imaging/upload", {
          method: "POST",
          headers: {
            ...imagingAuthHeaders,
          },
          body: completeFd,
        });

        const completeJson = await completeRes.json().catch(() => ({}));

        if (!completeRes.ok) {
          setSaveErr(completeJson?.error || "Errore salvataggio imaging.");
          setSaving(false);
          return;
        }

        setUploadPhase(null);
        setUploadProgress(0);
        setUploadStatus("");
        setSaveOk("Evento imaging salvato ✅");
        setResumeDraft(null);
        setResumeHint(null);
        setNewNotes("");
        setNewFiles([]);
        setNewWeightKg("");
        setTherapyStartDate("");
        setTherapyEndDate("");
        setSelectedVaccines([]);
        setVaccineBatch("");
        setVaccineNextDue("");
        setReminderEnabled(false);
        setRemindAt("");
        setReminderPresetDays(null);
        setNewImagingModality("RX");
        setNewImagingBodyPart("");

        await loadClinicEvents();
        await loadFilesCount();
        await loadUploadDrafts();
        await refreshOperatorSession();

        setSaving(false);
        return;
      }

      const payload = {
        animalId: id,
        eventDate: newDate,
        type: newType,
        title:
          newType === "vaccine" && selectedVaccines.length > 0
            ? `Vaccinazione: ${selectedVaccines.join(", ")}`
            : titleForPayload,
        description: newNotes.trim() || null,
        visibility: "owner" as const,
        weightKg,
        therapyStartDate: newType === "therapy" ? therapyStartDate || null : null,
        therapyEndDate: newType === "therapy" ? therapyEndDate || null : null,
        meta:
          newType === "vaccine"
            ? {
                vaccine_types: selectedVaccines,
                batch_number: vaccineBatch || null,
                next_due_date: vaccineNextDue || null,
              }
            : null,
        reminderEnabled,
        remindAt: reminderEnabled ? remindAt || null : null,
        remindEmail,
        hasAttachments: newFiles.length > 0,
      };

      setUploadPhase("Salvataggio evento…");
      const res = await fetch("/api/clinic-events/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await buildClinicWriteHeaders()),
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setSaveErr(json?.error || "Errore salvataggio evento.");
        return;
      }

      const createdEvent = json?.event as ClinicEventRow | undefined;
      if (createdEvent) {
        setEvents((prev) => [createdEvent, ...prev]);
        // Update files count immediately for timeline badge
        if (newFiles.length > 0) {
          setFilesCountByEventId((prev) => ({
            ...prev,
            [createdEvent.id]: newFiles.length,
          }));
        }
      }

      if (!createdEvent?.id) {
        setSaveErr("Evento creato ma risposta incompleta.");
        return;
      }

      if (newFiles.length > 0) {
        const fd = new FormData();
        fd.append("eventId", String(createdEvent.id));
        fd.append("animalId", String(id));
        for (const f of newFiles) {
          fd.append("files", f);
        }

        const upRes = await fetch("/api/clinic-events/files/upload", {
          method: "POST",
          headers: {
            ...(await buildClinicWriteHeaders()),
          },
          body: fd,
        });

        if (!upRes.ok) {
          const upJson = await upRes.json().catch(() => ({}));
          setSaveErr(upJson?.error || "Evento salvato, ma caricamento allegati non riuscito.");
        } else {
          const upJson = await upRes.json().catch(() => ({}));
          const uploadedFiles = Array.isArray(upJson?.files) ? upJson.files : [];
          if (createdEvent?.id) {
            setFilesCountByEventId((prev) => ({
              ...prev,
              [createdEvent.id]: uploadedFiles.length || newFiles.length,
            }));
          }
        }
      }

      setSaveOk("Evento salvato ✅");
      setNewNotes("");
      setNewFiles([]);
      setNewWeightKg("");
      setTherapyStartDate("");
      setTherapyEndDate("");
      setSelectedVaccines([]);
      setVaccineBatch("");
      setVaccineNextDue("");
      setReminderEnabled(false);
      setRemindAt("");
      setReminderPresetDays(null);
      setUploadStatus("");

      await loadClinicEvents();
      await loadFilesCount();
      await refreshOperatorSession();
    } catch (err) {
      console.error("[IMAGING] SAVE ERROR", err);
      setSaveErr("Errore di rete durante il salvataggio.");
      await loadUploadDrafts();
      setUploadPhase(null);
      setUploadProgress(0);
      setUploadStatus("");
    } finally {
      releaseUploadPause();
      setUploadPauseState("off");
      setSaving(false);
      setUploadPhase(null);
    }
  }

  async function verifyEvent(eventId: string) {
    if (!id) return;
    if (!canWriteClinicEvents) {
      setVerifyErr("Grant revocato: non puoi validare o modificare eventi.");
      return;
    }

    if (!operatorSession?.id) {
      setVerifyErr("Nessun operatore attivo su questa postazione. Attivalo dal menu professionisti.");
      return;
    }

    setVerifyingId(eventId);
    setVerifyErr(null);

    try {
      const res = await fetch("/api/clinic-events/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await buildClinicWriteHeaders()),
        },
        body: JSON.stringify({ eventIds: [eventId], ids: [eventId] }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVerifyErr(json?.error || "Errore durante la validazione.");
        return;
      }

      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                verified_at: new Date().toISOString(),
                verified_by_user_id: currentUserId,
                verified_by_label: operatorSession.activeOperatorLabel || "Veterinario",
              }
            : e
        )
      );

      await loadClinicEvents();
      await loadFilesCount();
      await refreshOperatorSession();
    } catch {
      setVerifyErr("Errore di rete durante la validazione.");
    } finally {
      setVerifyingId(null);
    }
  }

  function isEventVerified(ev: ClinicEventRow) {
    return hasVerificationAudit(ev) || ev.source === "professional" || ev.source === "veterinarian";
  }

  const pendingIds = useMemo(() => {
    return events.filter((e) => !isEventVerified(e)).map((e) => e.id);
  }, [events]);

  const vetFilterOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        events
          .map((ev) => getEventAuthorLabel(ev))
          .filter((v) => typeof v === "string" && v.trim().length > 0)
      )
    ).sort((a, b) => a.localeCompare(b, "it"));
    return names;
  }, [events]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function selectAllPending() {
    setSelectedIds(new Set(pendingIds));
  }

  async function verifyMany(idsToVerify: string[]) {
    if (!id || idsToVerify.length === 0) return;
    if (!canWriteClinicEvents) {
      setVerifyErr("Grant revocato: non puoi validare o modificare eventi.");
      return;
    }

    if (!operatorSession?.id) {
      setVerifyErr("Nessun operatore attivo su questa postazione. Attivalo dal menu professionisti.");
      return;
    }

    setBulkVerifying(true);
    setVerifyErr(null);

    try {
      const res = await fetch("/api/clinic-events/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await buildClinicWriteHeaders()),
        },
        body: JSON.stringify({ eventIds: idsToVerify, ids: idsToVerify }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVerifyErr(json?.error || "Errore durante la validazione.");
        return;
      }

      const nowIso = new Date().toISOString();
      setEvents((prev) =>
        prev.map((e) =>
          idsToVerify.includes(e.id)
            ? {
                ...e,
                verified_at: nowIso,
                verified_by_user_id: currentUserId,
                verified_by_label: operatorSession.activeOperatorLabel || "Veterinario",
              }
            : e
        )
      );

      clearSelection();
      await loadClinicEvents();
      await loadFilesCount();
      await refreshOperatorSession();
    } catch {
      setVerifyErr("Errore di rete durante la validazione.");
    } finally {
      setBulkVerifying(false);
    }
  }

  function canEditOrDelete(ev: ClinicEventRow) {
    if (!canWriteClinicEvents) return false;
    if (!operatorSession?.activeUserId) return false;
    if (!ev.created_by_user_id) return false;
    return ev.created_by_user_id === operatorSession.activeUserId;
  }

  async function updateDetailEvent() {
    if (!detailEvent) return;
    if (!canWriteClinicEvents) {
      setModalErr("Grant revocato: non puoi modificare eventi.");
      return;
    }

    if (!operatorSession?.id) {
      setModalErr("Nessun operatore attivo su questa postazione. Attivalo dal menu professionisti.");
      return;
    }

    setUpdating(true);
    setModalErr(null);

    try {
      const res = await fetch("/api/clinic-events/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await buildClinicWriteHeaders()),
        },
        body: JSON.stringify({
          id: detailEvent.id,
          title: editTitle.trim(),
          type: editType,
          eventDate: editDate,
          description: editDesc.trim() || null,
          therapyStartDate: editType === "therapy" ? editTherapyStartDate || null : null,
          therapyEndDate: editType === "therapy" ? editTherapyEndDate || null : null,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalErr(json?.error || "Errore durante la modifica.");
        return;
      }

      const updated = json?.event as ClinicEventRow | undefined;
      if (updated) {
        setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        setDetailEvent(updated);
      }

      setIsEditing(false);
      setDeleteConfirm(false);
      await loadClinicEvents();
      await loadFilesCount();
      await refreshOperatorSession();
    } catch {
      setModalErr("Errore di rete durante la modifica.");
    } finally {
      setUpdating(false);
    }
  }

  async function deleteDetailEvent() {
    if (!detailEvent) return;
    if (!canWriteClinicEvents) {
      setModalErr("Grant revocato: non puoi eliminare eventi.");
      return;
    }

    if (!operatorSession?.id) {
      setModalErr("Nessun operatore attivo su questa postazione. Attivalo dal menu professionisti.");
      return;
    }

    setDeleting(true);
    setModalErr(null);

    try {
      const res = await fetch("/api/clinic-events/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await buildClinicWriteHeaders()),
        },
        body: JSON.stringify({ id: detailEvent.id }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalErr(json?.error || "Errore durante l’eliminazione.");
        return;
      }

      setEvents((prev) => prev.filter((e) => e.id !== detailEvent.id));
      setDetailEvent(null);
      setIsEditing(false);
      setDeleteConfirm(false);
      await loadClinicEvents();
      await loadFilesCount();
      await refreshOperatorSession();
    } catch {
      setModalErr("Errore di rete durante l’eliminazione.");
    } finally {
      setDeleting(false);
    }
  }

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();

    let base = (() => {
      if (filter === "all") return events;
      if (filter === "weight") return (events || []).filter((e) => extractWeightKg(e) !== null);
      if (filter === "document") {
        return (events || []).filter((e) => {
          const hasFiles = (filesCountByEventId?.[e.id] ?? 0) > 0;
          return hasFiles;
        });
      }
      return (events || []).filter((e) => e.type === filter);
    })();

    if (vetFilter !== "all") {
      base = base.filter((e) => getEventAuthorLabel(e) === vetFilter);
    }

    if (!q) return base;

    return base.filter((e) => {
      const hay = [e.title, e.description, e.type, e.verified_by_label, getEventAuthorLabel(e)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return hay.includes(q);
    });
  }, [events, filter, filesCountByEventId, search, vetFilter]);

  const groupedEvents = useMemo(() => {
    const groups: Array<{ key: string; label: string; events: ClinicEventRow[] }> = [];
    const map = new Map<string, ClinicEventRow[]>();

    for (const ev of filteredEvents) {
      const key = (ev.event_date || "").slice(0, 10) || "unknown";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }

    for (const [key, rows] of map.entries()) {
      groups.push({
        key,
        label: formatDayGroupLabel(key),
        events: rows,
      });
    }

    groups.sort((a, b) => (a.key < b.key ? 1 : -1));
    return groups;
  }, [filteredEvents]);

  const flattenedShownEvents = useMemo(() => {
    return filteredEvents.slice(0, visibleCount);
  }, [filteredEvents, visibleCount]);

  const shownEventIds = useMemo(
    () => new Set(flattenedShownEvents.map((e) => e.id)),
    [flattenedShownEvents]
  );

  const shownGroupedEvents = useMemo(() => {
    return groupedEvents
      .map((g) => ({
        ...g,
        events: g.events.filter((e) => shownEventIds.has(e.id)),
      }))
      .filter((g) => g.events.length > 0);
  }, [groupedEvents, shownEventIds]);

  const hasMore = flattenedShownEvents.length < filteredEvents.length;
  const imagingUsage = useMemo(() => {
    const sizes = new Map<string, number>();
    let unknown = 0;
    for (const event of events) {
      const files = event.meta?.imaging?.files;
      if (!Array.isArray(files)) continue;
      for (const file of files) {
        const key = file?.path || file?.id;
        const size = file?.size;
        if (!key || typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) {
          unknown++;
          continue;
        }
        sizes.set(key, Math.max(sizes.get(key) || 0, size));
      }
    }
    return { bytes: Array.from(sizes.values()).reduce((sum, size) => sum + size, 0), count: sizes.size, unknown };
  }, [events]);
  const canSave = canWriteClinicEvents && !saving && !!newDate && !!newType && !!operatorSession?.id;

  const detailInitialSnapshot = useMemo(() => {
    if (!detailEvent) return "";
    return JSON.stringify({
      title: (detailEvent.title || "").trim(),
      type: detailEvent.type,
      eventDate: (detailEvent.event_date || "").slice(0, 10),
      description: (detailEvent.description || "").trim(),
      therapyStartDate: extractTherapyStartDate(detailEvent) || "",
      therapyEndDate: extractTherapyEndDate(detailEvent) || "",
    });
  }, [detailEvent]);

  const detailDraftSnapshot = useMemo(() => {
    return JSON.stringify({
      title: editTitle.trim(),
      type: editType,
      eventDate: editDate,
      description: editDesc.trim(),
      therapyStartDate: editType === "therapy" ? editTherapyStartDate || "" : "",
      therapyEndDate: editType === "therapy" ? editTherapyEndDate || "" : "",
    });
  }, [editDate, editDesc, editTherapyEndDate, editTherapyStartDate, editTitle, editType]);

  const isDetailDirty = isEditing && !!detailEvent && detailInitialSnapshot !== detailDraftSnapshot;

  function resetEditStateFromEvent(ev: ClinicEventRow | null) {
    setEditTitle(ev?.title || "");
    setEditType(ev?.type || "visit");
    setEditDate((ev?.event_date || "").slice(0, 10));
    setEditDesc(ev?.description || "");
    setEditTherapyStartDate(extractTherapyStartDate(ev) || "");
    setEditTherapyEndDate(extractTherapyEndDate(ev) || "");
  }

  function closeDetailModal() {
    setDetailEvent(null);
    setIsEditing(false);
    setDeleteConfirm(false);
    setModalErr(null);
    setShareLoadingByFileId({});
    setShareLinkByFileId({});
    setShareExpiresAtByFileId({});
    setShareCopiedByFileId({});
    setShareErrorByFileId({});
  }

  if (!accessChecked) {
    return (
      <div className="space-y-6">
        <div className="text-sm">
          <span className="font-semibold text-[#6f7d91]">Verifica accesso clinica…</span>
        </div>

        <section className="overflow-hidden rounded-[2rem] border border-[#dde4ec] bg-white shadow-[0_18px_45px_rgba(42,56,86,0.07)]">
          <div className="border-b border-[#e3e9f0] bg-[linear-gradient(180deg,#f8fbff_0%,#ffffff_100%)] px-5 py-5 md:px-6">
            <div className="h-5 w-44 rounded bg-[#dfe7f0]" />
            <div className="mt-3 h-8 w-72 rounded bg-[#e9eff6]" />
            <div className="mt-2 h-4 w-full max-w-3xl rounded bg-[#eef3f8]" />
          </div>

          <div className="grid gap-4 px-5 py-5 md:grid-cols-3 md:px-6">
            <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
              <div className="h-3 w-20 rounded bg-[#dfe7f0]" />
              <div className="mt-2 h-4 w-28 rounded bg-[#eef3f8]" />
            </div>
            <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4">
              <div className="h-3 w-28 rounded bg-[#dfe7f0]" />
              <div className="mt-2 h-4 w-36 rounded bg-[#eef3f8]" />
            </div>
            <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4">
              <div className="h-3 w-24 rounded bg-[#dfe7f0]" />
              <div className="mt-2 h-4 w-40 rounded bg-[#eef3f8]" />
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-sm">
        <Link
          href={`/professionisti/animali/${id}`}
          className="font-semibold text-[#5f708a] hover:text-[#30486f]"
        >
          ← Torna alla scheda
        </Link>
      </div>

      <section className="overflow-hidden rounded-[2rem] border border-[#dde4ec] bg-white shadow-[0_18px_45px_rgba(42,56,86,0.07)]">
        <div className="border-b border-[#e3e9f0] bg-[linear-gradient(180deg,#f8fbff_0%,#ffffff_100%)] px-5 py-5 md:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                Cartella clinica professionale
              </div>
              <h1 className="mt-3 text-xl font-semibold tracking-[-0.03em] text-[#30486f] md:text-2xl">
                {animal?.name || "Animale"} <span className="text-[#9aa8bb]">•</span>{" "}
                <span className="text-[#5f708a]">
                  {animal?.species || "Specie non disponibile"}
                  {animal?.breed ? ` • ${animal.breed}` : ""}
                </span>
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-[#5f708a]">
                Timeline cronologica, validazione eventi, allegati, promemoria e collaborazione tra
                professionisti.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                onClick={() => {
                  if (!animal?.id) return;
                  router.push(`/professionisti/animali/${animal.id}/consulto`);
                }}
              >
                Condividi cartella
              </button>

              {isVet ? (
                <Link
                  href={`/professionisti/animali/${id}/verifica`}
                  className="rounded-full bg-[#30486f] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(48,72,111,0.18)] transition hover:bg-[#263b59]"
                >
                  Validazione
                </Link>
              ) : (
                <span className="rounded-full border border-[#e3e9f0] bg-[#fbfdff] px-4 py-2.5 text-sm font-semibold text-[#6f7d91]">
                  Validazione riservata ai vet
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-4 px-5 py-5 md:grid-cols-4 md:px-6">
          <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f7d91]">
              Animale
            </div>
            <div className="mt-2 text-sm font-semibold text-[#30486f]">{animal?.name || "—"}</div>
            <div className="mt-1 text-sm text-[#5f708a]">
              {animal?.species || "—"}
              {animal?.breed ? ` • ${animal.breed}` : ""}
            </div>
          </div>

          <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f7d91]">
              Microchip / Codice
            </div>
            <div className="mt-2 break-all text-sm font-semibold text-[#30486f]">
              {normalizeChip(animal?.chip_number) || "Non disponibile"}
            </div>
            <div className="mt-1 text-xs text-[#6f7d91]">
              Identificazione rapida per accesso clinico e verifica.
            </div>
          </div>

          <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f7d91]">
              Proprietario
            </div>

            <div className="mt-2 text-sm font-semibold text-[#30486f]">
              {animal?.owner_name || "Non disponibile"}
            </div>

            <div className="mt-1 text-sm text-[#5f708a]">
              Email: {animal?.owner_email || "—"}
            </div>

            <div className="mt-1 text-sm text-[#5f708a]">
              Telefono: {animal?.owner_phone || "—"}
            </div>
          </div>

          <div className="rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f7d91]">
              Operatore attivo
            </div>

            <div className="mt-2 text-sm font-semibold text-[#30486f]">
              {operatorSession?.activeOperatorLabel || "Non attivo"}
            </div>

            <div className="mt-1 text-xs text-[#6f7d91]">
              Postazione: <span className="font-mono">{workstationKey || "—"}</span>
            </div>

            <div className="mt-1 text-xs text-[#6f7d91]">
              {operatorSession?.expiresAt
                ? `Sessione valida fino a ${formatDateIT(operatorSession.expiresAt)}`
                : "Attiva l’operatore dal menu professionisti"}
            </div>
          </div>
        </div>
      </section>

      {isVet && pendingIds.length > 0 ? (
        <SectionCard title="Validazione rapida" subtitle="Gestione eventi in attesa di validazione.">
          <div className="rounded-[1.3rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-[#5f708a]">
                Eventi in attesa: <span className="font-semibold text-[#30486f]">{pendingIds.length}</span>
                {selectedIds.size > 0 ? (
                  <>
                    {" "}
                    • Selezionati: <span className="font-semibold text-[#30486f]">{selectedIds.size}</span>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff] disabled:opacity-50"
                  disabled={bulkVerifying || !canWriteClinicEvents}
                  onClick={() => selectAllPending()}
                >
                  Seleziona tutti
                </button>

                <button
                  type="button"
                  className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff] disabled:opacity-50"
                  disabled={bulkVerifying || selectedIds.size === 0 || !canWriteClinicEvents}
                  onClick={() => void verifyMany(Array.from(selectedIds))}
                >
                  {bulkVerifying ? "Validazione…" : "Valida selezionati"}
                </button>

                <button
                  type="button"
                  className="rounded-full bg-[#30486f] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(48,72,111,0.18)] transition hover:bg-[#263b59] disabled:opacity-50"
                  disabled={bulkVerifying || !canWriteClinicEvents}
                  onClick={() => void verifyMany(pendingIds)}
                  title="Valida tutti gli eventi in attesa"
                >
                  {bulkVerifying ? "Validazione…" : "Valida tutto"}
                </button>

                {selectedIds.size > 0 ? (
                  <button
                    type="button"
                    className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff] disabled:opacity-50"
                    disabled={bulkVerifying}
                    onClick={() => clearSelection()}
                  >
                    Azzera
                  </button>
                ) : null}
              </div>
            </div>

            <p className="mt-2 text-xs leading-5 text-[#6f7d91]">
              Puoi selezionare i singoli eventi “da validare” direttamente dalla timeline.
            </p>
          </div>
        </SectionCard>
      ) : null}

      {!canWriteClinicEvents ? (
        <div className="rounded-[1.3rem] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Grant revocato: la clinica può leggere solo gli eventi consentiti dall’audit attuale, ma
          non può creare, modificare, validare, eliminare o allegare nuovi file.
        </div>
      ) : null}

      {!operatorSession?.id ? (
        <div className="rounded-[1.3rem] border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
          Nessun operatore attivo su questa postazione. Apri il menu professionisti e attiva
          l’operatore con PIN prima di creare, modificare o validare eventi.
        </div>
      ) : null}

      {!eventsLoading && !eventsErr ? (
        <SectionCard title="Spazio imaging" subtitle="Dimensioni registrate dei file imaging nella cartella di questo animale.">
          <div className="text-2xl font-semibold text-[#30486f]">
            {(imagingUsage.bytes / 1_000_000_000).toLocaleString("it-IT", { maximumFractionDigits: 6 })} GB
          </div>
          <p className="mt-1 text-xs text-[#6f7d91]">
            {imagingUsage.count} file con dimensione nota · {imagingUsage.bytes.toLocaleString("it-IT")} byte
            {imagingUsage.unknown > 0 ? ` · ${imagingUsage.unknown} riferimenti senza dimensione verificabile` : ""}
          </p>
          <p className="mt-1 text-xs text-[#6f7d91]">Indicatore informativo, non fatturabile. Esclude bozze, allegati non imaging e backup.</p>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Nuovo evento clinico"
        subtitle="Inserimento rapido, allegati, imaging e promemoria owner."
      >
        {saveErr ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-6 text-red-800">
            {saveErr}
          </div>
        ) : null}

        {saveOk ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm leading-6 text-emerald-800">
            {saveOk}
          </div>
        ) : null}

        {uploadDrafts.length > 0 ? (
          <div className="rounded-[1.3rem] border border-amber-200 bg-amber-50 p-4">
            <div className="text-sm font-semibold text-amber-900">Upload imaging incompleti</div>

            <div className="mt-3 space-y-3">
              {uploadDrafts.map((draft) => (
                <div
                  key={draft.uploadId}
                  className="rounded-xl border border-amber-200 bg-white px-4 py-3"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#30486f]">
                        {draft.fileName}
                      </div>
                      <div className="mt-1 text-xs text-[#5f708a]">
                        {draft.modality || "Imaging"}
                        {draft.bodyPart ? ` • ${draft.bodyPart}` : ""}
                        {typeof draft.percent === "number" ? ` • ${draft.percent}%` : ""}
                      </div>
                      <div className="mt-1 text-xs text-[#6f7d91]">
                        Ultimo aggiornamento: {formatInsertedAtIT(draft.updatedAt)}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <button
                        type="button"
                        className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff] disabled:opacity-50"
                        disabled={!canWriteClinicEvents}
                        onClick={() => {
                          setNewType("imaging");
                          setNewImagingModality(draft.modality || "RX");
                          setNewImagingBodyPart(draft.bodyPart || "");
                          setResumeHint(
                            `Bozza trovata per "${draft.fileName}". Seleziona il file originale nel campo allegati, se non è già selezionato, poi premi Salva evento.`
                          );
                          setResumeDraft(draft);
                          setSaveErr(null);
                        }}
                      >
                        Riprendi
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-12">
          <label className="block md:col-span-3">
            <span className={FIELD_LABEL_CLASS}>Tipo evento</span>
            <select
              className={FIELD_CLASS}
              value={newType}
              onChange={(e) => { setNewType(e.target.value as ClinicEventType); setResumeDraft(null); setResumeHint(null); }}
              disabled={!canWriteClinicEvents}
            >
              <option value="visit">🩺 Visita</option>
              <option value="vaccine">💉 Vaccinazione</option>
              <option value="exam">🔬 Esame</option>
              <option value="imaging">🖼️ Imaging</option>
              <option value="therapy">💊 Terapia</option>
              <option value="allergy">⚠️ Allergia</option>
              <option value="chronic_condition">📌 Patologia cronica</option>
              <option value="follow_up">🔁 Prossimo ricontrollo</option>
              <option value="surgery">🏥 Intervento chirurgico</option>
              <option value="note">📝 Nota</option>
            </select>
          </label>

          <label className="block md:col-span-2">
            <span className={FIELD_LABEL_CLASS}>Data</span>
            <input
              type="date"
              className={FIELD_CLASS}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              disabled={!canWriteClinicEvents}
            />
          </label>

          <label className="block md:col-span-2">
            <span className={FIELD_LABEL_CLASS}>Peso (kg)</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              className={FIELD_CLASS}
              value={newWeightKg}
              onChange={(e) => setNewWeightKg(e.target.value)}
              placeholder="Es. 12.5"
              disabled={!canWriteClinicEvents}
            />
          </label>

          <label className="block md:col-span-5">
            <span className={FIELD_LABEL_CLASS}>
              {newType === "imaging" ? "File imaging" : "Allegati"}
            </span>
            <input
              ref={imagingInputRef}
              type="file"
              multiple={newType !== "imaging"}
              accept={
                newType === "imaging"
                  ? ".dcm,application/dicom,.dicom,image/jpeg,image/png,application/pdf"
                  : ".pdf,image/jpeg,image/png,image/webp"
              }
              className={FILE_INPUT_CLASS}
              disabled={!canWriteClinicEvents}
              onChange={(e) => {
                const list = Array.from(e.target.files || []);

                if (newType === "imaging" && list.length > 1) {
                  setSaveErr("Per imaging puoi caricare un solo file alla volta.");
                  setNewFiles(list.slice(0, 1));
                  return;
                }

                setSaveErr(null);
                setNewFiles(list);
              }}
            />

            {newType === "imaging" ? (
              <div className="mt-1.5 text-[11px] leading-5 text-[#6f7d91]">
                Formati ammessi imaging: <span className="font-semibold">.dcm, .dicom, PDF, JPG, PNG</span>
              </div>
            ) : (
              <div className="mt-1.5 text-[11px] leading-5 text-[#6f7d91]">
                Formati ammessi: <span className="font-semibold">PDF, JPG, PNG, WEBP</span>
              </div>
            )}

            {newFiles.length > 0 ? (
              <div className="mt-1.5 text-[11px] leading-5 text-[#6f7d91]">
                📎 <span className="font-semibold">{newFiles.length}</span>
                {newType === "imaging" ? ` • ${newFiles[0]?.name || ""}` : ""}
              </div>
            ) : null}

            {resumeHint ? (
              <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                {resumeHint}
                <button type="button" className="ml-2 underline" onClick={(e) => { e.preventDefault(); setResumeDraft(null); setResumeHint(null); setSaveErr(null); }}>Annulla ripresa (nuovo upload)</button>
              </div>
            ) : null}
          </label>

          {newType === "vaccine" ? (
            <div className="grid gap-4 md:col-span-12 md:grid-cols-12">
              <div className="block md:col-span-6">
                <span className={FIELD_LABEL_CLASS}>Vaccini eseguiti</span>
                <div className="mt-1 grid gap-2 rounded-[1rem] border border-[#d7dfe9] bg-[#f8fbff] p-3">
                  {(isCatSpecies(animalSpecies) ? CAT_VACCINES : DOG_VACCINES).map((v) => {
                    const checked = selectedVaccines.includes(v.value);
                    return (
                      <label
                        key={v.value}
                        className="flex items-center gap-2 rounded-xl border border-[#e3e9f0] bg-white px-3 py-2 text-sm text-[#30486f]"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4"
                          checked={checked}
                          onChange={() => toggleSelectedVaccine(v.value)}
                          disabled={!canWriteClinicEvents}
                        />
                        <span>{v.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs leading-5 text-[#6f7d91]">
                  Puoi selezionare più vaccini nello stesso evento.
                </p>
              </div>

              <label className="block md:col-span-3">
                <span className={FIELD_LABEL_CLASS}>Lotto vaccino</span>
                <input
                  type="text"
                  className={FIELD_CLASS}
                  value={vaccineBatch}
                  onChange={(e) => setVaccineBatch(e.target.value)}
                  placeholder="Lotto"
                  disabled={!canWriteClinicEvents}
                />
              </label>

              <label className="block md:col-span-3">
                <span className={FIELD_LABEL_CLASS}>Prossimo richiamo</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={vaccineNextDue}
                  onChange={(e) => setVaccineNextDue(e.target.value)}
                  disabled={!canWriteClinicEvents}
                />
              </label>
            </div>
          ) : null}

          {newType === "therapy" ? (
            <div className="grid gap-4 md:col-span-12 md:grid-cols-12">
              <label className="block md:col-span-6">
                <span className={FIELD_LABEL_CLASS}>Inizio terapia</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={therapyStartDate}
                  onChange={(e) => setTherapyStartDate(e.target.value)}
                  disabled={!canWriteClinicEvents}
                />
              </label>

              <label className="block md:col-span-6">
                <span className={FIELD_LABEL_CLASS}>Fine terapia</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={therapyEndDate}
                  onChange={(e) => setTherapyEndDate(e.target.value)}
                  disabled={!canWriteClinicEvents}
                />
                <p className="mt-1.5 text-xs leading-5 text-[#6f7d91]">
                  Se lasci vuoto, la terapia è considerata in corso.
                </p>
              </label>
            </div>
          ) : null}

          {newType === "imaging" ? (
            <div className="grid gap-4 md:col-span-12 md:grid-cols-12">
              <label className="block md:col-span-4">
                <span className={FIELD_LABEL_CLASS}>Modalità</span>
                <select
                  className={FIELD_CLASS}
                  value={newImagingModality}
                  onChange={(e) => setNewImagingModality(e.target.value)}
                  disabled={!canWriteClinicEvents}
                >
                  <option value="RX">RX</option>
                  <option value="TAC">TAC</option>
                  <option value="RM">RM</option>
                  <option value="ECO">ECO</option>
                </select>
              </label>

              <label className="block md:col-span-8">
                <span className={FIELD_LABEL_CLASS}>Distretto</span>
                <input
                  type="text"
                  className={FIELD_CLASS}
                  value={newImagingBodyPart}
                  onChange={(e) => setNewImagingBodyPart(e.target.value)}
                  placeholder="Es. Torace, Addome, Arto anteriore destro"
                  disabled={!canWriteClinicEvents}
                />
              </label>

              <div className="md:col-span-12 rounded-[1rem] border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                Per gli eventi imaging il file diagnostico va caricato solo qui e verrà salvato su
                storage dedicato Cloudflare.
              </div>
            </div>
          ) : null}

          <label className="block md:col-span-12">
            <span className={FIELD_LABEL_CLASS}>Note cliniche</span>
            <textarea
              className={TEXTAREA_CLASS}
              rows={4}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Dettagli clinici, note, dosaggi, esito, osservazioni..."
              disabled={!canWriteClinicEvents}
            />
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-9 rounded-[1rem] border border-[#e3e9f0] bg-[#f8fbff] px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f7d91]">
              Firma operatore attiva
            </div>
            <div className="mt-2 text-sm font-semibold text-[#30486f]">
              {operatorSession?.activeOperatorLabel || "Nessun operatore attivo"}
            </div>
            <div className="mt-1 text-xs text-[#6f7d91]">
              La firma evento viene presa automaticamente dalla sessione operatore attiva della postazione.
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              className="w-full rounded-[1rem] bg-[#30486f] px-4 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(48,72,111,0.18)] transition hover:bg-[#263b59] disabled:opacity-60"
              disabled={!canSave}
              onClick={() => void saveClinicEvent()}
            >
              {saving
                ? uploadPhase || "Salvataggio…"
                : newType === "imaging"
                  ? "Salva imaging"
                  : "Salva evento"}
            </button>

            {saving && (uploadStatus || uploadProgress > 0 || uploadPauseState !== "off") ? (
              <div className="mt-3 space-y-2">
                {uploadStatus ? (
                  <div className="text-xs font-medium text-[#5f708a]">{uploadStatus}</div>
                ) : null}

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#dfe7f0]">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>

                <div className="text-[11px] text-[#6f7d91]">{uploadProgress}%</div>
                {uploadPauseState !== "off" ? (
                  <div className="space-y-2">
                    <button type="button" className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2 text-sm font-semibold text-[#30486f]"
                      onClick={() => {
                        if (uploadPauseState === "running") {
                          pauseRequested.current = true;
                          setUploadPauseState("requested");
                        } else {
                          releaseUploadPause();
                          setUploadPauseState("running");
                        }
                      }}>
                      {uploadPauseState === "running" ? "Pausa" : "Riprendi"}
                    </button>
                    {uploadPauseState === "requested" ? <p className="text-xs">Pausa richiesta: attendo la conferma del chunk in corso.</p> : null}
                    {uploadPauseState === "paused" ? <p className="text-xs">Upload in pausa. Il file rimane disponibile finché questa pagina resta aperta.</p> : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-[1rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
          <div className="flex items-start justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#30486f]">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={reminderEnabled}
                disabled={!canWriteClinicEvents}
                onChange={(e) => {
                  const v = e.target.checked;
                  setReminderEnabled(v);
                  if (!v) {
                    setRemindAt("");
                    setReminderPresetDays(null);
                  }
                  if (v && !remindAt) {
                    setReminderPresetDays(30);
                    setRemindAt(addDaysISO(newDate, 30));
                  }
                }}
              />
              Imposta promemoria per l’owner
            </label>
            <span className="text-xs text-[#6f7d91]">Email ✅ • Push ⏳</span>
          </div>

          {reminderEnabled ? (
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className={FIELD_LABEL_CLASS}>Data promemoria</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={remindAt}
                  onChange={(e) => {
                    setRemindAt(e.target.value);
                    setReminderPresetDays(null);
                  }}
                  disabled={!canWriteClinicEvents}
                />
              </label>

              <div className="block">
                <span className={FIELD_LABEL_CLASS}>Canali</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="flex items-center gap-2 rounded-full border border-[#d7dfe9] bg-white px-3 py-2 text-sm text-[#30486f]">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={remindEmail}
                      onChange={(e) => setRemindEmail(e.target.checked)}
                      disabled={!canWriteClinicEvents}
                    />
                    Email
                  </label>
                  <span
                    className="flex items-center gap-2 rounded-full border border-[#e3e9f0] bg-[#f3f6fa] px-3 py-2 text-sm text-[#6f7d91]"
                    title="Disponibile quando UNIMALIA diventa web app (PWA)"
                  >
                    Push (in arrivo)
                  </span>
                </div>
              </div>

              {showRecallQuickActions ? (
                <div className="md:col-span-2">
                  <div className="text-xs font-semibold text-[#5f708a]">Suggerisci richiamo</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[15, 30, 180, 365].map((days) => (
                      <button
                        key={days}
                        type="button"
                        disabled={!canWriteClinicEvents}
                        className={
                          reminderPresetDays === days
                            ? "rounded-full border border-[#30486f] bg-[#30486f] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            : "rounded-full border border-[#d7dfe9] bg-white px-3 py-2 text-sm font-semibold text-[#30486f] hover:bg-[#f8fbff] disabled:opacity-50"
                        }
                        onClick={() => onSuggestRecall(days)}
                      >
                        {days === 180 ? "+6 mesi" : days === 365 ? "+12 mesi" : `+${days} giorni`}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {newType === "vaccine" && remindAt ? (
                <p className="text-xs leading-5 text-[#5f708a] md:col-span-2">
                  Nota vaccino: oltre al promemoria alla data impostata, l’owner verrà avvisato
                  anche <span className="font-semibold">15 giorni prima</span>.
                </p>
              ) : null}

              <p className="text-xs leading-5 text-[#5f708a] md:col-span-2">
                Il promemoria verrà inviato <span className="font-semibold">solo al proprietario</span>.
              </p>
            </div>
          ) : null}
        </div>
      </SectionCard>

      {eventsErr ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-6 text-amber-900">
          {eventsErr}
        </div>
      ) : null}

      {verifyErr ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-6 text-red-800">
          {verifyErr}
        </div>
      ) : null}

      <SectionCard
        title="Timeline clinica"
        subtitle="Eventi cronologici, filtri rapidi, allegati e validazione."
        right={
          <div className="rounded-full border border-[#d7dfe9] bg-white px-3 py-1.5 text-xs font-semibold text-[#4f6078]">
            Totali: {events.length} • Filtrati: {filteredEvents.length}
          </div>
        }
      >
        <div className="space-y-4 rounded-[1.4rem] border border-[#e3e9f0] bg-[#fbfdff] p-5">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  className={
                    active
                      ? "rounded-full border border-[#30486f] bg-[#30486f] px-3 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full border border-[#d7dfe9] bg-white px-3 py-1.5 text-xs font-semibold text-[#30486f] hover:bg-[#f8fbff]"
                  }
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <input
              type="text"
              className={FIELD_CLASS}
              placeholder="Cerca in note, descrizione, tipo evento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              className={FIELD_CLASS}
              value={vetFilter}
              onChange={(e) => setVetFilter(e.target.value)}
            >
              <option value="all">Tutti i professionisti</option>
              {vetFilterOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-[1rem] border border-[#e3e9f0] bg-white px-3 py-2 text-xs font-medium text-[#6f7d91]">
              Filtra rapidamente per tipo, testo e professionista.
            </div>
          </div>
        </div>

        {eventsLoading ? (
          <div className="text-sm text-[#5f708a]">Caricamento eventi…</div>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-[1.4rem] border border-dashed border-[#cfd8e3] bg-[#f8fbff] p-6 text-sm leading-6 text-[#5f708a]">
            Nessun evento per questo filtro.
          </div>
        ) : (
          <div className="space-y-5">
            {shownGroupedEvents.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="sticky top-0 z-10 rounded-[1rem] border border-[#e3e9f0] bg-[#f8fbff] px-4 py-2 text-sm font-semibold text-[#30486f]">
                  {group.label}
                </div>

                <div className="flex flex-col gap-2">
                  {group.events.map((ev) => {
                    const isVerified = isEventVerified(ev);
                    const isSelected = selectedIds.has(ev.id);
                    const evKg = extractWeightKg(ev);

                    return (
                      <div
                        key={ev.id}
                        className="cursor-pointer rounded-[1.4rem] border border-[#e3e9f0] bg-white p-4 shadow-[0_8px_22px_rgba(42,56,86,0.04)] transition hover:-translate-y-0.5 hover:border-[#d1dbe6] hover:shadow-[0_14px_30px_rgba(42,56,86,0.07)]"
                        onClick={() => {
                          setDetailEvent(ev);
                          setIsEditing(false);
                          setDeleteConfirm(false);
                          setModalErr(null);
                          resetEditStateFromEvent(ev);
                        }}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-3">
                              {!isVerified && isVet ? (
                                <input
                                  type="checkbox"
                                  className="mt-1 h-4 w-4"
                                  checked={isSelected}
                                  onChange={() => toggleSelect(ev.id)}
                                  disabled={!canWriteClinicEvents}
                                  title="Seleziona per validazione"
                                />
                              ) : null}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6f7d91]">
                                  <span className="rounded-full border border-[#d7dfe9] bg-[#f8fbff] px-2.5 py-1 font-medium text-[#4f6078]">
                                    {eventTypeDisplay(ev.type)}
                                  </span>
                                  <span className="font-medium text-[#4f6078]">
                                    {formatEventDateIT(ev.event_date)}
                                  </span>
                                  {ev.created_at ? (
                                    <span className="text-[#9aa8bb]">
                                      • Inserito il {formatInsertedAtIT(ev.created_at)}
                                    </span>
                                  ) : null}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  {evKg !== null ? (
                                    <span
                                      className="inline-flex items-center rounded-full border border-[#d7dfe9] bg-white px-2.5 py-1 text-xs font-semibold text-[#4f6078]"
                                      title="Peso registrato"
                                    >
                                      ⚖ {formatWeightLabel(evKg)}
                                    </span>
                                  ) : null}

                                  {(filesCountByEventId[ev.id] ?? 0) > 0 ? (
                                    <span
                                      className="inline-flex items-center rounded-full border border-[#d7dfe9] bg-white px-2.5 py-1 text-xs font-semibold text-[#4f6078]"
                                      title={`Allegati: ${filesCountByEventId[ev.id]}`}
                                    >
                                      📎 {filesCountByEventId[ev.id]}
                                    </span>
                                  ) : null}

                                  <span className="inline-flex items-center rounded-full border border-[#d7dfe9] bg-white px-2.5 py-1 text-xs font-medium text-[#4f6078]">
                                    {visibilityLabel(ev.visibility)}
                                  </span>
                                </div>

                                <div className="mt-3 text-sm font-semibold leading-6 text-[#30486f]">
                                  {ev.title || typeLabel(ev.type)}
                                </div>

                                <div className="mt-1 text-xs font-medium text-[#6f7d91]">
                                  {getEventAuthorLabel(ev)}
                                </div>

                                {ev.description ? (
                                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#5f708a]">
                                    {ev.description}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            {isVerified ? (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                                ✓ Validato
                              </span>
                            ) : (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
                                ⏳ Da validare
                              </span>
                            )}

                            {!isVerified && isVet ? (
                              <button
                                type="button"
                                className="rounded-xl bg-[#30486f] px-3 py-2 text-[11px] font-semibold text-white shadow-sm transition hover:bg-[#263b59] disabled:opacity-50"
                                disabled={verifyingId === ev.id || !canWriteClinicEvents}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void verifyEvent(ev.id);
                                }}
                                title="Valida questo evento"
                              >
                                {verifyingId === ev.id ? "Validazione…" : "Valida"}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {hasMore ? (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                  onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}
                >
                  Carica altri
                </button>
              </div>
            ) : null}
          </div>
        )}
      </SectionCard>

      {detailEvent ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white shadow-[0_28px_70px_rgba(0,0,0,0.22)]">
            <div className="p-5 md:p-6">
              {(() => {
                const allowed = detailEvent ? canEditOrDelete(detailEvent) : false;
                const kg = extractWeightKg(detailEvent);

                return (
                  <>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-lg font-semibold leading-6 text-[#30486f]">
                          {detailEvent.title}
                        </h2>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#5f708a]">
                          <span className="rounded-full border border-[#d7dfe9] bg-[#f8fbff] px-2.5 py-1 text-xs font-semibold text-[#4f6078]">
                            {eventTypeDisplay(detailEvent.type)}
                          </span>
                          <span>{formatEventDateIT(detailEvent.event_date)}</span>
                        </div>

                        <div className="mt-2 text-sm font-medium text-[#5f708a]">
                          {getEventAuthorLabel(detailEvent)}
                        </div>

                        <div className="mt-2 text-xs text-[#9aa8bb]">
                          Inserito il {formatInsertedAtIT(detailEvent.created_at)}
                        </div>

                        {kg !== null ? (
                          <div className="mt-3 text-sm leading-6 text-[#5f708a]">
                            <span className="inline-flex items-center rounded-full border border-[#d7dfe9] bg-white px-2.5 py-1 text-xs font-semibold text-[#4f6078]">
                              ⚖ {formatWeightLabel(kg)}
                            </span>
                          </div>
                        ) : null}

                        {detailEvent.type === "therapy" ? (
                          <div className="mt-3 space-y-1.5 text-sm leading-6 text-[#5f708a]">
                            <div>
                              <span className="font-semibold text-[#30486f]">Inizio terapia:</span>{" "}
                              {formatEventDateIT(extractTherapyStartDate(detailEvent))}
                            </div>
                            <div>
                              <span className="font-semibold text-[#30486f]">Fine terapia:</span>{" "}
                              {extractTherapyEndDate(detailEvent)
                                ? formatEventDateIT(extractTherapyEndDate(detailEvent))
                                : "In corso"}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        {!isEditing ? (
                          <>
                            <button
                              type="button"
                              className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff] disabled:opacity-50"
                              disabled={!allowed}
                              onClick={() => {
                                setIsEditing(true);
                                setDeleteConfirm(false);
                              }}
                              title={!allowed ? "Non autorizzato a modificare questo evento" : ""}
                            >
                              Modifica
                            </button>

                            <button
                              type="button"
                              className="rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                              disabled={!allowed}
                              onClick={() => setDeleteConfirm(true)}
                              title={!allowed ? "Non autorizzato a eliminare questo evento" : ""}
                            >
                              Elimina
                            </button>

                            <button
                              type="button"
                              className="rounded-full border border-[#d7dfe9] bg-white px-3.5 py-2 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                              onClick={closeDetailModal}
                            >
                              Chiudi
                            </button>
                          </>
                        ) : (
                          <span className="rounded-full border border-[#d7dfe9] bg-[#f8fbff] px-3 py-2 text-xs font-semibold text-[#4f6078]">
                            Modalità modifica
                          </span>
                        )}
                      </div>
                    </div>

                    {modalErr ? (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-6 text-red-800">
                        {modalErr}
                      </div>
                    ) : null}

                    <div className="mt-6 max-h-[55vh] space-y-4 overflow-y-auto pr-1 text-sm">
                      {!isEditing ? (
                        <>
                          {detailEvent.description ? (
                            <div>
                              <div className="text-xs font-semibold text-[#6f7d91]">Descrizione</div>
                              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#5f708a]">
                                {detailEvent.description}
                              </p>
                            </div>
                          ) : null}

                          {detailEvent.type === "imaging" ? (
                            <div className="rounded-[1.2rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
                              <div className="text-xs font-semibold text-[#6f7d91]">Dati imaging</div>

                              <div className="mt-3 space-y-2 text-sm text-[#5f708a]">
                                <div>
                                  <span className="font-semibold text-[#30486f]">Modalità:</span>{" "}
                                  {detailEvent.meta?.imaging?.modality || "—"}
                                </div>
                                <div>
                                  <span className="font-semibold text-[#30486f]">Distretto:</span>{" "}
                                  {detailEvent.meta?.imaging?.body_part || "—"}
                                </div>
                                <div>
                                  <span className="font-semibold text-[#30486f]">Viewer DICOM:</span>{" "}
                                  {detailEvent.meta?.imaging?.files?.some((f) => !!f?.orthanc?.viewer_url || !!f?.id)
                                    ? "Disponibile"
                                    : "Non disponibile"}
                                </div>
                                {detailEvent.meta?.imaging?.files?.[0]?.orthanc?.study_instance_uid ? (
                                  <div>
                                    <span className="font-semibold text-[#30486f]">Study UID:</span>{" "}
                                    <span className="break-all font-mono text-xs">
                                      {detailEvent.meta.imaging.files[0].orthanc.study_instance_uid}
                                    </span>
                                  </div>
                                ) : null}
                              </div>

                              {Array.isArray(detailEvent.meta?.imaging?.files) &&
                              detailEvent.meta.imaging.files.length > 0 ? (
                                <div className="mt-4 space-y-3">
                                  {detailEvent.meta.imaging.files.map((file) => {
                                    const isImage =
                                      file.mime?.startsWith("image/") ||
                                      file.name?.toLowerCase().endsWith(".jpg") ||
                                      file.name?.toLowerCase().endsWith(".png");

                                    const fileId = String(file?.id || file?.path || "");
                                    const hasDirectViewerUrl = !!String(file?.orthanc?.viewer_url || "").trim();
                                    const hasFallbackViewer = !!String(file?.id || "").trim();
                                    const canOpenViewer = hasDirectViewerUrl || hasFallbackViewer;
                                    const shareUrl = shareLinkByFileId[fileId];
                                    const shareExpiresAt = shareExpiresAtByFileId[fileId];
                                    const isShareLoading = !!shareLoadingByFileId[fileId];
                                    const isCopied = !!shareCopiedByFileId[fileId];
                                    const shareError = shareErrorByFileId[fileId];

                                    return (
                                      <div
                                        key={file.id || file.path}
                                        className="rounded-xl border border-[#e3e9f0] bg-white p-3"
                                      >
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <div className="truncate text-sm font-semibold text-[#30486f]">
                                              {file.name || "File imaging"}
                                            </div>

                                            <div className="mt-1 text-xs text-[#6f7d91]">
                                              {file.mime || "mime sconosciuto"}
                                              {typeof file.size === "number"
                                                ? ` • ${Math.round(file.size / 1024)} KB`
                                                : ""}
                                            </div>

                                            {file?.orthanc ? (
                                              <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                                                Viewer DICOM disponibile
                                              </div>
                                            ) : null}

                                            {shareUrl ? (
                                              <div className="mt-2 break-all text-[11px] leading-5 text-[#5f708a]">
                                                <span className="font-semibold text-[#30486f]">
                                                  Link condivisibile:
                                                </span>{" "}
                                                {shareUrl}
                                              </div>
                                            ) : null}

                                            {shareExpiresAt ? (
                                              <div className="mt-1 text-[11px] text-[#6f7d91]">
                                                Valido fino al {formatShareExpiry(shareExpiresAt)}
                                              </div>
                                            ) : null}

                                            {shareError ? (
                                              <div className="mt-2 text-[11px] font-medium text-red-600">
                                                {shareError}
                                              </div>
                                            ) : null}

                                            {isCopied ? (
                                              <div className="mt-2 text-[11px] font-semibold text-emerald-700">
                                                Link copiato negli appunti
                                              </div>
                                            ) : null}
                                          </div>

                                          <div className="shrink-0 space-y-2">
                                            <button
                                              type="button"
                                              className="block w-full rounded-xl bg-[#30486f] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#263b59]"
                                              onClick={() =>
                                                void openImagingViewerOrFile(detailEvent.id, file)
                                              }
                                              title={
                                                canOpenViewer
                                                  ? "Apri direttamente lo studio DICOM"
                                                  : "Apri file imaging"
                                              }
                                            >
                                              {canOpenViewer ? "Apri viewer" : "Apri"}
                                            </button>

                                            <button
                                              type="button"
                                              className="block w-full rounded-xl border border-[#d7dfe9] bg-white px-3 py-2 text-xs font-semibold text-[#30486f]"
                                              disabled={isShareLoading || !file?.orthanc?.study_instance_uid}
                                              onClick={() =>
                                                void createImagingShareLink(
                                                  detailEvent.id,
                                                  detailEvent.animal_id,
                                                  file
                                                )
                                              }
                                            >
                                              {isShareLoading ? "Creazione..." : "Crea link"}
                                            </button>

                                            <button
                                              type="button"
                                              className="block w-full rounded-xl border border-[#d7dfe9] bg-white px-3 py-2 text-xs font-semibold text-[#30486f] disabled:opacity-50"
                                              disabled={!shareUrl}
                                              onClick={() => void copyImagingShareLink(file)}
                                            >
                                              Copia link
                                            </button>

                                            <a
                                              href="#"
                                              onClick={async (e) => {
                                                e.preventDefault();

                                                const res = await fetch("/api/clinic/imaging/download", {
                                                  method: "POST",
                                                  headers: {
                                                    "Content-Type": "application/json",
                                                    ...(await authHeaders()),
                                                  },
                                                  body: JSON.stringify({
                                                    eventId: detailEvent.id,
                                                    filePath: file.path,
                                                  }),
                                                });

                                                const json = await res.json().catch(() => ({}));

                                                if (!res.ok || !json?.url) {
                                                  alert("Errore download file");
                                                  return;
                                                }

                                                const link = document.createElement("a");
                                                link.href = json.url;
                                                link.download = file.name || "imaging";
                                                document.body.appendChild(link);
                                                link.click();
                                                link.remove();
                                              }}
                                              className="block text-center text-xs font-semibold text-blue-600 hover:underline"
                                            >
                                              Scarica file
                                            </a>
                                          </div>
                                        </div>

                                        {isImage ? (
                                          <div className="mt-3 rounded-lg border border-dashed border-[#d7dfe9] bg-[#f8fbff] px-3 py-3 text-xs text-[#6f7d91]">
                                            Anteprima inline non ancora disponibile. Usa “Apri viewer” o “Scarica file”.
                                          </div>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="mt-3 text-xs text-[#5f708a]">
                                  Nessun file imaging associato.
                                </div>
                              )}
                            </div>
                          ) : null}

                          <div className="rounded-[1.2rem] border border-[#e3e9f0] bg-white p-4">
                            <div className="text-xs font-semibold text-[#6f7d91]">Allegati</div>

                            {detailFilesLoading ? (
                              <div className="mt-2 text-xs text-[#5f708a]">Caricamento...</div>
                            ) : detailFiles.length === 0 ? (
                              <div className="mt-2 text-xs text-[#5f708a]">Nessun allegato.</div>
                            ) : (
                              <ul className="mt-3 space-y-2">
                                {detailFiles.map((f) => (
                                  <li
                                    key={f.id}
                                    className="rounded-xl border border-[#e3e9f0] bg-[#f8fbff] px-3 py-2 text-sm text-[#30486f]"
                                  >
                                    {f.filename}
                                  </li>
                                ))}
                              </ul>
                            )}

                            <label className="mt-4 block">
                              <span className={FIELD_LABEL_CLASS}>Aggiungi allegati</span>
                              <input
                                type="file"
                                multiple
                                className={FILE_INPUT_CLASS}
                                disabled={!canWriteClinicEvents || !allowed}
                                onChange={async (e) => {
                                  const files = Array.from(e.target.files || []);
                                  if (!files.length) return;

                                  const fd = new FormData();
                                  fd.append("eventId", String(detailEvent.id));
                                  fd.append("animalId", String(detailEvent.animal_id));
                                  for (const f of files) fd.append("files", f);

                                  const uploadRes = await fetch("/api/clinic-events/files/upload", {
                                    method: "POST",
                                    headers: {
                                      ...(await buildClinicWriteHeaders()),
                                    },
                                    body: fd,
                                  });

                                  const uploadJson = await uploadRes.json().catch(() => ({}));

                                  if (uploadRes.ok) {
                                    const uploadedFiles = Array.isArray(uploadJson?.files)
                                      ? uploadJson.files
                                      : [];
                                    // Update timeline badge immediately
                                    setFilesCountByEventId((prev) => ({
                                      ...prev,
                                      [detailEvent.id]: Math.max(
                                        prev[detailEvent.id] ?? 0,
                                        (detailFiles?.length ?? 0) + uploadedFiles.length
                                      ),
                                    }));
                                  }

                                  await loadClinicEvents();
                                  await loadFilesCount();

                                  try {
                                    const res = await fetch(
                                      `/api/clinic-events/files/list?eventId=${encodeURIComponent(detailEvent.id)}`,
                                      {
                                        cache: "no-store",
                                        headers: {
                                          ...(await authHeaders()),
                                        },
                                      }
                                    );
                                    const j = await res.json().catch(() => ({}));
                                    const refreshedFiles = (j?.files as DetailFile[]) ?? [];
                                    setDetailFiles(refreshedFiles);
                                    setFilesCountByEventId((prev) => ({
                                      ...prev,
                                      [detailEvent.id]: refreshedFiles.length,
                                    }));
                                  } catch {
                                    // no-op
                                  } finally {
                                    e.currentTarget.value = "";
                                  }
                                }}
                              />
                            </label>
                          </div>

                          <div className="rounded-[1.2rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
                            <div className="text-xs font-semibold text-[#6f7d91]">
                              Stato validazione
                            </div>
                            {isEventVerified(detailEvent) ? (
                              <div className="mt-2 font-semibold text-emerald-700">
                                ✓ Validato{" "}
                                {detailEvent.verified_by_label
                                  ? `da ${detailEvent.verified_by_label}`
                                  : ""}
                              </div>
                            ) : (
                              <div className="mt-2 font-semibold text-amber-700">
                                ⏳ In attesa di validazione
                              </div>
                            )}
                          </div>

                          <div className="rounded-[1.2rem] border border-[#e3e9f0] bg-white p-4">
                            <div className="text-xs font-semibold text-[#6f7d91]">
                              Meta informazioni
                            </div>
                            <div className="mt-2 space-y-1.5 text-xs leading-5 text-[#5f708a]">
                              <div>
                                ID evento: <span className="font-mono">{detailEvent.id}</span>
                              </div>
                              <div>Visibilità: {visibilityLabel(detailEvent.visibility)}</div>
                              <div>Fonte: {detailEvent.source}</div>
                              <div>Registrato da: {getEventAuthorLabel(detailEvent)}</div>
                              <div>
                                Operatore attivo:{" "}
                                <span className="font-mono">
                                  {String(detailEvent.meta?.active_operator_label || "—")}
                                </span>
                              </div>
                              <div>
                                Sessione operatore:{" "}
                                <span className="font-mono">
                                  {String(detailEvent.meta?.operator_session_id || "—")}
                                </span>
                              </div>
                              <div>
                                Signature mode:{" "}
                                <span className="font-mono">
                                  {String(detailEvent.meta?.signature_mode || "—")}
                                </span>
                              </div>
                              <div>
                                Creato da user:{" "}
                                <span className="font-mono">
                                  {detailEvent.created_by_user_id || "—"}
                                </span>
                              </div>
                              <div>
                                Verificato da user:{" "}
                                <span className="font-mono">
                                  {detailEvent.verified_by_user_id || "—"}
                                </span>
                              </div>
                              <div>
                                Verificato da org:{" "}
                                <span className="font-mono">
                                  {detailEvent.verified_by_organization_id || "—"}
                                </span>
                              </div>
                              <div>
                                Verificato da member:{" "}
                                <span className="font-mono">
                                  {detailEvent.verified_by_member_id || "—"}
                                </span>
                              </div>
                              {detailEvent.verified_by_label ? (
                                <div>Label verifica: {detailEvent.verified_by_label}</div>
                              ) : null}
                              {detailEvent.verified_at ? (
                                <div>Validato il: {formatDateIT(detailEvent.verified_at)}</div>
                              ) : null}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="rounded-[1.2rem] border border-[#e3e9f0] bg-[#f8fbff] p-4">
                          <div className="text-xs font-semibold text-[#6f7d91]">Modifica evento</div>

                          <div className="mt-5 grid gap-4 md:grid-cols-2">
                            <label className="block md:col-span-2">
                              <span className={FIELD_LABEL_CLASS}>Titolo</span>
                              <input
                                type="text"
                                className={FIELD_CLASS}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                              />
                            </label>

                            <label className="block">
                              <span className={FIELD_LABEL_CLASS}>Tipo</span>
                              <select
                                className={FIELD_CLASS}
                                value={editType}
                                onChange={(e) => setEditType(e.target.value as ClinicEventType)}
                              >
                                <option value="visit">🩺 Visita</option>
                                <option value="vaccine">💉 Vaccinazione</option>
                                <option value="exam">🔬 Esame</option>
                                <option value="imaging">🖼️ Imaging</option>
                                <option value="therapy">💊 Terapia</option>
                                <option value="allergy">⚠️ Allergia</option>
                                <option value="chronic_condition">📌 Patologia cronica</option>
                                <option value="follow_up">🔁 Prossimo ricontrollo</option>
                                <option value="surgery">🏥 Intervento chirurgico</option>
                                <option value="note">📝 Nota</option>
                              </select>
                            </label>

                            <label className="block">
                              <span className={FIELD_LABEL_CLASS}>Data</span>
                              <input
                                type="date"
                                className={FIELD_CLASS}
                                value={editDate}
                                onChange={(e) => setEditDate(e.target.value)}
                              />
                            </label>

                            {editType === "therapy" ? (
                              <>
                                <label className="block">
                                  <span className={FIELD_LABEL_CLASS}>Inizio terapia</span>
                                  <input
                                    type="date"
                                    className={FIELD_CLASS}
                                    value={editTherapyStartDate}
                                    onChange={(e) => setEditTherapyStartDate(e.target.value)}
                                  />
                                </label>

                                <label className="block">
                                  <span className={FIELD_LABEL_CLASS}>Fine terapia</span>
                                  <input
                                    type="date"
                                    className={FIELD_CLASS}
                                    value={editTherapyEndDate}
                                    onChange={(e) => setEditTherapyEndDate(e.target.value)}
                                  />
                                </label>
                              </>
                            ) : null}

                            <label className="block md:col-span-2">
                              <span className={FIELD_LABEL_CLASS}>Descrizione</span>
                              <textarea
                                className={TEXTAREA_CLASS}
                                rows={4}
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                              />
                            </label>
                          </div>

                          <p className="mt-3 text-xs leading-5 text-[#6f7d91]">
                            Nota: il peso è salvato in “meta” e non è ancora modificabile da questa schermata.
                          </p>
                        </div>
                      )}

                      {deleteConfirm ? (
                        <div className="rounded-[1.2rem] border border-red-200 bg-red-50 p-4">
                          <div className="text-sm font-semibold text-red-800">
                            Conferma eliminazione
                          </div>
                          <p className="mt-1 text-sm leading-6 text-red-800">
                            Vuoi eliminare questo evento? L’azione sarà tracciata nello storico.
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                              onClick={() => setDeleteConfirm(false)}
                              disabled={deleting}
                            >
                              Chiudi
                            </button>
                            <button
                              type="button"
                              className="rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                              disabled={!allowed || deleting}
                              onClick={() => void deleteDetailEvent()}
                            >
                              {deleting ? "Eliminazione…" : "Conferma eliminazione"}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
                      {isEditing ? (
                        isDetailDirty ? (
                          <>
                            <button
                              type="button"
                              className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                              onClick={() => {
                                resetEditStateFromEvent(detailEvent);
                                setIsEditing(false);
                                setDeleteConfirm(false);
                                setModalErr(null);
                              }}
                              disabled={updating}
                            >
                              Annulla modifiche
                            </button>
                            <button
                              type="button"
                              className="rounded-full bg-[#30486f] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(48,72,111,0.18)] transition hover:bg-[#263b59] disabled:opacity-60"
                              disabled={!allowed || updating || !editTitle.trim() || !editDate}
                              onClick={() => void updateDetailEvent()}
                            >
                              {updating ? "Salvataggio…" : "Salva e chiudi"}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                            onClick={closeDetailModal}
                          >
                            Chiudi
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          className="rounded-full border border-[#d7dfe9] bg-white px-4 py-2.5 text-sm font-semibold text-[#30486f] transition hover:bg-[#f8fbff]"
                          onClick={closeDetailModal}
                        >
                          Chiudi
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}