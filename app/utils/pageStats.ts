/**
 * أرقامُ رأس الشاشات (طلب المستخدم 2026-10-21: «في كلّ تبويب أرقامُ إحصائياتٍ عامّة بحسب عنوانه»).
 * كلُّ دالّةٍ تأخذ صفوفَ الشاشة المحمّلةَ أصلاً (فتتبع نطاقَ RLS وتصفيتَها، بلا طلباتٍ جديدة) وتُرجع
 * بنودَ `UiStatStrip` جاهزة. مختبَرةٌ في pageStats.test.ts.
 */
import type { StatItem } from '~/components/ui/StatStrip.vue'
import { formatAmount, isolateLtr } from '~/utils/transport'

const round1 = (n: number) => Math.round(n * 10) / 10
/** شهرُ تاريخٍ `YYYY-MM-DD` = شهرُ اليوم؟ */
const sameMonth = (iso: string | null | undefined, today: string) => !!iso && iso.slice(0, 7) === today.slice(0, 7)

/** الطلاب: النشطون، وغيرُ النشطين (منقطع/متخرّج/منقول)، والملتحقون هذا الشهر، ومتوسّطُ المحفوظ عند الالتحاق. */
/** `female`: قسمُ البنات (المديرة الإدارية — 2026-10-22). */
export function studentStats(rows: { status: string, enrollment_date: string | null, quran_parts: number | null }[], today: string, female = false): StatItem[] {
  const active = rows.filter(s => s.status === 'active')
  const parts = active.map(s => s.quran_parts).filter((p): p is number => p !== null)
  return [
    { key: 'active', icon: 'i-lucide-graduation-cap', value: active.length, label: female ? 'طالبةً نشطة' : 'طالباً نشطاً' },
    { key: 'inactive', icon: 'i-lucide-user-minus', tone: 'neutral', value: rows.length - active.length, label: female ? 'غيرُ نشطة (منقطعة/متخرّجة/منقولة)' : 'غيرُ نشط (منقطع/متخرّج/منقول)' },
    { key: 'new', icon: 'i-lucide-user-plus', tone: 'green', value: active.filter(s => sameMonth(s.enrollment_date, today)).length, label: female ? 'التحقت هذا الشهر' : 'التحق هذا الشهر' },
    { key: 'parts', icon: 'i-lucide-book-open-check', value: parts.length ? String(round1(parts.reduce((a, b) => a + b, 0) / parts.length)) : '—', label: 'جزءاً محفوظاً متوسّطاً عند الالتحاق' }
  ]
}

/** المواصلات: رحلاتُ الشهر، ومجموعُها، والمسدَّدُ منه، وغيرُ المسدَّد. */
export function transportStats(trips: { amount: number | string, paid: boolean }[]): StatItem[] {
  const sum = (list: typeof trips) => Math.round(list.reduce((s, t) => s + Number(t.amount), 0) * 100) / 100
  const money = (n: number) => isolateLtr(formatAmount(n))
  const unpaid = trips.filter(t => !t.paid)
  return [
    { key: 'trips', icon: 'i-lucide-bus', value: trips.length, label: 'رحلة في الشهر' },
    { key: 'total', icon: 'i-lucide-wallet', tone: 'neutral', value: money(sum(trips)), label: 'المجموع' },
    { key: 'paid', icon: 'i-lucide-circle-check', tone: 'green', value: money(sum(trips.filter(t => t.paid))), label: 'المسدَّد' },
    { key: 'unpaid', icon: 'i-lucide-clock', tone: unpaid.length ? 'err' : 'neutral', value: money(sum(unpaid)), label: 'غيرُ المسدَّد' }
  ]
}

/** التنبيهات: كلُّها، والجديدةُ بلا إقرار، والمُقَرُّ بها، والإنذاراتُ النهائية. */
export function alertStats(rows: { status: string, severity: string }[]): StatItem[] {
  const fresh = rows.filter(a => a.status === 'new').length
  return [
    { key: 'all', icon: 'i-lucide-bell', value: rows.length, label: 'تنبيهاً' },
    { key: 'new', icon: 'i-lucide-bell-ring', tone: fresh ? 'err' : 'neutral', value: fresh, label: 'بانتظار الإقرار' },
    { key: 'ack', icon: 'i-lucide-check-check', tone: 'green', value: rows.filter(a => a.status === 'acknowledged').length, label: 'أُقِرّ بها' },
    { key: 'final', icon: 'i-lucide-triangle-alert', tone: 'neutral', value: rows.filter(a => a.severity === 'final_warning').length, label: 'إنذاراً نهائيّاً' }
  ]
}

/** نتائجُ الاختبارات: كلُّها، والمجتازون، وغيرُ المجتازين، ونسبةُ الاجتياز، ومتوسّطُ العلامة. */
export function examResultStats(
  rows: { studentId: string, passed: boolean | null, total_score: number | null }[], maxTotal: number, female = false
): StatItem[] {
  const passed = rows.filter(r => r.passed === true).length
  const failed = rows.filter(r => r.passed === false).length
  const scores = rows.map(r => r.total_score).filter((s): s is number => s !== null)
  const decided = passed + failed
  // عددُ الطلاب المختبَرين في المعروض (طلب المستخدم 2026-12-10) — الطالبُ ذو الاختبارين يُعدّ مرّة، وعددُ النتائج في التسمية الفرعية
  const students = new Set(rows.map(r => r.studentId)).size
  return [
    { key: 'students', icon: 'i-lucide-users', value: students, label: female ? 'طالبةً مختبَرة' : 'طالباً مختبَراً', sub: `في ${rows.length} نتيجة اختبار` },
    { key: 'passed', icon: 'i-lucide-award', tone: 'green', value: passed, label: 'مجتازاً', ...(decided ? { sub: `${Math.round((passed / decided) * 100)}٪ من المحسوم` } : {}) },
    { key: 'failed', icon: 'i-lucide-rotate-ccw', tone: failed ? 'err' : 'neutral', value: failed, label: 'غيرَ مجتاز (يعيد)' },
    // الرقمُ وحده (كان «87.5 / 99» ينكسر سطرين على الجوال)، والحدُّ في التسمية
    { key: 'avg', icon: 'i-lucide-gauge', value: scores.length ? String(round1(scores.reduce((a, b) => a + b, 0) / scores.length)) : '—', label: `متوسّطُ العلامة من ${maxTotal}` }
  ]
}

/** خطةُ الاختبارات: الدوراتُ، والمراحلُ، والأجزاءُ التي تغطّيها، وأطولُ دورة. */
export function examPlanStats(cycles: { stage_number: number, parts_from: number, parts_to: number }[]): StatItem[] {
  const covered = new Set<number>()
  let longest = 0
  for (const c of cycles) {
    for (let j = c.parts_from; j <= c.parts_to; j++) covered.add(j)
    longest = Math.max(longest, c.parts_to - c.parts_from + 1)
  }
  return [
    { key: 'cycles', icon: 'i-lucide-list-ordered', value: cycles.length, label: 'دورةً مرحليّة' },
    { key: 'stages', icon: 'i-lucide-layers', tone: 'neutral', value: new Set(cycles.map(c => c.stage_number)).size, label: 'مراحل' },
    { key: 'parts', icon: 'i-lucide-book-open', tone: 'green', value: covered.size, label: 'جزءاً تغطّيه الخطة' },
    { key: 'longest', icon: 'i-lucide-ruler', value: longest, label: 'أجزاءً في أطول دورة' }
  ]
}

/** المستخدمون (العاملون): النشطون، والمعطَّلون، والمعلّمون، والمشرفون الميدانيون — نشطين. */
type G = { gender: string | null }
const byG = <T extends G>(rows: T[], g: string) => rows.filter(r => r.gender === g)
const avgOf = (ns: number[]) => ns.length ? round1(ns.reduce((a, b) => a + b, 0) / ns.length) : null

/** الطلاب مفصولين بين البنين والبنات (لمن يرى القسمين — 2026-10-22). */
export function studentSplitStats(rows: (G & { status: string, enrollment_date: string | null, quran_parts: number | null })[], today: string) {
  const act = (rs: typeof rows) => rs.filter(s => s.status === 'active')
  const parts = (rs: typeof rows) => act(rs).map(s => s.quran_parts).filter((p): p is number => p !== null)
  const m = byG(rows, 'male')
  const f = byG(rows, 'female')
  return [
    { key: 'active', icon: 'i-lucide-graduation-cap', label: 'الطلاب والطالبات النشطون', male: act(m).length, female: act(f).length, maleLabel: 'طلاب', femaleLabel: 'طالبات' },
    { key: 'inactive', icon: 'i-lucide-user-minus', label: 'غيرُ النشطين', male: m.length - act(m).length, female: f.length - act(f).length, maleLabel: 'طلاب', femaleLabel: 'طالبات' },
    { key: 'new', icon: 'i-lucide-user-plus', label: 'التحقوا هذا الشهر', male: act(m).filter(s => sameMonth(s.enrollment_date, today)).length, female: act(f).filter(s => sameMonth(s.enrollment_date, today)).length, maleLabel: 'طلاب', femaleLabel: 'طالبات' },
    { key: 'parts', icon: 'i-lucide-book-open-check', label: 'متوسّطُ المحفوظ عند الالتحاق', male: avgOf(parts(m)), female: avgOf(parts(f)), maleLabel: 'جزءاً — البنين', femaleLabel: 'جزءاً — البنات', avg: true, total: avgOf(parts(rows)) }
  ]
}

/** الحلقات مفصولةً (لمن يرى القسمين ولم يُصفِّ بالجنس — 2026-10-22). */
export function halqatSplitStats(rows: (G & { status: string | null, student_count: { count: number }[] })[]) {
  const studs = (rs: typeof rows) => rs.reduce((s, h) => s + (h.student_count[0]?.count ?? 0), 0)
  const per = (rs: typeof rows) => rs.length ? round1(studs(rs) / rs.length) : null
  const m = byG(rows, 'male')
  const f = byG(rows, 'female')
  return [
    { key: 'halqat', icon: 'i-lucide-book-open', label: 'الحلقات', male: m.length, female: f.length, maleLabel: 'بنين', femaleLabel: 'بنات' },
    { key: 'students', icon: 'i-lucide-graduation-cap', label: 'الطلاب والطالبات النشطون', male: studs(m), female: studs(f), maleLabel: 'طلاب', femaleLabel: 'طالبات' },
    { key: 'avg', icon: 'i-lucide-users', label: 'متوسّطُ الحلقة', male: per(m), female: per(f), maleLabel: 'طالباً للحلقة', femaleLabel: 'طالبةً للحلقة', avg: true, total: per(rows) }
  ]
}

/** المشرفون مفصولين (لمن يرى القسمين — 2026-10-22). */
export function supervisorSplitStats(rows: (G & { halqat: number, commitment: number | null })[]) {
  const rated = (rs: typeof rows) => rs.map(r => r.commitment).filter((c): c is number => c !== null)
  const avgPct = (rs: typeof rows) => {
    const a = avgOf(rated(rs))
    return a === null ? null : Math.round(a)
  }
  const m = byG(rows, 'male')
  const f = byG(rows, 'female')
  return [
    { key: 'sups', icon: 'i-lucide-users-round', label: 'المشرفون والمشرفات', male: m.length, female: f.length, maleLabel: 'مشرفون', femaleLabel: 'مشرفات' },
    { key: 'halqat', icon: 'i-lucide-book-open', label: 'الحلقات المسندة', male: m.reduce((s, r) => s + r.halqat, 0), female: f.reduce((s, r) => s + r.halqat, 0), maleLabel: 'بنين', femaleLabel: 'بنات' },
    { key: 'idle', icon: 'i-lucide-user-x', label: 'بلا حلقة', male: m.filter(r => !r.halqat).length, female: f.filter(r => !r.halqat).length, maleLabel: 'مشرفون', femaleLabel: 'مشرفات' },
    { key: 'commit', icon: 'i-lucide-gauge', label: 'إنجازُ الزيارات هذا الشهر', male: avgPct(m), female: avgPct(f), maleLabel: 'متوسّط البنين', femaleLabel: 'متوسّط البنات', avg: true, total: avgPct(rows), suffix: '٪' }
  ]
}

/** أرقامُ الحسابات مفصولةً بين البنين والبنات (`DashboardGenderSplit`) — لمن يرى القسمين (2026-10-22). */
export function userSplitStats(rows: { status: string, role: string, gender: string | null }[]) {
  const n = (f: (u: { status: string, role: string }) => boolean, g: string) => rows.filter(u => u.gender === g && f(u)).length
  const pair = (f: (u: { status: string, role: string }) => boolean) => ({ male: n(f, 'male'), female: n(f, 'female') })
  const active = (u: { status: string }) => u.status === 'active'
  const role = (r: string) => (u: { status: string, role: string }) => active(u) && u.role === r
  return [
    { key: 'active', icon: 'i-lucide-users', label: 'الحسابات النشطة', ...pair(active), maleLabel: 'ذكور', femaleLabel: 'إناث' },
    { key: 'disabled', icon: 'i-lucide-user-x', label: 'الحسابات المعطَّلة', ...pair(u => !active(u)), maleLabel: 'ذكور', femaleLabel: 'إناث' },
    { key: 'teachers', icon: 'i-lucide-book-open', label: 'المعلّمون والمعلّمات', ...pair(role('teacher')), maleLabel: 'معلّمون', femaleLabel: 'معلّمات' },
    { key: 'sups', icon: 'i-lucide-shield-check', label: 'المشرفون والمشرفات', ...pair(role('field_supervisor')), maleLabel: 'مشرفون', femaleLabel: 'مشرفات' },
    { key: 'examiners', icon: 'i-lucide-award', label: 'المختبِرون والمختبِرات', ...pair(role('examiner')), maleLabel: 'مختبِرون', femaleLabel: 'مختبِرات' }
  ]
}

/** `female`: عاملاتُ قسم البنات (المديرة الإدارية — 2026-10-22). */
export function userStats(rows: { status: string, role: string }[], female = false): StatItem[] {
  const active = rows.filter(u => u.status === 'active')
  return [
    { key: 'active', icon: 'i-lucide-users', value: active.length, label: 'حساباً نشطاً' },
    { key: 'disabled', icon: 'i-lucide-user-x', tone: 'neutral', value: rows.length - active.length, label: 'حساباً معطَّلاً' },
    { key: 'teachers', icon: 'i-lucide-book-open', tone: 'green', value: active.filter(u => u.role === 'teacher').length, label: female ? 'معلّمةً' : 'معلّماً' },
    { key: 'supervisors', icon: 'i-lucide-clipboard-check', value: active.filter(u => u.role === 'field_supervisor').length, label: female ? 'مشرفةً ميدانيّة' : 'مشرفاً ميدانيّاً' }
  ]
}

/** المشرفون: عددُهم، والحلقاتُ المسندة، ومن بلا حلقة، ومتوسّطُ «إنجاز الزيارات» لشهر اليوم (لمن له حلقاتٌ نشطة). */
/** `female`: قسمُ البنات (المديرة الإدارية) — «مشرفةً ميدانيّة» (2026-10-22). */
export function supervisorStats(rows: { halqat: number, commitment: number | null }[], female = false): StatItem[] {
  const rated = rows.map(r => r.commitment).filter((c): c is number => c !== null)
  const idle = rows.filter(r => r.halqat === 0).length
  return [
    { key: 'sups', icon: 'i-lucide-users-round', value: rows.length, label: female ? 'مشرفةً ميدانيّة' : 'مشرفاً ميدانيّاً' },
    { key: 'halqat', icon: 'i-lucide-book-open', tone: 'green', value: rows.reduce((s, r) => s + r.halqat, 0), label: 'حلقةً مسندة' },
    { key: 'idle', icon: 'i-lucide-user-x', tone: idle ? 'err' : 'neutral', value: idle, label: 'بلا حلقة' },
    { key: 'commit', icon: 'i-lucide-gauge', value: rated.length ? `${Math.round(rated.reduce((a, b) => a + b, 0) / rated.length)}٪` : '—', label: 'متوسّطُ إنجاز الزيارات هذا الشهر' }
  ]
}

/** الأخبار: كلُّها، والمنشورة، والمسودّات، وأخبارُ هذا الشهر. */
export function newsStats(rows: { published: boolean, news_date: string }[], today: string): StatItem[] {
  return [
    { key: 'all', icon: 'i-lucide-newspaper', value: rows.length, label: 'خبراً' },
    { key: 'pub', icon: 'i-lucide-globe', tone: 'green', value: rows.filter(n => n.published).length, label: 'منشوراً' },
    { key: 'draft', icon: 'i-lucide-file-pen', tone: 'neutral', value: rows.filter(n => !n.published).length, label: 'مسودّة' },
    { key: 'month', icon: 'i-lucide-calendar', value: rows.filter(n => sameMonth(n.news_date, today)).length, label: 'خبراً هذا الشهر' }
  ]
}

/** المحاضر: كلُّها، والمعتمَدة، والمسودّات، ومحاضرُ هذا الشهر. */
export function minutesStats(rows: { status: string, meeting_date: string }[], today: string): StatItem[] {
  return [
    { key: 'all', icon: 'i-lucide-notebook-pen', value: rows.length, label: 'محضراً' },
    { key: 'final', icon: 'i-lucide-check-check', tone: 'green', value: rows.filter(m => m.status === 'final').length, label: 'معتمَداً' },
    { key: 'draft', icon: 'i-lucide-file-pen', tone: 'neutral', value: rows.filter(m => m.status === 'draft').length, label: 'مسودّة' },
    { key: 'month', icon: 'i-lucide-calendar', value: rows.filter(m => sameMonth(m.meeting_date, today)).length, label: 'اجتماعاً هذا الشهر' }
  ]
}
