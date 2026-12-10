import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/context/AuthContext";
import {
  profileClaimFixes,
  setHouseholdPanic,
  writeProfileClaims,
} from "@/lib/householdSetup";
import { GUEST_LEAD_HOURS, GUEST_TAIL_HOURS } from "@/config/guests";
import { toast } from "sonner";
import { useHousehold } from "@/context/HouseholdContext";
import { useGuestCalendarSync } from "@/hooks/useGuestCalendarSync";
import { byCreatedAt, useSyncedList } from "@/hooks/useSyncedList";
import { useVisibilityList } from "@/hooks/useVisibilityList";
import {
  normalizeLaundryProgram,
  normalizeTodo,
  normalizeTodoFolder,
} from "@/lib/appStorage";
import {
  normalizeSyncedTask,
  normalizeSyncedZadanie,
} from "@/lib/choreStorage";
import type { ChoreItemAddInput, ZadanieAddInput } from "@/lib/choreItemForm";
import {
  applyZadanieThresholds,
  choreStatusFromLinkedZadania,
  thresholdStatus,
} from "@/lib/choreZadaniaStatus";
import { normalizeAssignedTo } from "@/lib/choreAssignees";
import { advanceRotationPast, withoutPerson } from "@/lib/rotation";
import {
  assigneesWithAbsences,
  dayKey,
  effectiveDaysSince,
  normalizeAbsence,
} from "@/lib/absence";
import { recordCompletion } from "@/lib/completions";
import { zadanieWeight } from "@/config/choreWeight";
import { resolveChoreWeights } from "@/config/choreWeight";
import { resolveLinkedZadania } from "@/lib/zadania";
import { applyScheduleToTask, DEFAULT_SCHEDULE } from "@/lib/choreRecurrence";
import {
  normalizeTaskImportance,
  PANIC_GUESTS_MIN_IMPORTANCE,
  resolveImportance,
} from "@/lib/choreImportance";
import { isGuestsModeMust, isPanicGuestsMust } from "@/lib/choreSort";
import {
  applyTodoToggle,
  buildTodoFolder,
  buildTodoItem,
  isTodoOpen,
  todoInFolder,
  type TodoAddInput,
} from "@/lib/todoHelpers";
import {
  buildLaundryProgram,
  type LaundryAddInput,
} from "@/lib/laundryHelpers";
import type {
  Absence,
  ChoreRoom,
  GuestPlan,
  IssueStatus,
  LaundryProgram,
  MapPin,
  MapPoint,
  PanicState,
  RecurrenceSchedule,
  SmartHomeDevice,
  Status,
  Task,
  TaskImportance,
  TaskMapShape,
  TaskRecurrence,
  TurnRotation,
  ItemVisibility,
  TodoFolder,
  TodoItem,
  User,
  Zadanie,
} from "@/types";

interface AppState {
  users: User[];
  tasks: Task[];
  zadania: Zadanie[];
  todos: TodoItem[];
  todoFolders: TodoFolder[];
  laundryPrograms: LaundryProgram[];
  devices: SmartHomeDevice[];
  guestsMode: boolean;
  guestCalendarHint: string | null;
  guestPlans: GuestPlan[];
  panic: PanicState | null;
  /** Nieobecności i wyjazdy domowników */
  absences: Absence[];
  /** Kto ma dziś obowiązek — z kolejką i nieobecnościami */
  assigneesOf: (item: Task | Zadanie) => string[];

  // derived helpers
  daysSince: (iso: string) => number;
  statusOf: (item: Task | Zadanie) => Status;
  visibleTasks: Task[];
  visibleZadania: Zadanie[];
  alertCount: number;

  // actions
  completeTask: (id: string, completedBy?: string | null) => void;
  completeZadanie: (id: string, completedBy?: string) => void;
  toggleUserHeavyDay: (userId: string) => void;
  setGuestsMode: (v: boolean) => void;
  addGuestPlan: (plan: Omit<GuestPlan, "id">) => string;
  updateGuestPlan: (plan: GuestPlan) => void;
  removeGuestPlan: (id: string) => void;
  addAbsence: (absence: Omit<Absence, "id">) => string;
  updateAbsence: (absence: Absence) => void;
  removeAbsence: (id: string) => void;
  startPanic: () => void;
  endPanic: () => void;
  /** Zwraca id nowej sprawy (np. do powiadomienia o usterce) */
  addTodo: (input: TodoAddInput) => string | null;
  toggleTodo: (id: string, memberId?: string | null) => void;
  setTodoAssignee: (id: string, memberId: string | null) => void;
  /** Prywatne ↔ publiczne — przenosi sprawę między ścieżkami */
  setTodoVisibility: (id: string, visibility: ItemVisibility) => void;
  setTodoFolder: (id: string, folderId: string | null) => void;
  setTodoIssueStatus: (id: string, status: IssueStatus) => void;
  removeTodo: (id: string) => void;
  clearDoneTodos: (folderId?: string | null) => void;
  addTodoFolder: (name: string) => string | null;
  renameTodoFolder: (id: string, name: string) => void;
  removeTodoFolder: (id: string) => void;
  addLaundryProgram: (input: LaundryAddInput) => void;
  removeLaundryProgram: (id: string) => void;
  triggerDevice: (id: string) => void;
  addUser: (name: string) => void;
  renameUser: (id: string, name: string) => void;
  removeUser: (id: string) => void;
  addTask: (input: ChoreItemAddInput & { linkedZadanieIds?: string[] }) => void;
  updateTask: (
    id: string,
    input: ChoreItemAddInput & { linkedZadanieIds?: string[] },
  ) => void;
  addZadanie: (input: ZadanieAddInput) => void;
  updateZadanie: (id: string, input: ZadanieAddInput) => void;
  /** „Zablokuj edycję” — tylko twórca z kontem lub admin (reguły Firestore) */
  setItemLocked: (kind: LockableKind, id: string, locked: boolean) => void;
}

export type LockableKind = "chores" | "zadania" | "todos" | "laundry";

function withLock<T extends { id: string; locked?: boolean }>(
  id: string,
  locked: boolean,
) {
  return (prev: T[]) =>
    prev.map((item) => (item.id === id ? { ...item, locked } : item));
}

const AppContext = createContext<AppState | null>(null);

const USER_COLORS = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
] as const;

function roomToCategory(room: ChoreRoom): Task["category"] {
  if (room === "whole") return "general";
  if (room === "kitchen") return "kitchen";
  if (room === "bathroom") return "bathroom";
  if (room === "bedroom" || room === "bedroom2") return "bedroom";
  if (room === "living" || room === "dining") return "living";
  return "general";
}

const GUEST_PRIORITY_ROOMS: ChoreRoom[] = [
  "living",
  "dining",
  "bathroom",
  "kitchen",
  "hallway",
  "whole",
];

/** Publiczne nie mają pola — tylko prywatne są oznaczone */
function privateOrUndefined(
  visibility: ItemVisibility | undefined,
): "private" | undefined {
  return visibility === "private" ? "private" : undefined;
}

function buildUserItem(input: ChoreItemAddInput) {
  const recurrence = input.recurrence ?? "recurring";
  const defaultImportance: TaskImportance =
    input.importance ?? (GUEST_PRIORITY_ROOMS.includes(input.room) ? 4 : 3);

  const base = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    description: input.description,
    room: input.room,
    rooms: input.rooms,
    category: roomToCategory(input.room),
    estimatedMinutes: input.estimatedMinutes,
    assignedTo: normalizeAssignedTo(input.assignedTo),
    rotation: input.rotation,
    rotationTurn: input.rotationTurn,
    visibility: privateOrUndefined(input.visibility),
    mapShape: input.mapShape,
    zoneId: input.zoneId,
    zoneIds: input.zoneIds,
    mapPins: input.mapPins,
    mapLine: input.mapLine,
    mapLineWidth: input.mapLineWidth,
    mapArea: input.mapArea,
    recurrence,
    source: "user" as const,
    lastCompleted: new Date(
      Date.now() - 1000 * 60 * 60 * 24 * 14,
    ).toISOString(),
    isGuestPriority: defaultImportance >= 4,
    isExpressBlitz: defaultImportance >= 5,
    importance: defaultImportance,
  };

  return recurrence === "recurring"
    ? applyScheduleToTask({
        ...base,
        schedule: input.schedule ?? DEFAULT_SCHEDULE,
      })
    : {
        ...base,
        tMin: 0,
        tSuggested: 0,
        tMax: 0,
      };
}

function buildUserZadanie(input: ZadanieAddInput): Zadanie {
  const item = buildUserItem({ ...input, recurrence: "once" });
  return applyZadanieThresholds(
    item as unknown as Zadanie,
    input.tMin,
    input.tMax,
  );
}

function patchZadanieFromInput(
  zadanie: Zadanie,
  input: ZadanieAddInput,
): Zadanie {
  const importance =
    input.importance ??
    zadanie.importance ??
    (GUEST_PRIORITY_ROOMS.includes(input.room) ? 4 : 3);

  return applyZadanieThresholds(
    {
      ...zadanie,
      name: input.name.trim(),
      description: input.description,
      room: input.room,
      rooms: input.rooms,
      category: roomToCategory(input.room),
      estimatedMinutes: input.estimatedMinutes,
      rotation: input.rotation,
      rotationTurn: input.rotationTurn,
      visibility: privateOrUndefined(input.visibility),
      mapShape: input.mapShape,
      zoneId: input.zoneId,
      zoneIds: input.zoneIds,
      mapPins: input.mapPins,
      mapLine: input.mapLine,
      mapLineWidth: input.mapLineWidth,
      mapArea: input.mapArea,
      importance,
      isGuestPriority: importance >= 4,
      isExpressBlitz: importance >= 5,
      customized: zadanie.source === "builtin" ? true : zadanie.customized,
    },
    input.tMin,
    input.tMax,
  );
}

function patchTaskFromInput(
  task: Task,
  input: ChoreItemAddInput & { linkedZadanieIds?: string[] },
): Task {
  const recurrence = input.recurrence ?? task.recurrence;
  const importance =
    input.importance ??
    task.importance ??
    (GUEST_PRIORITY_ROOMS.includes(input.room) ? 4 : 3);

  const base: Task = {
    ...task,
    name: input.name.trim(),
    description: input.description,
    room: input.room,
    rooms: input.rooms,
    category: roomToCategory(input.room),
    estimatedMinutes: input.estimatedMinutes,
    assignedTo: normalizeAssignedTo(input.assignedTo ?? task.assignedTo),
    rotation: input.rotation,
    rotationTurn: input.rotationTurn,
    visibility: privateOrUndefined(input.visibility),
    mapShape: input.mapShape,
    zoneId: input.zoneId,
    zoneIds: input.zoneIds,
    mapPins: input.mapPins,
    mapLine: input.mapLine,
    mapLineWidth: input.mapLineWidth,
    mapArea: input.mapArea,
    recurrence,
    importance,
    isGuestPriority: importance >= 4,
    isExpressBlitz: importance >= 5,
    linkedZadanieIds: input.linkedZadanieIds,
    // Bez tego edycja wbudowanego obowiązku znikała po odświeżeniu / syncu.
    customized: task.source === "builtin" ? true : task.customized,
  };

  if (recurrence === "recurring") {
    const { lastCompleted: _lastCompleted, ...withoutLast } = base;
    return {
      ...applyScheduleToTask({
        ...withoutLast,
        schedule: input.schedule ?? task.schedule ?? DEFAULT_SCHEDULE,
      }),
      lastCompleted: task.lastCompleted,
    };
  }

  return {
    ...base,
    schedule: undefined,
    tMin: 0,
    tSuggested: 0,
    tMax: 0,
  };
}

function completeRecurringItem<
  T extends {
    id: string;
    recurrence: TaskRecurrence;
    source: Task["source"];
  } & TurnRotation,
>(items: T[], id: string, doneBy: string | null): T[] {
  const item = items.find((entry) => entry.id === id);
  if (!item) return items;
  if (item.recurrence === "once" && item.source === "user") {
    return items.filter((entry) => entry.id !== id);
  }
  return items.map((entry) =>
    entry.id === id
      ? // Na zmianę: tura przechodzi na osobę po tej, która zrobiła
        advanceRotationPast(
          { ...entry, lastCompleted: new Date().toISOString() },
          doneBy,
        )
      : entry,
  );
}

/**
 * Koniec wizyty: „do kiedy”, a bez niego przy „na noc” — następny dzień
 * o 10:00; inaczej sama godzina przyjścia.
 */
function guestPlanEnd(plan: GuestPlan, when: number): number {
  const until = plan.until ? Date.parse(plan.until) : NaN;
  if (Number.isFinite(until) && until > when) return until;
  if (plan.overnight) {
    const morning = new Date(when);
    morning.setDate(morning.getDate() + 1);
    morning.setHours(10, 0, 0, 0);
    return morning.getTime();
  }
  return when;
}

/** PANIC wygasa sam po kilku godzinach */
const PANIC_MAX_MS = 6 * 60 * 60 * 1000;

export function AppProvider({ children }: { children: ReactNode }) {
  const { syncUser } = useAuth();
  const { householdId, household, members, me, isAdmin } = useHousehold();
  const uid = syncUser?.uid ?? null;
  // Prywatne obowiązki / zadania / todo — tylko z kontem (decyzja 1)
  const privateOwner = syncUser && !syncUser.isAnonymous ? syncUser.uid : null;
  // Każda lista = podkolekcja mieszkania (src/hooks/useSyncedList.ts).
  // Stan startowy pusty — tak samo na serwerze i w przeglądarce.
  const [users, setUsers] = useSyncedList<User>({
    householdId,
    name: "profiles",
    uid,
    sort: byCreatedAt("asc"),
  });

  // Profil „zajęty” przez konto (linkedUid) — reguły wpuszczają domownika
  // tylko na wolny profil. Starsze profile pola nie mają: domownik zajmuje
  // swój, administrator porządkuje wszystkie (także po usuniętych kontach).
  const claimFixes = useMemo(() => {
    if (!householdId || !me) return [];
    const fixes = profileClaimFixes(users, members);
    if (isAdmin) return fixes;
    const mine = users.find((u) => u.id === me.profileId);
    return mine && !mine.linkedUid
      ? [{ profileId: mine.id, linkedUid: me.uid }]
      : [];
  }, [householdId, me, isAdmin, users, members]);
  const claimKey = JSON.stringify(claimFixes);
  useEffect(() => {
    if (!householdId || claimFixes.length === 0) return;
    // Chwila zwłoki: wpis członkostwa i profil przychodzą osobnymi migawkami
    const timer = setTimeout(() => {
      void writeProfileClaims(householdId, claimFixes).catch((err) =>
        console.error("Profile claim sync failed:", err),
      );
    }, 3000);
    return () => clearTimeout(timer);
    // claimKey niesie treść claimFixes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId, claimKey]);

  const [tasks, setTasks] = useVisibilityList<Task>({
    householdId,
    name: "chores",
    uid,
    privateOwner,
    normalize: normalizeSyncedTask,
    sort: byCreatedAt("asc"),
  });
  const [zadania, setZadania] = useVisibilityList<Zadanie>({
    householdId,
    name: "zadania",
    uid,
    privateOwner,
    normalize: normalizeSyncedZadanie,
    sort: byCreatedAt("asc"),
  });
  const [todos, setTodos] = useVisibilityList<TodoItem>({
    householdId,
    name: "todos",
    uid,
    privateOwner,
    normalize: normalizeTodo,
    sort: byCreatedAt("desc"),
  });
  const [todoFolders, setTodoFolders] = useSyncedList<TodoFolder>({
    householdId,
    name: "todoFolders",
    uid,
    normalize: normalizeTodoFolder,
    sort: byCreatedAt("asc"),
  });
  // Pranie: wspólne + prywatne tej osoby (prywatne tylko z kontem)
  const [laundryPrograms, setLaundryPrograms] =
    useVisibilityList<LaundryProgram>({
      householdId,
      name: "laundry",
      uid,
      privateOwner,
      normalize: normalizeLaundryProgram,
      sort: byCreatedAt("desc"),
    });
  const [guestPlans, setGuestPlans] = useSyncedList<GuestPlan>({
    householdId,
    name: "guestPlans",
    uid,
    sort: byCreatedAt("asc"),
  });
  const [absences, setAbsences] = useSyncedList<Absence>({
    householdId,
    name: "absences",
    uid,
    normalize: normalizeAbsence,
    sort: (a, b) => a.from.localeCompare(b.from),
  });
  const [devices, setDevices] = useState<SmartHomeDevice[]>([]);
  // Z kalendarza domu (serwer) — tak samo na każdym urządzeniu
  const [calendarGuests, setGuestsMode] = useState(false);
  const [guestCalendarHint, setGuestCalendarHint] = useState<string | null>(
    null,
  );
  // PANIC w dokumencie mieszkania — włączony na tablecie widać też w telefonie.
  // Po PANIC_MAX_MS wygasa sam, gdyby nikt go nie wyłączył.
  const panic = useMemo<PanicState | null>(() => {
    const shared = household?.panic;
    if (!shared?.active) return null;
    const started = shared.startedAt ? Date.parse(shared.startedAt) : NaN;
    if (Number.isFinite(started) && Date.now() - started > PANIC_MAX_MS) {
      return null;
    }
    return shared;
  }, [household?.panic]);

  // Plan gości (wspólna lista) też włącza tryb gości — w oknie wokół wizyty
  const guestsMode = useMemo(() => {
    if (calendarGuests) return true;
    const now = Date.now();
    return guestPlans.some((plan) => {
      const when = Date.parse(plan.when);
      if (!Number.isFinite(when)) return false;
      return (
        when - now <= GUEST_LEAD_HOURS * 3600_000 &&
        now - guestPlanEnd(plan, when) <= GUEST_TAIL_HOURS * 3600_000
      );
    });
  }, [calendarGuests, guestPlans]);

  const usersRef = useRef(users);
  usersRef.current = users;

  // Wspólny kalendarz domu z ustawień mieszkania włącza tryb gości
  useGuestCalendarSync(
    setGuestsMode,
    setGuestCalendarHint,
    household?.sharedCalendar,
  );

  // Wagi zadań z ustawień mieszkania (Ustawienia → Waga zadań)
  const choreWeights = useMemo(
    () => resolveChoreWeights(household?.choreWeights),
    [household?.choreWeights],
  );

  const daysSince = useCallback((iso: string) => {
    const d = (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24);
    return Math.floor(d);
  }, []);

  const zadanieStatusOf = useCallback(
    (zadanie: Zadanie): Status => {
      if (guestsMode && isGuestsModeMust(zadanie, true)) return "must";
      if (isPanicGuestsMust(zadanie, !!panic?.active)) return "must";
      return thresholdStatus(
        effectiveDaysSince(zadanie, absences, new Date()),
        zadanie.tMin,
        zadanie.tMax,
      );
    },
    [guestsMode, panic, absences],
  );

  const statusOf = useCallback(
    (item: Task | Zadanie): Status => {
      if (guestsMode && isGuestsModeMust(item, true)) return "must";
      if (isPanicGuestsMust(item, !!panic?.active)) return "must";

      if ("linkedZadanieIds" in item && item.linkedZadanieIds?.length) {
        const linked = resolveLinkedZadania(item.linkedZadanieIds, zadania);
        const derived = choreStatusFromLinkedZadania(
          item,
          linked,
          zadanieStatusOf,
          choreWeights,
        );
        if (derived) return derived;
      }

      // Przesunięcie: dni wyjazdu przypisanych nie liczą się do zaległości
      return thresholdStatus(
        effectiveDaysSince(item, absences, new Date()),
        item.tMin,
        item.tMax,
      );
    },
    [guestsMode, panic, zadania, zadanieStatusOf, choreWeights, absences],
  );

  const today = dayKey(new Date());
  const presentIds = useMemo(
    () => users.filter((u) => u.active !== false).map((u) => u.id),
    [users],
  );
  const assigneesOf = useCallback(
    (item: Task | Zadanie) =>
      assigneesWithAbsences(item as Task, absences, today, presentIds),
    [absences, today, presentIds],
  );

  const visibleZadania = useMemo(() => {
    if (panic?.active) {
      return zadania.filter(
        (z) => resolveImportance(z) >= PANIC_GUESTS_MIN_IMPORTANCE,
      );
    }
    return zadania;
  }, [zadania, panic]);

  const visibleTasks = useMemo(() => {
    if (panic?.active) {
      return tasks.filter(
        (t) => resolveImportance(t) >= PANIC_GUESTS_MIN_IMPORTANCE,
      );
    }
    const heavyDayUserIds = new Set(
      users.filter((u) => u.heavyDay).map((u) => u.id),
    );
    return tasks.filter((t) => {
      const assignees = assigneesOf(t);
      if (
        assignees.length === 0 ||
        !assignees.some((id) => heavyDayUserIds.has(id))
      ) {
        return true;
      }
      return statusOf(t) === "must";
    });
  }, [tasks, panic, statusOf, users, assigneesOf]);

  const alertCount = useMemo(
    () => tasks.filter((t) => statusOf(t) === "must").length,
    [tasks, statusOf],
  );

  // Historia: kto i kiedy zrobił — do statystyk z wagami
  const logCompletion = useCallback(
    (item: Task | Zadanie, kind: "chore" | "zadanie", by: string | null) => {
      if (!householdId) return;
      void recordCompletion(householdId, uid, {
        itemId: item.id,
        kind,
        name: item.name,
        by,
        at: new Date().toISOString(),
        minutes: item.estimatedMinutes ?? 0,
        weight:
          Math.round(zadanieWeight(item as Zadanie, choreWeights) * 10) / 10,
      }).catch((err) => console.error("Completion log failed:", err));
    },
    [householdId, uid, choreWeights],
  );

  const completeTask = useCallback(
    (id: string, completedBy?: string | null) => {
      const item = tasks.find((t) => t.id === id);
      // Kto zrobił: wskazany, inaczej jedyny przypisany na dziś
      const current = item ? assigneesOf(item) : [];
      const doneBy = completedBy ?? (current.length === 1 ? current[0]! : null);
      if (item) logCompletion(item, "chore", doneBy);
      setTasks((prev) =>
        completeRecurringItem(prev, id, doneBy ?? current[0] ?? null),
      );
    },
    [setTasks, tasks, assigneesOf, logCompletion],
  );

  const completeZadanie = useCallback(
    (id: string, completedBy?: string) => {
      const item = zadania.find((z) => z.id === id);
      if (!item) return;
      const current = assigneesOf(item);
      const doneBy = completedBy ?? (current.length === 1 ? current[0]! : null);
      // Najpierw historia — także jednorazowe zadania liczą się do statystyk
      logCompletion(item, "zadanie", doneBy);
      if (item.recurrence === "once" && item.source === "user") {
        setZadania((prev) => prev.filter((z) => z.id !== id));
        return;
      }
      setZadania((prev) =>
        prev.map((z) =>
          z.id === id
            ? // Na zmianę: tura przechodzi na osobę po tej, która zrobiła
              advanceRotationPast(
                {
                  ...z,
                  lastCompleted: new Date().toISOString(),
                  lastCompletedBy: doneBy ?? undefined,
                },
                doneBy ?? current[0] ?? null,
              )
            : z,
        ),
      );
    },
    [zadania, setZadania, assigneesOf, logCompletion],
  );

  const toggleUserHeavyDay = useCallback(
    (userId: string) => {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, heavyDay: !u.heavyDay } : u,
        ),
      );
    },
    [setUsers],
  );

  const addGuestPlan = useCallback(
    (plan: Omit<GuestPlan, "id">) => {
      const id = crypto.randomUUID();
      setGuestPlans((prev) => [...prev, { ...plan, id }]);
      return id;
    },
    [setGuestPlans],
  );

  const updateGuestPlan = useCallback(
    (plan: GuestPlan) =>
      setGuestPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p))),
    [setGuestPlans],
  );

  const removeGuestPlan = useCallback(
    (id: string) => setGuestPlans((prev) => prev.filter((p) => p.id !== id)),
    [setGuestPlans],
  );

  const addAbsence = useCallback(
    (absence: Omit<Absence, "id">) => {
      const id = crypto.randomUUID();
      setAbsences((prev) => [...prev, { ...absence, id }]);
      return id;
    },
    [setAbsences],
  );

  const updateAbsence = useCallback(
    (absence: Absence) =>
      setAbsences((prev) =>
        prev.map((a) => (a.id === absence.id ? absence : a)),
      ),
    [setAbsences],
  );

  const removeAbsence = useCallback(
    (id: string) => setAbsences((prev) => prev.filter((a) => a.id !== id)),
    [setAbsences],
  );

  const startPanic = useCallback(() => {
    if (!householdId) return;
    void setHouseholdPanic(householdId, {
      active: true,
      startedAt: new Date().toISOString(),
      ...(uid ? { startedBy: uid } : {}),
    }).catch((err) => {
      console.error("Panic start failed:", err);
      toast.error("Nie udało się włączyć trybu PANIC.");
    });
  }, [householdId, uid]);
  const endPanic = useCallback(() => {
    if (!householdId) return;
    void setHouseholdPanic(householdId, null).catch((err) => {
      console.error("Panic end failed:", err);
      toast.error("Nie udało się wyłączyć trybu PANIC.");
    });
  }, [householdId]);

  const addTodo = useCallback(
    (input: TodoAddInput) => {
      const item = buildTodoItem(input);
      if (!item) return null;
      setTodos((prev) => [item, ...prev]);
      return item.id;
    },
    [setTodos],
  );

  const toggleTodo = useCallback(
    (id: string, memberId?: string | null) => {
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? applyTodoToggle(t, usersRef.current, memberId ?? null)
            : t,
        ),
      );
    },
    [setTodos],
  );

  const removeTodo = useCallback(
    (id: string) => {
      setTodos((prev) => prev.filter((t) => t.id !== id));
    },
    [setTodos],
  );

  const setTodoAssignee = useCallback(
    (id: string, memberId: string | null) => {
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id && t.scope === "personal"
            ? { ...t, assignedTo: memberId }
            : t,
        ),
      );
    },
    [setTodos],
  );

  const setTodoVisibility = useCallback(
    (id: string, visibility: ItemVisibility) => {
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, visibility: privateOrUndefined(visibility) }
            : t,
        ),
      );
    },
    [setTodos],
  );

  const setTodoIssueStatus = useCallback(
    (id: string, status: IssueStatus) => {
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? // Naprawiona usterka = sprawa zrobiona
              { ...t, issueStatus: status, done: status === "fixed" }
            : t,
        ),
      );
    },
    [setTodos],
  );

  const setTodoFolder = useCallback(
    (id: string, folderId: string | null) => {
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, folderId } : t)),
      );
    },
    [setTodos],
  );

  const clearDoneTodos = useCallback(
    (folderId?: string | null) => {
      setTodos((prev) =>
        prev.filter((t) => {
          if (folderId !== undefined && !todoInFolder(t, folderId ?? null)) {
            return true;
          }
          return isTodoOpen(t, usersRef.current);
        }),
      );
    },
    [setTodos],
  );

  const addTodoFolder = useCallback(
    (name: string) => {
      const folder = buildTodoFolder(name);
      if (!folder) return null;
      setTodoFolders((prev) => [...prev, folder]);
      return folder.id;
    },
    [setTodoFolders],
  );

  const renameTodoFolder = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setTodoFolders((prev) =>
        prev.map((f) => (f.id === id ? { ...f, name: trimmed } : f)),
      );
    },
    [setTodoFolders],
  );

  const removeTodoFolder = useCallback(
    (id: string) => {
      setTodoFolders((prev) => prev.filter((f) => f.id !== id));
      setTodos((prev) =>
        prev.map((t) => (t.folderId === id ? { ...t, folderId: null } : t)),
      );
    },
    [setTodoFolders, setTodos],
  );

  const addLaundryProgram = useCallback(
    (input: LaundryAddInput) => {
      const item = buildLaundryProgram(input);
      if (!item) return;
      setLaundryPrograms((prev) => [
        input.visibility === "private"
          ? { ...item, visibility: "private" as const }
          : item,
        ...prev,
      ]);
    },
    [setLaundryPrograms],
  );

  const removeLaundryProgram = useCallback(
    (id: string) => {
      setLaundryPrograms((prev) => prev.filter((p) => p.id !== id));
    },
    [setLaundryPrograms],
  );

  const triggerDevice = useCallback(
    (id: string) => {
      setDevices((prev) => {
        const dev = prev.find((d) => d.id === id);
        if (!dev) return prev;
        const nowTriggered = !dev.triggered;

        if (nowTriggered && dev.linkedTaskId) {
          setTasks((tprev) =>
            tprev.map((t) =>
              t.id === dev.linkedTaskId
                ? { ...t, lastCompleted: new Date().toISOString() }
                : t,
            ),
          );
        }
        if (nowTriggered && dev.generatesTask) {
          setTasks((tprev) => {
            if (tprev.some((t) => t.name === dev.generatesTask)) return tprev;
            const newTask: Task = {
              id: crypto.randomUUID(),
              name: dev.generatesTask!,
              room: "hallway",
              category: "general",
              estimatedMinutes: 5,
              assignedTo: users[0] ? [users[0].id] : [],
              recurrence: "once",
              source: "user",
              lastCompleted: new Date(
                Date.now() - 1000 * 60 * 60 * 24 * 10,
              ).toISOString(),
              tMin: 0,
              tSuggested: 0,
              tMax: 0,
              importance: 3,
              isGuestPriority: false,
              isExpressBlitz: false,
            };
            return [newTask, ...tprev];
          });
        }

        return prev.map((d) =>
          d.id === id ? { ...d, triggered: nowTriggered } : d,
        );
      });
    },
    [users, setTasks],
  );

  const addUser = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setUsers((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          name: trimmed,
          avatar: trimmed.charAt(0).toUpperCase(),
          color: USER_COLORS[prev.length % USER_COLORS.length],
          active: true,
          heavyDay: false,
        },
      ]);
    },
    [setUsers],
  );

  const renameUser = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? { ...u, name: trimmed, avatar: trimmed.charAt(0).toUpperCase() }
            : u,
        ),
      );
    },
    [setUsers],
  );

  const removeUser = useCallback(
    (id: string) => {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      // Bez osoby w kolejkach „na zmianę” i przypisaniach — inaczej obowiązek
      // wisi na kimś, kogo już nie ma
      const strip = <T extends Task | Zadanie>(prev: T[]) => {
        const next = prev.map((item) => withoutPerson(item, id));
        return next.some((item, i) => item !== prev[i]) ? next : prev;
      };
      setTasks(strip);
      setZadania(strip);
    },
    [setUsers, setTasks, setZadania],
  );

  const addTask = useCallback(
    (input: ChoreItemAddInput & { linkedZadanieIds?: string[] }) => {
      const trimmed = input.name.trim();
      if (!trimmed || input.estimatedMinutes < 1) return;

      const task: Task = {
        ...buildUserItem(input),
        linkedZadanieIds: input.linkedZadanieIds,
      };

      setTasks((prev) => [...prev, task]);
    },
    [setTasks],
  );

  const updateTask = useCallback(
    (
      id: string,
      input: ChoreItemAddInput & { linkedZadanieIds?: string[] },
    ) => {
      const trimmed = input.name.trim();
      if (!trimmed || input.estimatedMinutes < 1) return;

      setTasks((prev) =>
        prev.map((task) =>
          task.id === id ? patchTaskFromInput(task, input) : task,
        ),
      );
    },
    [setTasks],
  );

  const addZadanie = useCallback(
    (input: ZadanieAddInput) => {
      if (!input.name.trim() || input.estimatedMinutes < 1) return;
      setZadania((prev) => [...prev, buildUserZadanie(input)]);
    },
    [setZadania],
  );

  const updateZadanie = useCallback(
    (id: string, input: ZadanieAddInput) => {
      if (!input.name.trim() || input.estimatedMinutes < 1) return;
      setZadania((prev) =>
        prev.map((zadanie) =>
          zadanie.id === id ? patchZadanieFromInput(zadanie, input) : zadanie,
        ),
      );
    },
    [setZadania],
  );

  const setItemLocked = useCallback(
    (kind: LockableKind, id: string, locked: boolean) => {
      if (kind === "chores") setTasks(withLock(id, locked));
      if (kind === "zadania") setZadania(withLock(id, locked));
      if (kind === "todos") setTodos(withLock(id, locked));
      if (kind === "laundry") setLaundryPrograms(withLock(id, locked));
    },
    [setTasks, setZadania, setTodos, setLaundryPrograms],
  );

  const value: AppState = {
    users,
    tasks,
    zadania,
    todos,
    todoFolders,
    laundryPrograms,
    devices,
    guestsMode,
    guestCalendarHint,
    guestPlans,
    absences,
    assigneesOf,
    panic,
    daysSince,
    statusOf,
    visibleTasks,
    visibleZadania,
    alertCount,
    completeTask,
    completeZadanie,
    toggleUserHeavyDay,
    setGuestsMode,
    addGuestPlan,
    updateGuestPlan,
    removeGuestPlan,
    addAbsence,
    updateAbsence,
    removeAbsence,
    startPanic,
    endPanic,
    addTodo,
    toggleTodo,
    setTodoAssignee,
    setTodoVisibility,
    setTodoFolder,
    setTodoIssueStatus,
    removeTodo,
    clearDoneTodos,
    addTodoFolder,
    renameTodoFolder,
    removeTodoFolder,
    addLaundryProgram,
    removeLaundryProgram,
    triggerDevice,
    addUser,
    renameUser,
    removeUser,
    addTask,
    updateTask,
    addZadanie,
    updateZadanie,
    setItemLocked,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
