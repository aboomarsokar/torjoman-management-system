/**
 * منطقُ صفوف شهر الحلقة النقيّ: اقتراحُ بداية الرصد، الحضورُ منذ الالتحاق، المطلوبُ المقسَّط، التصنيف،
 * الأجزاءُ المنجزة، وملخّصُ النتائج، وصلاحيةُ الاعتماد في الواجهة. يستعمله `useQuranMonth` ويُعيد تصديره.
 */
import { PROGRAM_JUZ_COUNT } from '~/constants/quran'
import type { Database } from '~/types/database.types'
import { countAttendance } from '~/utils/quran/attendanceCount'
import type { Position, ProgramJuz } from '~/utils/quran/position'
import { completedJuz, isKhatm, nextPosition, startForNewStudent } from '~/utils/quran/position'
import type { Outcome, ProratedPlan } from '~/utils/quran/plan'
import { outcomeOf, prorateByExcused, proratePlan } from '~/utils/quran/plan'
import { isCounted } from '~/utils/tracks'

export type QuranRecordRow = Database['public']['Tables']['quran_records']['Row']
export type ReportHeader = Pick<
  Database['public']['Tables']['monthly_reports']['Row'],
  'id' | 'halaqa_id' | 'report_month' | 'report_year' | 'status' | 'return_note' | 'approval_note' | 'submitted_at' | 'approved_at' | 'target_pages_snapshot'
>

export interface MonthRecord {
  id: string
  from: Position | null
  to: Position | null
  pagesMemorized: number
  pagesReviewed: number | null
  notes: string | null
}

export interface StudentMonthRow {
  studentId: string
  name: string
  record: MonthRecord | null
  /** السجلُّ رُصد في تقرير حلقةٍ أخرى (حلقته السابقة) لهذا الشهر: يُعرض للقراءة ولا يُرصد ولا يُعدَّل ولا يُحذف هنا. */
  recordedElsewhere: boolean
  /** بعد آخر نهايةٍ سابقة، وإلا بدايةُ الطالب الجديد؛ null بعد الختم. */
  suggestedFrom: Position | null
  /** الاقتراحُ من نهايةٍ سابقةٍ مرصودة (لا من بداية الطالب الجديد بحسب محفوظه). */
  suggestedFromPrevious: boolean
  /** أيامُ الحلقة في الشهر منذ التحاقه. */
  daysHeld: number
  daysAttended: number
  /** أيامُ غيابه بعذر منها (للتقرير الشهريّ وقانون الغياب). */
  daysExcused?: number
  plan: ProratedPlan
  outcome: Outcome
  /** الأجزاءُ المنجزة: الأكبرُ من الأجزاء المكتملة حتى آخر نهايةٍ **معتمَدة** وما كان يحفظه عند التحاقه (`quran_parts`)؛ لا يدخله الشهرُ الحاليّ ما لم يُعتمد. */
  juzDone: number
  /** بلغ الفاتحة 1:7 في نهايةٍ **معتمَدة** أو كان محفوظُه عند الالتحاق 30 جزءاً؛ المسوّدةُ والمُرسَل لا يُختم بهما. */
  khatm: boolean
}

export interface BuildRowsInput {
  students: { id: string, full_name: string, enrollment_date: string | null, quran_parts: number | null }[]
  /** سجلّاتُ هذا الشهر. */
  records: QuranRecordRow[]
  /** سجلّاتُ الطلاب لهذا الشهر في تقارير حلقاتٍ أخرى (طالبٌ نُقل بعد رصده)؛ سجلُّ هذه الحلقة يغلبها. */
  elsewhereRecords?: QuranRecordRow[]
  /** آخرُ «إلى» في شهرٍ سابق (أيّ حالة). */
  previousEnds: Record<string, Position | null>
  /** آخرُ «إلى» معتمَد. */
  approvedEnds: Record<string, Position | null>
  /** أيامُ الحلقة في الشهر. */
  days: string[]
  /** يُقسَّط المطلوبُ بالحضور (الافتراض)؛ false ← كاملاً للجميع مع بقاء أيام الحضور للعرض (`prorationApplies`). */
  prorate?: boolean
  /** نظامُ المسارين (`tracksApply`): غيرُ المحتسب «كثير الغياب» ولو لم يُرصد، والتقسيطُ بالعذر وحده. */
  tracks?: boolean
  /** `kind` (بعذر/بلا) لقانون الغياب؛ غيابُه (نسخُ جهازٍ قديمة) يعدّ الغيابَ كلَّه بلا عذر. */
  absences: { student_id: string, day: string, kind?: string | null }[]
  target: number | null
  /** تخفيضُ الاختبار لكلّ طالب (`examReliefs`). */
  reliefs?: Record<string, number>
  juz: ProgramJuz[]
  ayahCountOf: (surah: number) => number
}

function toPosition(surah: number | null, ayah: number | null): Position | null {
  return surah === null || ayah === null ? null : { surah, ayah }
}

function toMonthRecord(r: QuranRecordRow): MonthRecord {
  return {
    id: r.id,
    from: toPosition(r.from_surah, r.from_ayah),
    to: toPosition(r.to_surah, r.to_ayah),
    pagesMemorized: r.pages_memorized,
    pagesReviewed: r.pages_reviewed,
    notes: r.notes
  }
}

/** صفوفُ طلاب الحلقة لشهرٍ واحد؛ لا تغيّر المدخلات. */
export function buildStudentRows(input: BuildRowsInput): StudentMonthRow[] {
  const recordByStudent = new Map(input.records.map(r => [r.student_id, toMonthRecord(r)]))
  const elsewhereByStudent = new Map<string, MonthRecord>()
  for (const r of input.elsewhereRecords ?? []) {
    if (!elsewhereByStudent.has(r.student_id)) elsewhereByStudent.set(r.student_id, toMonthRecord(r))
  }
  const absentDays = new Map<string, Set<string>>()
  const excusedDays = new Map<string, Set<string>>()
  for (const a of input.absences) {
    const set = absentDays.get(a.student_id) ?? new Set<string>()
    set.add(a.day)
    absentDays.set(a.student_id, set)
    if (a.kind === 'excused') excusedDays.set(a.student_id, (excusedDays.get(a.student_id) ?? new Set<string>()).add(a.day))
  }

  return input.students.map((s) => {
    const { held: daysHeld, attended: daysAttended } = countAttendance(input.days, absentDays.get(s.id), s.enrollment_date)
    const own = recordByStudent.get(s.id) ?? null
    const elsewhere = own ? null : elsewhereByStudent.get(s.id) ?? null
    const record = own ?? elsewhere
    const previous = input.previousEnds[s.id] ?? null
    const heldParts = Math.max(0, Math.min(PROGRAM_JUZ_COUNT, s.quran_parts ?? 0))
    const relief = input.reliefs?.[s.id] ?? 0
    const exc = excusedDays.get(s.id)
    const excused = exc ? input.days.filter(d => exc.has(d) && (!s.enrollment_date || d >= s.enrollment_date)).length : 0
    const plan = input.tracks
      ? prorateByExcused({
          required: input.target,
          monthDays: input.days.length,
          excused,
          // ما قبل التحاقه غيرُ حضور: المقامُ أيامُ الحلقة كلُّها
          counted: isCounted(daysAttended, input.days.length, excused) ?? true,
          relief
        })
      : input.prorate === false
        ? proratePlan({ required: input.target, daysHeld: null, daysAttended: null, relief })
        : proratePlan({ required: input.target, daysHeld, daysAttended, monthDays: input.days.length, relief, excused })
    const pages = record ? record.pagesMemorized : null

    return {
      studentId: s.id,
      name: s.full_name,
      record,
      recordedElsewhere: elsewhere !== null,
      suggestedFrom: previous ? nextPosition(previous, input.ayahCountOf) : startForNewStudent(s.quran_parts ?? 0, input.juz),
      suggestedFromPrevious: previous !== null,
      daysHeld,
      daysAttended,
      daysExcused: excused,
      plan,
      outcome: input.tracks && plan.basis === 'absentee' ? 'absentee' : outcomeOf(pages, plan),
      // الأعلى من المعتمَد في النظام وما كان يحفظه عند التحاقه
      juzDone: Math.max(completedJuz(input.approvedEnds[s.id] ?? null, input.juz), heldParts),
      khatm: isKhatm(input.approvedEnds[s.id] ?? null) || heldParts >= PROGRAM_JUZ_COUNT
    }
  })
}

/** عدّادُ النتائج ونسبةُ المرصودين (غيرُ «لم يُرصد») مقرَّبةً؛ صفرٌ لقائمةٍ فارغة. */
export function summarizeOutcomes(rows: StudentMonthRow[]): Record<Outcome, number> & { recordedPct: number } {
  const summary = { done: 0, near: 0, short: 0, absentee: 0, unmeasured: 0, unrecorded: 0 }
  for (const r of rows) summary[r.outcome]++
  const recordedPct = rows.length ? Math.round(((rows.length - summary.unrecorded) / rows.length) * 100) : 0
  return { ...summary, recordedPct }
}

/**
 * مرآةٌ لـ `can_approve_report_in_halaqa` للواجهة وحدها (الحكمُ للقاعدة): المشرفُ الميدانيّ لحلقته وحده
 * (قرار 2026-10-21 — لا الإداريُّ ولا المديرةُ احتياطاً). `gender` باقٍ في الشكل لمن يمرّره.
 */
export function canApproveReport(
  role: string | null,
  profileId: string | null,
  halaqa: { gender?: 'male' | 'female', supervisor_id: string | null }
): boolean {
  return role === 'field_supervisor' && !!profileId && halaqa.supervisor_id === profileId
}

/**
 * مرآةٌ لـ `private.can_return_report_in_halaqa` (طلب المستخدم 2026-12-01): إعادةُ المُرسَل أو المعتمَد إلى المعلّم بملاحظة —
 * المشرفُ المعتمِد، والمديرُ الإداريّ لكلّ الحلقات، والمديرةُ الإدارية لحلقات البنات، والمديرُ الفنيّ لحلقات البنين.
 * إعادةٌ لا اعتماد: الاعتمادُ يبقى للمشرف وحده (`canApproveReport`).
 */
export function canReturnReport(
  role: string | null,
  profileId: string | null,
  halaqa: { gender?: 'male' | 'female', supervisor_id: string | null }
): boolean {
  if (canApproveReport(role, profileId, halaqa)) return true
  if (role === 'admin_manager') return true
  return (role === 'women_admin' && halaqa.gender === 'female') || (role === 'technical_manager' && halaqa.gender === 'male')
}
