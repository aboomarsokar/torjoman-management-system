<script setup lang="ts">
/**
 * تعديلُ درجات نتيجةٍ مرصودة (طلب المستخدم 2026-12-09) — يُفتح من «تعديل الدرجات» في نافذة تفصيل النتيجة.
 * الخاناتُ معبّأةٌ بالدرجات الحالية، والحكمُ الحيّ على علامة الاجتياز يومَ الرصد (`pass_mark_snapshot` لا يتغيّر بالتعديل).
 * يحفظ الدرجاتِ والملاحظاتِ وحدها (لا المختبِرَ ولا التاريخ)، والقاعدةُ تعيد المجموعَ والاجتياز. من يعدّل: سياسةُ
 * `results_update` (المدير الإداريّ، والفنيّ لطلاب البنين، والمختبِرُ لما رصده)؛ والصفرُ صفوفاً يعني رفضاً.
 */
import type { Database } from '~/types/database.types'
import {
  TAJWEED_MAX, TAJWEED_MIN, emptyScoreForm, scoreFormFrom, scoreValues, tajweedInvalid, type ScoreForm, type ScoreValues
} from '~/utils/exams/scoreForm'

/** النتيجةُ المعدَّلة: معرّفُها ودرجاتُها الحالية وملاحظاتُها، وعلامةُ الاجتياز يومَ رصدها، وعنوانُها للعرض. */
type EditTarget = ScoreValues & {
  id: string
  notes: string | null
  pass_mark_snapshot: number
  title: string
  detail: string
}

const props = defineProps<{ target: EditTarget | null, studentName: string }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })

const supabase = useSupabaseClient<Database>()
const { handle } = useErrorHandler()
const toast = useToast()

const scores = ref<ScoreForm>(emptyScoreForm())
const notes = ref('')

// التعبئةُ من النتيجة عند كلّ فتح
watch(open, (v) => {
  if (!v || !props.target) return
  scores.value = scoreFormFrom(props.target)
  notes.value = props.target.notes ?? ''
}, { immediate: true })

const saving = ref(false)
async function save() {
  if (!props.target) return
  if (tajweedInvalid(scores.value.tajweed_score)) {
    toast.add({ title: `درجة التجويد من ${TAJWEED_MIN} إلى ${TAJWEED_MAX}.`, color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  saving.value = true
  try {
    const { data, error } = await supabase.from('exam_results')
      .update({ ...scoreValues(scores.value), notes: notes.value.trim() || null })
      .eq('id', props.target.id)
      .select('id')
    if (error) throw error
    if (!data?.length) throw new Error('لا تملك صلاحية تعديل هذه النتيجة.')
    toast.add({ title: 'تم تعديل الدرجات.', color: 'success', icon: 'i-lucide-circle-check' })
    open.value = false
    emit('saved')
  } catch (err) {
    handle(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`تعديل درجات: ${studentName}`"
  >
    <template #body>
      <div
        v-if="target"
        class="edit"
      >
        <div class="edit-target">
          <strong>{{ target.title }}</strong>
          <span v-if="target.detail">{{ target.detail }}</span>
        </div>
        <p class="edit-hint">
          علامة الاجتياز يوم الرصد: <strong>{{ target.pass_mark_snapshot }}</strong>.
          يُعاد حساب المجموع والاجتياز بعد الحفظ.
        </p>
        <ExamsScoreFields
          v-model="scores"
          :pass-mark="target.pass_mark_snapshot"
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
        <div class="edit-actions">
          <UButton
            label="إلغاء"
            color="neutral"
            variant="ghost"
            size="lg"
            :ui="{ base: 'rounded-[13px]' }"
            @click="open = false"
          />
          <UButton
            label="حفظ التعديل"
            color="primary"
            size="lg"
            icon="i-lucide-check"
            :loading="saving"
            :ui="{ base: 'rounded-[13px] font-semibold min-h-11' }"
            @click="save"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.edit { display: flex; flex-direction: column; gap: 16px; }
.edit-hint { margin: 0; font-size: 14px; color: var(--ink-2); }
.edit-target { display: flex; flex-direction: column; gap: 2px; padding: 12px 16px; border-radius: 13px; background: var(--blue-soft); color: var(--blue-ink); font-size: 13.5px; }
.edit-target strong { font-size: 15px; }
.edit-actions { display: flex; justify-content: flex-end; gap: 10px; }
</style>
