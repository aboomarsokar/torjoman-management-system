<script setup lang="ts">
/**
 * نافذة رصد نتيجة الاختبار (§4.10) — كل سؤال بتفريعاته (حفظ/فهم/تدبّر) + التجويد،
 * كل خانة من 10 والتجويد من 7 إلى 9، والمجموع من 99. تُعرض دورةُ البند ونطاقُها وحدودُها.
 * تحفظ في exam_results وتُصدر saved للتحديث؛ والرصدُ المكرَّر (23505) يُعرض برسالةٍ عربيّة.
 * المختبِرُ بلا اتصال (2026-10-29): تُحفظ الحمولةُ نفسُها على جهازه (`exam_date` يومَ الحفظ) وتُرفع حين يعود الاتصال.
 */
import type { Database } from '~/types/database.types'
import { gradeErrorMessage } from '~/utils/exams/nomination'
import { gazaToday } from '~/utils/reportWindow'
import { EXAM_MAX_TOTAL } from '~/constants/exams'
import { TAJWEED_MAX, TAJWEED_MIN, emptyScoreForm, scoreValues, tajweedInvalid, type ScoreForm } from '~/utils/exams/scoreForm'
import { EXAM_SAVED_ON_DEVICE, useExamOffline } from '~/composables/useExamOffline'

/** البندُ المرصود: معرّفُه وطالبُه، ونصُّ هدفه (الدورة أو نطاقُ الخطة القديمة) وحدودُه. */
type GradeTarget = {
  id: string
  student: { id: string, full_name: string } | null
  title?: string
  detail?: string
  span?: string
}

/** أعلى مجموعٍ ممكن: تسعةُ أسئلةٍ من 10 + التجويد حتى 9. */
const MAX_TOTAL = EXAM_MAX_TOTAL

const props = defineProps<{ target: GradeTarget | null }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })

const supabase = useSupabaseClient<Database>()
const { profile } = useProfile()
const { handle } = useErrorHandler()
const toast = useToast()

// درجةُ النجاح: من الإعدادات ونسخةِ الجهاز، وبلا قيمةٍ افتراضية في العرض (`null` ← لا علامةَ ولا حكم)
const { passMark } = useExamPassMark()
const { shouldQueue, saveOnDevice } = useExamOffline(passMark)

const scores = ref<ScoreForm>(emptyScoreForm())
const notes = ref('')

// تفريغ الخانات عند كل فتح
watch(open, (v) => {
  if (!v) return
  scores.value = emptyScoreForm()
  notes.value = ''
})

const grading = ref(false)
async function saveGrade() {
  if (!props.target?.student) return
  if (tajweedInvalid(scores.value.tajweed_score)) {
    toast.add({ title: `درجة التجويد من ${TAJWEED_MIN} إلى ${TAJWEED_MAX}.`, color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  grading.value = true
  try {
    const payload = {
      student_id: props.target.student.id,
      exam_list_item_id: props.target.id,
      examiner_id: profile.value?.id ?? null,
      // تُهمله القاعدة وتضع قيمةَ الإعدادات (مُشغّل exam_results_guard_pass_mark)؛ الحقلُ مطلوبٌ في نوع Insert المولَّد
      pass_mark_snapshot: passMark.value ?? 80,
      exam_date: gazaToday(),
      ...scoreValues(scores.value),
      notes: notes.value.trim() || null
    }
    if (shouldQueue()) {
      // بلا اتصال: على الجهاز بالحمولة نفسها، و`exam_date` أعلاه يومُ الحفظ لا يومُ الرفع
      await saveOnDevice({ id: props.target.id, studentName: props.target.student.full_name, title: props.target.title ?? '' }, payload)
      toast.add({ title: EXAM_SAVED_ON_DEVICE, color: 'success', icon: 'i-lucide-circle-check' })
      open.value = false
      emit('saved')
      return
    }
    // عند الاجتياز يرفع مُشغِّل القاعدة (bump_parts_on_pass) الأجزاءَ المثبتة إلى
    // نهاية نطاق المحطة — فلا يحتاج الراصد (المختبِر) صلاحية تعديل الطلاب.
    const { error } = await supabase.from('exam_results').insert(payload)
    if (error) throw error

    toast.add({ title: 'تم رصد النتيجة.', color: 'success', icon: 'i-lucide-circle-check' })
    open.value = false
    emit('saved')
  } catch (err) {
    const known = gradeErrorMessage(err)
    handle(known ? new Error(known) : err)
  } finally {
    grading.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`رصد نتيجة: ${target?.student?.full_name || ''}`"
  >
    <template #body>
      <div class="grade">
        <div
          v-if="target?.title"
          class="grade-target"
        >
          <strong>{{ target.title }}</strong>
          <span v-if="target.detail">{{ target.detail }}</span>
          <span v-if="target.span">{{ target.span }}</span>
        </div>
        <p class="grade-hint">
          كل خانة من 10، والتجويد بين 7 و9 (المجموع من {{ MAX_TOTAL }}).<template v-if="passMark !== null">
            علامة الاجتياز: <strong>{{ passMark }}</strong>.
          </template>
        </p>
        <ExamsScoreFields
          v-model="scores"
          :pass-mark="passMark"
        />
        <UFormField label="ملاحظات (اختياري)">
          <UTextarea
            v-model="notes"
            :rows="2"
            size="lg"
            class="w-full"
            :ui="{ base: 'rounded-[13px]' }"
          />
        </UFormField>
        <div class="form-actions">
          <UButton
            label="إلغاء"
            color="neutral"
            variant="ghost"
            size="lg"
            :ui="{ base: 'rounded-[13px]' }"
            @click="open = false"
          />
          <UButton
            label="حفظ النتيجة"
            color="primary"
            size="lg"
            icon="i-lucide-check"
            :loading="grading"
            :ui="{ base: 'rounded-[13px] font-semibold min-h-11' }"
            @click="saveGrade"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.grade { display: flex; flex-direction: column; gap: 16px; }
.grade-hint { margin: 0; font-size: 14px; color: var(--ink-2); }
.grade-target { display: flex; flex-direction: column; gap: 2px; padding: 12px 16px; border-radius: 13px; background: var(--blue-soft); color: var(--blue-ink); font-size: 13.5px; }
.grade-target strong { font-size: 15px; }
.form-actions { display: flex; justify-content: flex-end; gap: 10px; }
</style>
