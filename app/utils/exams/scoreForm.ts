/**
 * خاناتُ رصد الاختبار المشتركة بين نافذة الرصد ونافذة تعديل الدرجات (طلب المستخدم 2026-12-09):
 * تسعُ خاناتٍ (ثلاثة أسئلةٍ × الحفظ والفهم والتدبّر) من 10، والتجويدُ من 7 إلى 9، بخطوة نصف درجة —
 * كقيود `exam_results` في القاعدة. والخاناتُ نصوصٌ في النموذج كي لا تُمسح النقطة أثناء كتابة «9.5».
 */
import { EXAM_SCORE_STEP } from '~/constants/exams'

export const SCORE_KEYS = [
  'q1_memorization', 'q1_understanding', 'q1_reflection',
  'q2_memorization', 'q2_understanding', 'q2_reflection',
  'q3_memorization', 'q3_understanding', 'q3_reflection',
  'tajweed_score'
] as const
export type ScoreKey = typeof SCORE_KEYS[number]

/** نموذجُ الخانات: نصٌّ لكلّ خانة (الفارغُ لم يُكتب بعد). */
export type ScoreForm = Record<ScoreKey, string>
/** الدرجاتُ الرقمية كما تُكتب في `exam_results`. */
export type ScoreValues = Record<ScoreKey, number>

/** التجويدُ من 7 إلى 9 (قرار 2026-10-19؛ قيدُ القاعدة). */
export const TAJWEED_MIN = 7
export const TAJWEED_MAX = 9
const BRANCH_MAX = 10

const BRANCH_LABELS: Record<string, string> = { memorization: 'الحفظ', understanding: 'الفهم', reflection: 'التدبّر' }

/** مجموعاتُ العرض: كلُّ سؤالٍ بفروعه، ثم التجويد. */
export const SCORE_GROUPS: { title: string, keys: ScoreKey[] }[] = [
  { title: 'السؤال الأول', keys: ['q1_memorization', 'q1_understanding', 'q1_reflection'] },
  { title: 'السؤال الثاني', keys: ['q2_memorization', 'q2_understanding', 'q2_reflection'] },
  { title: 'السؤال الثالث', keys: ['q3_memorization', 'q3_understanding', 'q3_reflection'] },
  { title: 'التجويد', keys: ['tajweed_score'] }
]

export const branchLabel = (key: ScoreKey) =>
  key === 'tajweed_score' ? 'الدرجة (من 7 إلى 9)' : (BRANCH_LABELS[key.split('_')[1] ?? ''] ?? key)
export const minFor = (key: ScoreKey) => (key === 'tajweed_score' ? TAJWEED_MIN : 0)
export const maxFor = (key: ScoreKey) => (key === 'tajweed_score' ? TAJWEED_MAX : BRANCH_MAX)

/** نموذجٌ فارغ (نافذة الرصد عند كلّ فتح). */
export function emptyScoreForm(): ScoreForm {
  return Object.fromEntries(SCORE_KEYS.map(k => [k, ''])) as ScoreForm
}

/** نموذجٌ معبّأٌ من نتيجةٍ مرصودة (نافذة التعديل). */
export function scoreFormFrom(row: ScoreValues): ScoreForm {
  return Object.fromEntries(SCORE_KEYS.map(k => [k, String(Number(row[k] ?? 0))])) as ScoreForm
}

/**
 * حدُّ الخانة أثناء الكتابة: لا تُعاد كتابتُها إلا خارج حدّها الأعلى أو تحت الصفر، فتبقى «9.» كما هي.
 * والتجويدُ تحت 7 لا يُرفع هنا — يُعلَّم ويُمنع الحفظ (`tajweedInvalid`).
 */
export function clampScoreText(key: ScoreKey, raw: string): string {
  if (raw === '') return raw
  const n = Number(raw)
  if (Number.isNaN(n)) return raw
  if (n > maxFor(key)) return String(maxFor(key))
  if (n < 0) return '0'
  return raw
}

/** أقربُ مضاعفٍ لخطوة الرصد (نصف درجة) — القاعدة ترفض غيره (`exam_results_half_steps`). */
export const roundToStep = (n: number) => Math.round(n / EXAM_SCORE_STEP) * EXAM_SCORE_STEP

/** هل درجةُ التجويد فارغةٌ أو خارج 7–9؟ */
export function tajweedInvalid(raw: string): boolean {
  const n = Number(raw)
  return raw === '' || Number.isNaN(n) || n < TAJWEED_MIN || n > TAJWEED_MAX
}

/** المجموعُ الحيّ أثناء الكتابة (الفارغُ صفر). */
export function scoreFormTotal(form: ScoreForm): number {
  return SCORE_KEYS.reduce((sum, k) => sum + (Number(form[k]) || 0), 0)
}

/** الدرجاتُ للحفظ: كلُّ خانةٍ في حدّها ومقرّبةٌ لأقرب نصف. */
export function scoreValues(form: ScoreForm): ScoreValues {
  return Object.fromEntries(SCORE_KEYS.map(k =>
    [k, roundToStep(Math.min(maxFor(k), Math.max(0, Number(form[k]) || 0)))])) as ScoreValues
}

/**
 * من يعدّل درجاتِ نتيجةٍ مرصودة؟ مرآةُ سياسة `results_update`: المديرُ الإداريّ لكلّ النتائج، والمديرُ الفنيّ لطلاب البنين
 * (`can_manage_halaqa`)، والمختبِرُ لما رصده هو. طبقةُ تجربةٍ فقط، والحكمُ للقاعدة.
 */
export function canEditExamResult(
  role: string | null | undefined,
  ctx: { myId: string | null | undefined, examinerId: string | null, studentGender: string | null }
): boolean {
  if (role === 'admin_manager') return true
  if (role === 'technical_manager') return ctx.studentGender === 'male'
  if (role === 'examiner') return !!ctx.myId && ctx.examinerId === ctx.myId
  return false
}
