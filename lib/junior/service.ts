import "server-only";

import { startOfEuropeIstanbulDay } from "@/lib/kernel/ai/budget-shield";
import { invokeLlm, type InvokeLlmDeps } from "@/lib/kernel/ai/llm-gateway";
import { AI_TOKEN_SOURCES } from "@/lib/kernel/ai/sources";
import type { InvokeLlmInput, LlmGatewayResult } from "@/lib/kernel/ai/types";
import { juniorLessonStatus, juniorTellPassed, stampJuniorLessonStatus } from "@/lib/junior/chain";
import {
  JUNIOR_GUARDIAN_NOTICE,
  JUNIOR_NOTICE_UNSEALED_ERROR,
  JUNIOR_NOTICE_VERSION_ERROR,
  JUNIOR_PROFILE_CLOSED_ERROR,
  isJuniorNoticeUsable,
  isJuniorProfileClosed,
  juniorLessonConsentBlock,
  type JuniorGuardianNotice,
} from "@/lib/junior/guardian-notice";
import {
  juniorCourseShelves,
  juniorLessonAccess,
  juniorLessonAccessForPlan,
  juniorCourseByLessonKey,
  juniorCourseSealed,
  juniorElectiveOpenable,
  juniorLessonByKey,
  juniorPaidElectives,
  juniorShelvesForGrade,
  stampJuniorPlanAccess,
  type JuniorPlanAccess,
} from "@/lib/junior/catalog";
import { juniorPlanCoversLesson } from "@/lib/junior/enter";
import { juniorContentSealGaps } from "@/lib/junior/production-seal";
import { canEnterJunior, isJuniorAuditActor, type JuniorActor } from "@/lib/kernel/security/junior-gate";
import {
  JUNIOR_AUDIO_MAX_BYTES,
  JUNIOR_AUDIO_MIME_TYPES,
  JUNIOR_AUDIO_MIN_BYTES,
  JUNIOR_ELECTIVE_QUOTA,
  JUNIOR_ELECTIVE_SLUGS,
  JUNIOR_ELECTIVE_SOON_LESSON_ERROR,
  juniorElectiveNotInQuotaError,
  JUNIOR_GRADE_SWITCH_EXHAUSTED,
  JUNIOR_GRADE_SWITCH_RIGHTS,
  JUNIOR_PAID_ACTION_ERROR,
  JUNIOR_TELL_UNHEARD_ERROR,
  juniorPaidActionError,
  JUNIOR_PILOT_GRADE,
  JUNIOR_PILOT_SHELF_LINE,
  JUNIOR_PRACTICE_XP,
  JUNIOR_PROFILE_CAP,
  JUNIOR_QUIZ_PASS_SCORE,
  JUNIOR_QUIZ_PREPARING_LABEL,
  JUNIOR_QUIZ_XP,
  JUNIOR_TELL_MAX_SEC,
  JUNIOR_TELL_MIN_SEC,
  JUNIOR_TELL_XP,
  JUNIOR_TELLS_PER_DAY,
  JUNIOR_TEXT_MAX,
  JUNIOR_TEXT_MIN,
  isJuniorPilotTrialLesson,
  juniorAudioDecodedBytes,
  normalizeJuniorMime,
} from "@/lib/junior/limits";
import { isJuniorPlanActive } from "@/lib/junior/plan";
import type { JuniorStore } from "@/lib/junior/ports";
import {
  juniorGradeSwitchSchema,
  juniorGuardianYearError,
  juniorProfileConsentUpdateSchema,
  juniorProfileCreateSchema,
  juniorProfileCreateSealedSchema,
  juniorProfileFieldError,
  normalizeJuniorNickname,
} from "@/lib/junior/profile-rules";
import type { JuniorActivityPublic } from "@/lib/junior/activity-public";
import {
  gradeJuniorActivityRail,
  isJuniorActivityRailAnswer,
  publicJuniorActivityRail,
  type JuniorActivityCardMark,
} from "@/lib/junior/activity-rail";
import { gradeJuniorPractice, publicJuniorPractice } from "@/lib/junior/practice";
import { juniorTellGuides } from "@/lib/junior/quiz";
import { buildJuniorWeeklyReport, type JuniorWeeklyReport } from "@/lib/junior/report";
import { gradeJuniorTopicQuiz, publicJuniorTopicQuiz, type JuniorTopicQuizNote } from "@/lib/junior/topic-quiz";
import {
  juniorInlineAudio,
  juniorTellModelId,
  juniorTellSystemPrompt,
  juniorTellUserText,
  JUNIOR_TELL_ROLE,
  parseJuniorTellJson,
  unsureJuniorTell,
  wipeAudioCarrier,
} from "@/lib/junior/tell";
import type {
  JuniorCourseShelf,
  JuniorFeedback,
  JuniorPracticeAnswer,
  JuniorPracticeChoice,
  JuniorPlanView,
  JuniorPracticeItem,
  JuniorProfileView,
  JuniorTellMode,
  JuniorVectorScene,
  JuniorXpView,
} from "@/lib/junior/types";
import { juniorQuizPack } from "@/lib/junior/quiz";
import { awardJuniorXp, juniorBadges, nextJuniorPoints, xpUsedSince } from "@/lib/junior/xp-rules";

export type JuniorFail = {
  ok: false;
  status: 400 | 403 | 404 | 413 | 429 | 503;
  error: string;
};

export type JuniorOk<T extends Record<string, unknown>> = { ok: true; data: T };

export type JuniorHome = {
  profiles: JuniorProfileView[];
  selected: JuniorProfileView | null;
  xp: JuniorXpView;
  courses: JuniorCourseShelf[];
  weeklyReport: JuniorWeeklyReport | null;
  plan: JuniorPlanView;
};

type InvokeTell = (
  input: InvokeLlmInput,
  deps?: InvokeLlmDeps,
) => Promise<LlmGatewayResult | null>;

function toProfileView(row: {
  id: string;
  nickname: string;
  grade: number;
  birthYear: number | null;
  selected: boolean;
  selectedElectives: string[];
  gradeSwitchRights: number;
}): JuniorProfileView {
  return {
    id: row.id,
    nickname: row.nickname,
    grade: row.grade,
    birthYear: row.birthYear,
    selected: row.selected,
    selectedElectives: [...row.selectedElectives],
    gradeSwitchRights: row.gradeSwitchRights,
  };
}

function planView(
  subscription: {
    status: string;
    electiveQuota: number;
    expiresAt: Date | null;
    gradeSwitchRights?: number;
  } | null,
  now: Date,
): JuniorPlanView {
  const active = isJuniorPlanActive(subscription, now);
  return {
    status: active ? "ACTIVE" : "NONE",
    electiveQuota: JUNIOR_ELECTIVE_QUOTA,
    expiresAt: active && subscription?.expiresAt ? subscription.expiresAt.toISOString() : null,
    gradeSwitchRights: active ? (subscription?.gradeSwitchRights ?? 0) : 0,
  };
}

export async function readJuniorHome(
  store: JuniorStore,
  userId: string,
  now = new Date(),
  knownSubscription?: Awaited<ReturnType<JuniorStore["getSubscription"]>>,
): Promise<JuniorHome> {
  const profiles = await store.listProfiles(userId);
  const views = profiles.map(toProfileView);
  const open = views.filter((row) => !isJuniorProfileClosed(row));
  const selected = open.find((row) => row.selected) ?? open[0] ?? null;
  const xpRow = selected ? await store.getXp(userId, selected.id) : null;
  const progress = selected ? await store.listProgress(userId, selected.id) : [];
  const subscription =
    knownSubscription !== undefined ? knownSubscription : await store.getSubscription(userId);
  const plan = planView(subscription, now);
  const electives = selected?.selectedElectives ?? [];
  // Ücretli erişim yalnız mühürlü seçmelileri sayar (T-06). Raf görünümü seçimi değiştirmez.
  const access: JuniorPlanAccess = {
    active: plan.status === "ACTIVE",
    selectedElectives: juniorPaidElectives(electives),
  };
  return {
    profiles: views,
    selected,
    xp: { points: xpRow?.points ?? 0, badges: xpRow?.badges ?? [] },
    courses: stampJuniorLessonStatus(
      stampJuniorPlanAccess(
        juniorShelvesForGrade(selected?.grade ?? JUNIOR_PILOT_GRADE, electives.length > 0 ? electives : null),
        access,
      ),
      progress,
    ),
    weeklyReport: selected
      ? buildJuniorWeeklyReport(progress, {
          profileId: selected.id,
          lessonTitle: (lessonKey) => juniorLessonByKey(lessonKey)?.title ?? "Ders",
        })
      : null,
    plan,
  };
}

export async function createJuniorProfile(
  store: JuniorStore,
  userId: string,
  input: unknown,
  now = new Date(),
  notice: JuniorGuardianNotice | null = JUNIOR_GUARDIAN_NOTICE,
): Promise<JuniorOk<{ profile: JuniorProfileView }> | JuniorFail> {
  const fieldError = juniorProfileFieldError(input, now, notice);
  if (fieldError) {
    return { ok: false, status: 400, error: fieldError };
  }
  const sealed = notice ? juniorProfileCreateSealedSchema.parse(input) : null;
  const parsed = sealed ?? juniorProfileCreateSchema.parse(input);
  const nickname = normalizeJuniorNickname(parsed.nickname);
  if (!nickname) {
    return { ok: false, status: 400, error: "Takma ad iki ile yirmi harf arasında olsun." };
  }
  const existing = await store.listProfiles(userId);
  if (existing.length >= JUNIOR_PROFILE_CAP) {
    return { ok: false, status: 400, error: "Bu hesapta en fazla dört çocuk profili durur." };
  }
  const taken = existing.some(
    (row) => row.nickname.toLocaleLowerCase("tr") === nickname.toLocaleLowerCase("tr"),
  );
  if (taken) {
    return { ok: false, status: 400, error: "Bu takma ad zaten var. Başka bir ad seç." };
  }
  const created = await store.insertProfile(
    {
      userId,
      nickname,
      grade: parsed.grade,
      birthYear: parsed.birthYear,
      consentAt: now,
      selected: existing.length === 0,
      selectedElectives: [],
      gradeSwitchRights: JUNIOR_GRADE_SWITCH_RIGHTS,
    },
    sealed && notice
      ? {
          consentVersion: notice.version,
          noticeSha256: notice.sha256,
          guardianBirthYear: sealed.guardianBirthYear,
          consentAt: now,
        }
      : null,
  );
  return { ok: true, data: { profile: toProfileView(created) } };
}

export async function confirmJuniorGuardianConsent(
  store: JuniorStore,
  userId: string,
  input: unknown,
  now = new Date(),
  notice: JuniorGuardianNotice | null = JUNIOR_GUARDIAN_NOTICE,
): Promise<JuniorOk<{ profile: JuniorProfileView }> | JuniorFail> {
  if (!notice || !isJuniorNoticeUsable(notice)) {
    return { ok: false, status: 400, error: notice ? JUNIOR_NOTICE_VERSION_ERROR : JUNIOR_NOTICE_UNSEALED_ERROR };
  }
  const parsed = juniorProfileConsentUpdateSchema.safeParse(input);
  if (!parsed.success || parsed.data.consentVersion !== notice.version) {
    return { ok: false, status: 400, error: JUNIOR_NOTICE_VERSION_ERROR };
  }
  const yearError = juniorGuardianYearError(parsed.data.guardianBirthYear, now);
  if (yearError) {
    return { ok: false, status: 400, error: yearError };
  }
  const profile = await store.getProfile(userId, parsed.data.profileId);
  if (!profile) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  if (isJuniorProfileClosed(profile)) {
    return { ok: false, status: 403, error: JUNIOR_PROFILE_CLOSED_ERROR };
  }
  const linked = await store.bindGuardianConsent(userId, profile.id, {
    consentVersion: notice.version,
    noticeSha256: notice.sha256,
    guardianBirthYear: parsed.data.guardianBirthYear,
    consentAt: now,
  });
  if (!linked) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  return { ok: true, data: { profile: toProfileView(linked) } };
}

export async function eraseJuniorChildProfile(
  store: JuniorStore,
  userId: string,
  profileId: string,
  now = new Date(),
): Promise<JuniorOk<{ erased: true; profileId: string }> | JuniorFail> {
  const profile = await store.getProfile(userId, profileId);
  if (!profile) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  const erased = await store.eraseChildData(userId, profile.id, now);
  if (!erased) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  return { ok: true, data: { erased: true, profileId: erased.profileId } };
}

export async function selectJuniorProfile(
  store: JuniorStore,
  userId: string,
  profileId: string,
): Promise<JuniorOk<{ profile: JuniorProfileView }> | JuniorFail> {
  const selected = await store.selectProfile(userId, profileId);
  if (!selected) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  return { ok: true, data: { profile: toProfileView(selected) } };
}

export async function switchJuniorGrade(
  store: JuniorStore,
  userId: string,
  input: unknown,
  now = new Date(),
): Promise<JuniorOk<{ profile: JuniorProfileView }> | JuniorFail> {
  const parsed = juniorGradeSwitchSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Sınıf seçilemedi." };
  }
  if (parsed.data.grade !== JUNIOR_PILOT_GRADE) {
    return { ok: false, status: 403, error: JUNIOR_PILOT_SHELF_LINE };
  }
  const profile = await store.getProfile(userId, parsed.data.profileId);
  if (!profile) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  if (isJuniorProfileClosed(profile)) {
    return { ok: false, status: 403, error: JUNIOR_PROFILE_CLOSED_ERROR };
  }
  if (profile.grade === parsed.data.grade) {
    return { ok: false, status: 400, error: "Bu sınıf zaten seçili." };
  }
  const subscription = await store.getSubscription(userId);
  if (!isJuniorPlanActive(subscription, now)) {
    return { ok: false, status: 403, error: "Sınıf değiştirmek için yıllık paket açık olsun." };
  }
  if (profile.gradeSwitchRights < 1 || (subscription?.gradeSwitchRights ?? 0) < 1) {
    return { ok: false, status: 403, error: JUNIOR_GRADE_SWITCH_EXHAUSTED };
  }
  const applied = await store.applyGradeSwitch(userId, profile.id, parsed.data.grade);
  if (applied === "exhausted") {
    return { ok: false, status: 403, error: JUNIOR_GRADE_SWITCH_EXHAUSTED };
  }
  if (!applied) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  return { ok: true, data: { profile: toProfileView(applied.profile) } };
}

type JuniorLessonFreeFace = {
  access: "free";
  title: string;
  courseTitle: string;
  script: string;
  scene: JuniorVectorScene;
  steps?: readonly string[];
  mebNote: string;
  lifeUse: string;
  parentNote?: string;
  practice: JuniorPracticeItem[];
  quiz: JuniorPracticeChoice[];
  activities: JuniorActivityPublic[];
  outcomes: string[];
  /** «Hazırım, Sana Anlatayım!» yönlendirme kontrol soruları. */
  tellGuides: string[];
  preparing: boolean;
};

function juniorCourseTitleForLesson(lessonKey: string): string {
  return (
    juniorCourseShelves().find((course) => course.lessons.some((row) => row.key === lessonKey))?.title ??
    "6. Sınıf"
  );
}

/** Katalog kilidinden bağımsız ders gövdesi. Plan kararı `readJuniorLesson` içindedir. */
function juniorLessonFreeFace(lessonKey: string): JuniorLessonFreeFace | { access: "missing" } {
  const lesson = juniorLessonByKey(lessonKey);
  if (!lesson) {
    return { access: "missing" };
  }
  return {
    access: "free",
    title: lesson.title,
    courseTitle: juniorCourseTitleForLesson(lesson.key),
    script: lesson.listenText,
    scene: lesson.scene,
    steps: lesson.steps ? [...lesson.steps] : undefined,
    mebNote: lesson.mebNote,
    lifeUse: lesson.lifeUse,
    parentNote: lesson.parentNote,
    practice: publicJuniorPractice(lesson.key),
    quiz: publicJuniorTopicQuiz(lesson.key),
    activities: publicJuniorActivityRail(lesson.key),
    outcomes: [...lesson.outcomes],
    tellGuides: [...juniorTellGuides(lesson.key)],
    preparing: juniorContentSealGaps(lesson).length > 0,
  };
}

export function readJuniorLesson(lessonKey: string, plan: JuniorPlanAccess | null = null):
  | JuniorLessonFreeFace
  | { access: "locked"; title: string; courseTitle: string; teaser: string; preparing: boolean }
  | { access: "missing" } {
  const lesson = juniorLessonByKey(lessonKey);
  if (!lesson) {
    return { access: "missing" };
  }
  const preparing = juniorContentSealGaps(lesson).length > 0;
  if (juniorLessonAccessForPlan(lesson.key, plan) !== "free") {
    return {
      access: "locked",
      title: lesson.title,
      courseTitle: juniorCourseTitleForLesson(lesson.key),
      teaser: lesson.teaser,
      preparing,
    };
  }
  const face = juniorLessonFreeFace(lesson.key);
  if (face.access !== "free") {
    return { access: "missing" };
  }
  return face;
}

/**
 * Kilitli 1. tema dersinin deneme yüzü. Katalog `locked` kalır.
 * `jr_06_mat-1` zaten ücretsiz açılıştır; bu fonksiyon onu ikinci kez açmaz.
 */
export function readJuniorPilotTrialFace(lessonKey: string): JuniorLessonFreeFace | null {
  if (!isJuniorPilotTrialLesson(lessonKey) || juniorLessonAccess(lessonKey) !== "locked") {
    return null;
  }
  const face = juniorLessonFreeFace(lessonKey);
  return face.access === "free" ? face : null;
}

const LISTEN_PROGRESS = {
  praised: "Ders dinlendi.",
  missing: "Eksik kalan nokta yok.",
  advice: "İstersen pekiştirme sorusunu çöz.",
  score: 0,
} as const;

/**
 * Dinleme kaydı. İlerleme tablosunda ayrı bir biçim yok; skor 0 pekiştirme satırı
 * dersi «sürüyor» yapar, puan vermez ve dersi bitirmez.
 */
export async function recordJuniorListenProgress(
  store: JuniorStore,
  input: {
    userId: string;
    profileId: string;
    lessonKey: string;
    now?: Date;
    actor?: JuniorActor | null;
  },
): Promise<JuniorOk<{ lessonKey: string; status: "going" | "done"; score: number; xpAwarded: number; points: number }> | JuniorFail> {
  const profile = await store.getProfile(input.userId, input.profileId);
  if (!profile) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  const consentBlock = juniorLessonConsentBlock(profile, JUNIOR_GUARDIAN_NOTICE);
  if (consentBlock) {
    return { ok: false, status: 403, error: consentBlock };
  }
  if (profile.birthYear == null) {
    return { ok: false, status: 403, error: JUNIOR_PROFILE_CLOSED_ERROR };
  }
  const access = juniorLessonAccess(input.lessonKey);
  if (access === "missing") {
    return { ok: false, status: 404, error: "Bu ders yok." };
  }
  if (access === "locked") {
    const gate = await gateLesson(store, input.userId, input.profileId, input.lessonKey, input.actor ?? null);
    if (!gate.ok) {
      return gate;
    }
  }
  const now = input.now ?? new Date();
  const prior = await store.listProgress(input.userId, input.profileId);
  const saved = await commitFeedback(store, {
    userId: input.userId,
    profileId: input.profileId,
    lessonKey: input.lessonKey,
    mode: "practice",
    reading: LISTEN_PROGRESS,
    prior,
    now,
    base: 0,
  });
  if (!saved.ok) {
    return saved;
  }
  const status = juniorLessonStatus(
    [...prior, { lessonKey: input.lessonKey, mode: "practice", score: LISTEN_PROGRESS.score }],
    input.lessonKey,
  );
  return {
    ok: true,
    data: {
      lessonKey: input.lessonKey,
      status: status === "done" ? "done" : "going",
      score: saved.data.score,
      xpAwarded: saved.data.xpAwarded,
      points: saved.data.points,
    },
  };
}

export async function openJuniorLessonPlay(
  store: JuniorStore,
  input: {
    userId: string;
    profileId?: string | null;
    lessonKey: string;
    actor?: JuniorActor | null;
  },
): Promise<
  | {
      ok: true;
      catalogAccess: "free" | "locked";
      lesson: Extract<ReturnType<typeof readJuniorLesson>, { access: "free" }>;
      progress: { status: "fresh" | "going" | "done" } | null;
    }
  | JuniorFail
> {
  const lessonKey = input.lessonKey.trim();
  const catalogAccess = juniorLessonAccess(lessonKey);
  if (catalogAccess === "missing" || !juniorLessonByKey(lessonKey)) {
    return { ok: false, status: 404, error: "Bu ders yok." };
  }
  const draftElective = juniorCourseByLessonKey(lessonKey);
  if (draftElective?.track === "elective" && !juniorCourseSealed(draftElective)) {
    return { ok: false, status: 403, error: JUNIOR_ELECTIVE_SOON_LESSON_ERROR };
  }
  const profiles = await store.listProfiles(input.userId);
  const profileId =
    input.profileId?.trim() ||
    profiles.find((row) => row.selected)?.id ||
    null;
  if (catalogAccess === "free") {
    const lesson = readJuniorLesson(lessonKey, null);
    if (lesson.access !== "free") {
      return { ok: false, status: 404, error: "Bu ders yok." };
    }
    const progress = await playProgress(store, input.userId, profileId, lessonKey);
    return { ok: true, catalogAccess, lesson, progress };
  }
  if (!profileId) {
    return { ok: false, status: 403, error: "Bu konu veli girişi ve yıllık paket ister." };
  }
  const actor = input.actor ?? null;
  const gate = await gateLesson(store, input.userId, profileId, lessonKey, actor);
  if (!gate.ok) {
    return gate;
  }
  const profile = await store.getProfile(input.userId, profileId);
  const selected = juniorPaidElectives(profile?.selectedElectives ?? []);
  let lesson = readJuniorLesson(lessonKey, { active: true, selectedElectives: selected });
  if (lesson.access !== "free" && isJuniorAuditActor(actor)) {
    lesson = readJuniorLesson(lessonKey, { active: true, selectedElectives: [...JUNIOR_ELECTIVE_SLUGS] });
  }
  if (lesson.access !== "free") {
    return { ok: false, status: 403, error: "Bu konu veli girişi ve yıllık paket ister." };
  }
  const progress = await playProgress(store, input.userId, profileId, lessonKey);
  return { ok: true, catalogAccess, lesson, progress };
}

async function playProgress(
  store: JuniorStore,
  userId: string,
  profileId: string | null,
  lessonKey: string,
): Promise<{ status: "fresh" | "going" | "done" } | null> {
  if (!profileId) {
    return null;
  }
  const rows = await store.listProgress(userId, profileId);
  const status = juniorLessonStatus(rows, lessonKey);
  if (status === "preparing") {
    return { status: "fresh" };
  }
  return { status };
}

export async function submitJuniorTell(
  store: JuniorStore,
  input: {
    userId: string;
    profileId: string;
    lessonKey: string;
    mode: JuniorTellMode;
    text?: string;
    audioBase64?: string;
    mimeType?: string;
    durationSec?: number;
    now?: Date;
    actor?: JuniorActor | null;
  },
  deps: { invoke?: InvokeTell } = {},
): Promise<JuniorOk<JuniorFeedback> | JuniorFail> {
  const audioCarrier = { audioBase64: input.audioBase64 ?? "" };
  const inline = input.mode === "speak" && input.audioBase64
    ? juniorInlineAudio({
        mimeType: normalizeJuniorMime(input.mimeType ?? ""),
        dataBase64: input.audioBase64,
      })
    : null;
  try {
    const now = input.now ?? new Date();
    const prior = await store.listProgress(input.userId, input.profileId);
    const allowPilotFreeTrial =
      isJuniorPilotTrialLesson(input.lessonKey) &&
      (input.mode === "speak" || input.mode === "write") &&
      !prior.some(
        (row) =>
          row.lessonKey === input.lessonKey && (row.mode === "speak" || row.mode === "write"),
      );
    const gate = await gateLesson(
      store,
      input.userId,
      input.profileId,
      input.lessonKey,
      input.actor ?? null,
      allowPilotFreeTrial,
    );
    if (!gate.ok) {
      return gate;
    }
    const day = startOfEuropeIstanbulDay(now);
    const tellsToday = prior.filter(
      (row) => (row.mode === "speak" || row.mode === "write") && row.createdAt >= day,
    ).length;
    if (tellsToday >= JUNIOR_TELLS_PER_DAY) {
      return { ok: false, status: 429, error: "Bugün sekiz anlatışın doldu. Yarın yine gel." };
    }
    const clipError = validateTellClip(input);
    if (clipError) {
      return clipError;
    }
    const lesson = gate.lesson;
    const toldCourse = juniorCourseByLessonKey(lesson.key);
    if (toldCourse?.track === "elective" && !juniorCourseSealed(toldCourse)) {
      return { ok: false, status: 403, error: JUNIOR_ELECTIVE_SOON_LESSON_ERROR };
    }
    const invoke = deps.invoke ?? invokeLlm;
    const llm = await invoke({
      provider: "gemini",
      role: JUNIOR_TELL_ROLE,
      model: juniorTellModelId(),
      system: juniorTellSystemPrompt({
        title: lesson.title,
        outcomes: lesson.outcomes,
        birthYear: gate.profile.birthYear,
        now,
        tellGuides: juniorTellGuides(lesson.key),
      }),
      user: juniorTellUserText({ mode: input.mode, text: input.text }),
      inlineMedia: inline ? [inline] : undefined,
      temperature: 0.2,
      maxOutputTokens: 400,
      responseJson: true,
      rateLimit: {
        identifier: input.userId,
        scope: "junior-tell",
        limit: JUNIOR_TELLS_PER_DAY,
        windowMs: 60 * 60 * 1000,
      },
      billing: {
        userId: input.userId,
        source: AI_TOKEN_SOURCES.JUNIOR,
        recordUsage: true,
      },
    });
    const reading = llm ? parseJuniorTellJson(llm.text) ?? unsureJuniorTell() : null;
    if (!reading) {
      return {
        ok: false,
        status: 503,
        error: "Şu an dinleyemedim. Biraz sonra yeniden dene.",
      };
    }
    return commitFeedback(store, {
      userId: input.userId,
      profileId: input.profileId,
      lessonKey: input.lessonKey,
      mode: input.mode,
      reading,
      prior,
      now,
      base: JUNIOR_TELL_XP,
    });
  } finally {
    wipeAudioCarrier(audioCarrier);
    wipeAudioCarrier(inline);
    input.audioBase64 = "";
  }
}

export async function submitJuniorPractice(
  store: JuniorStore,
  input: {
    userId: string;
    profileId: string;
    lessonKey: string;
    answers: readonly JuniorPracticeAnswer[];
    now?: Date;
    actor?: JuniorActor | null;
  },
): Promise<
    | JuniorOk<
        JuniorFeedback & {
          correct: number;
          total: number;
          notes: { id: string; ok: boolean; explanation: string; cards?: JuniorActivityCardMark[] }[];
        }
      >
    | JuniorFail
  > {
  const gate = await gateLesson(store, input.userId, input.profileId, input.lessonKey, input.actor ?? null);
  if (!gate.ok) {
    return gate;
  }
  if (
    input.answers.length > 0 &&
    input.answers.every((answer) => isJuniorActivityRailAnswer(input.lessonKey, answer.id))
  ) {
    const rail = gradeJuniorActivityRail(input.lessonKey, input.answers);
    if (!rail) {
      return { ok: false, status: 404, error: "Bu derste etkinlik yok." };
    }
    return {
      ok: true,
      data: {
        praised: rail.correct === rail.total ? "Etkinliği tamamladın." : "Bir kısmını bağladın.",
        missing: rail.correct === rail.total ? "Eksik kalan nokta yok." : "Eksik kalan bağı bir kez daha dene.",
        advice: "Doğru bağı kendi cümlenle bir kez söyle.",
        score: rail.score,
        xpAwarded: 0,
        points: 0,
        badges: [],
        correct: rail.correct,
        total: rail.total,
        notes: rail.notes,
      },
    };
  }
  const graded = gradeJuniorPractice(input.lessonKey, input.answers);
  if (!graded) {
    return { ok: false, status: 404, error: "Bu derste pekiştirme sorusu yok." };
  }
  const now = input.now ?? new Date();
  const prior = await store.listProgress(input.userId, input.profileId);
  const reading = {
    onTopic: true,
    praised: graded.correct === graded.total ? "Harika anlattın." : "Bir kısmını bildin.",
    missing:
      graded.correct === graded.total
        ? "Eksik kalan nokta yok."
        : "Eksik kalan noktayı sorunun altındaki cümlede gör.",
    advice: "Doğru cümleyi bir kez kendi sözünle tekrar et.",
    score: graded.score,
  };
  const saved = await commitFeedback(store, {
    userId: input.userId,
    profileId: input.profileId,
    lessonKey: input.lessonKey,
    mode: "practice",
    reading,
    prior,
    now,
    base: JUNIOR_PRACTICE_XP,
  });
  if (!saved.ok) {
    return saved;
  }
  return {
    ok: true,
    data: {
      ...saved.data,
      correct: graded.correct,
      total: graded.total,
      notes: graded.notes,
    },
  };
}

export async function submitJuniorQuiz(
  store: JuniorStore,
  input: {
    userId: string;
    profileId: string;
    lessonKey: string;
    answers: readonly JuniorPracticeAnswer[];
    now?: Date;
    actor?: JuniorActor | null;
  },
): Promise<
  | JuniorOk<
      JuniorFeedback & {
        correct: number;
        total: number;
        completed: boolean;
        notes: JuniorTopicQuizNote[];
      }
    >
  | JuniorFail
> {
  const now = input.now ?? new Date();
  const prior = await store.listProgress(input.userId, input.profileId);
  const allowPilotFreeTrial =
    isJuniorPilotTrialLesson(input.lessonKey) &&
    !prior.some((row) => row.lessonKey === input.lessonKey && row.mode === "quiz");
  const gate = await gateLesson(
    store,
    input.userId,
    input.profileId,
    input.lessonKey,
    input.actor ?? null,
    allowPilotFreeTrial,
  );
  if (!gate.ok) {
    return gate;
  }
  const graded = gradeJuniorTopicQuiz(input.lessonKey, input.answers);
  if (!graded) {
    return { ok: false, status: 403, error: JUNIOR_QUIZ_PREPARING_LABEL };
  }
  if (!juniorTellPassed(prior, input.lessonKey)) {
    return {
      ok: false,
      status: 403,
      error: "Konu testi kilitli. Önce dinle ve anlat. Geçer puanı alınca yeniden dene.",
    };
  }
  const completed = graded.score >= JUNIOR_QUIZ_PASS_SCORE;
  const reading = {
    onTopic: true,
    praised: completed ? "Tamamlandı." : "Dikkat Noktası! Eksik kalan yeri birlikte görürüz.",
    missing: completed ? "Eksik kalan nokta yok." : "Eksik sorunun cümlesi ipucunu taşıyor.",
    advice: completed
      ? "Bu ders bitti. İstersen sıradaki konuya geç."
      : "Altın İpucu! Eksik cümleyi bir kez daha oku. Sonra testi yeniden çöz.",
    score: graded.score,
  };
  const saved = await commitFeedback(store, {
    userId: input.userId,
    profileId: input.profileId,
    lessonKey: input.lessonKey,
    mode: "quiz",
    reading,
    prior,
    now,
    base: JUNIOR_QUIZ_XP,
  });
  if (!saved.ok) {
    return saved;
  }
  return {
    ok: true,
    data: {
      ...saved.data,
      correct: graded.correct,
      total: graded.total,
      completed,
      notes: graded.notes,
    },
  };
}

async function gateLesson(
  store: JuniorStore,
  userId: string,
  profileId: string,
  lessonKey: string,
  actor: JuniorActor | null,
  allowPilotFreeTrial = false,
): Promise<
  | { ok: true; lesson: NonNullable<ReturnType<typeof juniorLessonByKey>>; profile: { birthYear: number } }
  | JuniorFail
> {
  const profile = await store.getProfile(userId, profileId);
  if (!profile) {
    return { ok: false, status: 404, error: "Bu profil senin hesabında yok." };
  }
  const consentBlock = juniorLessonConsentBlock(profile, JUNIOR_GUARDIAN_NOTICE);
  if (consentBlock) {
    return { ok: false, status: 403, error: consentBlock };
  }
  const birthYear = profile.birthYear;
  if (birthYear == null) {
    return { ok: false, status: 403, error: JUNIOR_PROFILE_CLOSED_ERROR };
  }
  const subscription = await store.getSubscription(userId);
  const planActive = isJuniorPlanActive(subscription, new Date());
  const access = juniorLessonAccess(lessonKey);
  const planCovers = juniorPlanCoversLesson(lessonKey, planActive, profile.selectedElectives);
  const sessionActor: JuniorActor = actor?.id ? actor : { id: userId };
  const decision = canEnterJunior(sessionActor, lessonKey, {
    intent: "paid-action",
    lessonAccess: access,
    planCovers,
    id: profileId,
  });
  if (access === "missing" || (!decision.allow && decision.reason === "missing")) {
    return { ok: false, status: 404, error: "Bu ders yok." };
  }
  const trialBypass = allowPilotFreeTrial && isJuniorPilotTrialLesson(lessonKey);
  const sealedCourse = juniorCourseByLessonKey(lessonKey);
  if (sealedCourse?.track === "elective" && !juniorCourseSealed(sealedCourse)) {
    return { ok: false, status: 403, error: JUNIOR_ELECTIVE_SOON_LESSON_ERROR };
  }
  if (!decision.allow && !trialBypass) {
    if (access === "locked") {
      // Mühürü tamamlanmamış seçmeli paket kapsamında açılmaz (T-06 / T-15).
      const course = juniorCourseByLessonKey(lessonKey);
      if (course?.track === "elective" && !juniorElectiveOpenable(course)) {
        return { ok: false, status: 403, error: JUNIOR_ELECTIVE_SOON_LESSON_ERROR };
      }
      if (isJuniorPilotTrialLesson(lessonKey)) {
        return {
          ok: false,
          status: 403,
          error: juniorPaidActionError(juniorQuizPack(lessonKey)?.questions.length) || JUNIOR_PAID_ACTION_ERROR,
        };
      }
      return {
        ok: false,
        status: 403,
        error: planActive
          ? juniorElectiveNotInQuotaError()
          : "Bu konu veli girişi ve yıllık paket ister.",
      };
    }
    return {
      ok: false,
      status: 403,
      error: juniorPaidActionError(juniorQuizPack(lessonKey)?.questions.length) || JUNIOR_PAID_ACTION_ERROR,
    };
  }
  const lesson = juniorLessonByKey(lessonKey);
  if (!lesson) {
    return { ok: false, status: 404, error: "Bu ders yok." };
  }
  return { ok: true, lesson, profile: { birthYear } };
}

function validateTellClip(input: {
  mode: JuniorTellMode;
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  durationSec?: number;
}): JuniorFail | null {
  if (input.mode === "write") {
    const text = input.text?.trim() ?? "";
    if (text.length < JUNIOR_TEXT_MIN || text.length > JUNIOR_TEXT_MAX) {
      return {
        ok: false,
        status: 400,
        error: "Yazarak anlatış en az bir kısa cümle, en fazla bir paragraf olsun.",
      };
    }
    return null;
  }
  const duration = input.durationSec;
  if (typeof duration !== "number" || duration < JUNIOR_TELL_MIN_SEC || duration > JUNIOR_TELL_MAX_SEC) {
    return { ok: false, status: 400, error: "Anlatış on beş ile kırk beş saniye arasında olsun." };
  }
  const mime = normalizeJuniorMime(input.mimeType ?? "");
  if (!(JUNIOR_AUDIO_MIME_TYPES as readonly string[]).includes(mime)) {
    return { ok: false, status: 400, error: "Bu ses biçimi kabul edilmez." };
  }
  const bytes = juniorAudioDecodedBytes(input.audioBase64 ?? "");
  if (bytes === null || bytes < JUNIOR_AUDIO_MIN_BYTES) {
    return { ok: false, status: 400, error: "Ses kaydı çok kısa kaldı. Yeniden anlat." };
  }
  if (bytes > JUNIOR_AUDIO_MAX_BYTES) {
    return { ok: false, status: 413, error: "Ses kaydı çok büyük. Kırk beş saniyeyi geçme." };
  }
  return null;
}

async function commitFeedback(
  store: JuniorStore,
  input: {
    userId: string;
    profileId: string;
    lessonKey: string;
    mode: "speak" | "write" | "practice" | "quiz";
    reading: { praised: string; missing: string; advice: string; score: number };
    prior: { createdAt: Date; xpAwarded: number; lessonKey: string; mode: string; score: number }[];
    now: Date;
    base: number;
  },
): Promise<JuniorOk<JuniorFeedback> | JuniorFail> {
  const day = startOfEuropeIstanbulDay(input.now);
  const usedToday = xpUsedSince(input.prior, day);
  const xpAwarded = awardJuniorXp({
    usedToday,
    score: input.reading.score,
    base: input.base,
  });
  const current = await store.getXp(input.userId, input.profileId);
  const points = nextJuniorPoints(current?.points ?? 0, xpAwarded);
  const progress = {
    userId: input.userId,
    profileId: input.profileId,
    lessonKey: input.lessonKey,
    mode: input.mode,
    praised: input.reading.praised,
    missing: input.reading.missing,
    advice: input.reading.advice,
    score: input.reading.score,
    xpAwarded,
  };
  const badges = juniorBadges([
    ...input.prior.map((row) => ({ lessonKey: row.lessonKey, mode: row.mode, score: row.score })),
    progress,
  ]);
  const saved = await store.recordOutcome({ progress, points, badges });
  return {
    ok: true,
    data: {
      praised: saved.progress.praised,
      missing: saved.progress.missing,
      advice: saved.progress.advice,
      score: saved.progress.score,
      xpAwarded: saved.progress.xpAwarded,
      points: saved.xp.points,
      badges: saved.xp.badges,
    },
  };
}

/**
 * 1. tema deneme kancası için misafir/ücretsiz kullanıcıya 1 defalık sesli anlatış.
 * Ses saklanmaz (`wipeAudioCarrier`), yaş grubu 10-12 (6. sınıf pilot) varsayılır.
 */
export async function evaluateJuniorGuestPilotTrialTell(
  input: {
    userId: string;
    lessonKey: string;
    mode?: JuniorTellMode;
    text?: string;
    audioBase64?: string;
    mimeType?: string;
    durationSec?: number;
    now?: Date;
  },
  deps: { invoke?: InvokeTell } = {},
): Promise<JuniorOk<JuniorFeedback & { trial: true }> | JuniorFail> {
  const mode: JuniorTellMode = input.mode ?? "speak";
  const audioCarrier = { audioBase64: input.audioBase64 ?? "" };
  const inline =
    mode === "speak" && input.audioBase64
      ? juniorInlineAudio({
          mimeType: normalizeJuniorMime(input.mimeType ?? ""),
          dataBase64: input.audioBase64,
        })
      : null;
  try {
    if (!isJuniorPilotTrialLesson(input.lessonKey)) {
      return {
        ok: false,
        status: 403,
        error:
          juniorPaidActionError(juniorQuizPack(input.lessonKey)?.questions.length) || JUNIOR_PAID_ACTION_ERROR,
      };
    }
    const lesson = juniorLessonByKey(input.lessonKey);
    if (!lesson) {
      return { ok: false, status: 404, error: "Bu ders yok." };
    }
    const clipError = validateTellClip({
      mode,
      text: input.text,
      audioBase64: input.audioBase64,
      mimeType: input.mimeType,
      durationSec: input.durationSec,
    });
    if (clipError) {
      return clipError;
    }
    const now = input.now ?? new Date();
    const invoke = deps.invoke ?? invokeLlm;
    let reading: { praised: string; missing: string; advice: string; score: number } | null = null;
    try {
      const llm = await invoke({
        provider: "gemini",
        role: JUNIOR_TELL_ROLE,
        model: juniorTellModelId(),
        system: juniorTellSystemPrompt({
          title: lesson.title,
          outcomes: lesson.outcomes,
          birthYear: now.getFullYear() - 11,
          now,
          tellGuides: juniorTellGuides(lesson.key),
        }),
        user: juniorTellUserText({ mode, text: input.text }),
        inlineMedia: inline ? [inline] : undefined,
        temperature: 0.2,
        maxOutputTokens: 400,
        responseJson: true,
        rateLimit: {
          identifier: input.userId,
          scope: "junior-tell-trial",
          limit: 2,
          windowMs: 24 * 60 * 60 * 1000,
        },
        billing: {
          userId: input.userId.startsWith("guest:") ? null : input.userId,
          source: AI_TOKEN_SOURCES.JUNIOR,
          recordUsage: true,
        },
      });
      if (llm) {
        reading = parseJuniorTellJson(llm.text);
      }
    } catch {
      reading = null;
    }
    if (!reading) {
      return { ok: false, status: 503, error: JUNIOR_TELL_UNHEARD_ERROR };
    }
    return {
      ok: true,
      data: {
        praised: reading.praised,
        missing: reading.missing,
        advice: reading.advice,
        score: reading.score,
        xpAwarded: JUNIOR_TELL_XP,
        points: JUNIOR_TELL_XP,
        badges: ["ilk-anlatis"],
        trial: true,
      },
    };
  } finally {
    wipeAudioCarrier(audioCarrier);
    wipeAudioCarrier(inline);
    input.audioBase64 = "";
  }
}

/**
 * 1. tema deneme kancası için misafir/ücretsiz kullanıcıya 1 defalık konu kontrolü.
 * Puanlama sunucuda yapılır; cevap anahtarı istemciye sızmaz (A4).
 */
export function evaluateJuniorGuestPilotTrialQuiz(input: {
  lessonKey: string;
  answers: readonly JuniorPracticeAnswer[];
}):
  | JuniorOk<{
      correct: number;
      total: number;
      score: number;
      completed: boolean;
      notes: JuniorTopicQuizNote[];
      trial: true;
    }>
  | JuniorFail {
  if (!isJuniorPilotTrialLesson(input.lessonKey)) {
    return {
      ok: false,
      status: 403,
      error: juniorPaidActionError(juniorQuizPack(input.lessonKey)?.questions.length) || JUNIOR_PAID_ACTION_ERROR,
    };
  }
  const graded = gradeJuniorTopicQuiz(input.lessonKey, input.answers);
  if (!graded) {
    return { ok: false, status: 403, error: JUNIOR_QUIZ_PREPARING_LABEL };
  }
  const completed = graded.score >= JUNIOR_QUIZ_PASS_SCORE;
  return {
    ok: true,
    data: {
      correct: graded.correct,
      total: graded.total,
      score: graded.score,
      completed,
      notes: graded.notes,
      trial: true,
    },
  };
}
