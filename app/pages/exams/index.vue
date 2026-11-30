<script setup lang="ts">
/**
 * الاختبارات (§4.16) بالدورات المرحليّة (`exam_cycles`) — موجّهة بالدور:
 * - المعلّم: يرشّح كلَّ طالبٍ لدورته المستحقّة الثابتة ويرسل القائمة، ويسحب المعلّق (ExamsNominate).
 * - المختبِر لحلقاته والمديران احتياطاً: طابورُ الرصد بالدورة (ExamsGradeQueue + ExamsGradeModal)؛
 *   الاجتيازُ يرفع الأجزاء بمُشغِّلٍ في القاعدة، وإشعارا الترشيح والرصد يصدران منها تلقائياً.
 * - الجميع: متابعة النتائج حسب النطاق (ExamsResultsBrowser بفلاتر هرمية).
 * ولمن يرصد تبويبان (طلب المستخدم 2026-11-30): «الاختبارات الواردة» بعدد البنود و«النتائج»، والتبويبُ في الرابط (`?tab=results`)؛
 * واللوحتان مركّبتان معاً (`v-show`) فلا تضيع الفلاتر ولا يُعاد الجلب عند التنقّل.
 * المختبِرُ بلا اتصال (2026-10-29): يرصد على جهازه (ExamsGradeQueue)، والنتائجُ السابقة تحتاج اتصالاً.
 */
import type { SegmentTab } from '~/components/ui/SegmentTabs.vue'
import { EXAM_MAX_TOTAL } from '~/constants/exams'
import { queueOnline } from '~/composables/useOfflineQueue'

definePageMeta({ layout: 'dashboard' })
useSeoMeta({ title: 'الاختبارات — ترجمان' })

const { isTeacher, isManager, isExaminer, isWomenAdmin } = usePermissions()
/** الرصد: المختبِر لحلقاته، والمديران (الإداري والفني) احتياطاً — كما يسمح RLS. */
const canGrade = computed(() => isManager.value || isExaminer.value)
/** التبويبان لمن يرصد وحده؛ والمعلّمُ ومن يتابع فقط بلا تبويبات. */
const tabbed = computed(() => !isTeacher.value && canGrade.value)

const subtitle = computed(() => {
  if (isTeacher.value) return 'لكلّ طالبٍ دورتُه المستحقّة بالترتيب — حدّد من تراه جاهزاً وأرسل القائمة للمختبِر.'
  if (canGrade.value) return `الاختبارات الواردة من المعلّمين — افتح كلّ اختبار وارصد نتيجته من ${EXAM_MAX_TOTAL}، وتابع النتائج في نطاقك.`
  return isWomenAdmin.value ? 'تابعي نتائج اختبارات الطالبات في قسمك.' : 'تابع نتائج اختبارات الطلاب في نطاقك.'
})

type Tab = 'incoming' | 'results'
const route = useRoute()
const router = useRouter()
const tab = ref<Tab>(route.query.tab === 'results' ? 'results' : 'incoming')
watch(tab, t => router.replace({ query: { ...route.query, tab: t === 'results' ? 'results' : undefined } }))

const queueRef = ref<{ count: number } | null>(null)
const tabs = computed<SegmentTab<Tab>[]>(() => [
  { key: 'incoming', label: 'الاختبارات الواردة', icon: 'i-lucide-inbox', count: queueRef.value?.count || undefined },
  { key: 'results', label: 'النتائج', icon: 'i-lucide-chart-column' }
])

const resultsRef = ref<{ refresh: () => Promise<void> } | null>(null)
async function onGraded() {
  await resultsRef.value?.refresh()
}
</script>

<template>
  <div class="exams">
    <UiPageHeader
      title="الاختبارات"
      :subtitle="subtitle"
    />

    <ClientOnly>
      <UiSegmentTabs
        v-if="tabbed"
        v-model="tab"
        :tabs="tabs"
        label="عروض الاختبارات"
        class="ex-tabs"
      />

      <ExamsNominate v-if="isTeacher" />
      <div
        v-else-if="canGrade"
        v-show="tab === 'incoming'"
        id="panel-incoming"
        role="tabpanel"
        aria-labelledby="tab-incoming"
      >
        <ExamsGradeQueue
          ref="queueRef"
          @graded="onGraded"
        />
      </div>

      <!-- النتائج (للجميع، بفلاتر هرمية حسب النطاق) — وبلا اتصالٍ لا نسخةَ لها على الجهاز -->
      <div
        v-show="!tabbed || tab === 'results'"
        :id="tabbed ? 'panel-results' : undefined"
        :role="tabbed ? 'tabpanel' : undefined"
        :aria-labelledby="tabbed ? 'tab-results' : undefined"
        :class="{ 'results-slot': !tabbed }"
      >
        <p
          v-if="!queueOnline"
          class="offline-note"
        >
          النتائج السابقة تحتاج اتصالاً.
        </p>
        <ExamsResultsBrowser
          v-else
          ref="resultsRef"
        />
      </div>
    </ClientOnly>
  </div>
</template>

<style scoped>
.ex-tabs { margin-bottom: 18px; }
.results-slot { margin-top: 30px; }
.offline-note { margin: 0; font-size: 14px; color: var(--ink-2); }
</style>
