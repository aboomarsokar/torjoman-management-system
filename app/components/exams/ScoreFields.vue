<script setup lang="ts">
/**
 * خاناتُ درجات الاختبار ومجموعُها الحيّ وحكمُه — مشتركةٌ بين نافذة الرصد (`GradeModal`) ونافذة تعديل الدرجات
 * (`EditResultModal`، طلب المستخدم 2026-12-09). كلُّ سؤالٍ بفروعه (الحفظ والفهم والتدبّر) من 10، والتجويدُ من 7 إلى 9.
 * الحدودُ والتقريبُ في `utils/exams/scoreForm.ts`.
 */
import { EXAM_MAX_TOTAL, EXAM_SCORE_STEP } from '~/constants/exams'
import { passVerdict } from '~/utils/examOutbox'
import {
  SCORE_GROUPS, branchLabel, clampScoreText, maxFor, minFor, scoreFormTotal, tajweedInvalid,
  type ScoreForm, type ScoreKey
} from '~/utils/exams/scoreForm'

/** علامةُ الاجتياز للحكم الحيّ (`null` ← بلا حكم). */
const props = defineProps<{ passMark: number | null }>()
const form = defineModel<ScoreForm>({ required: true })

const total = computed(() => scoreFormTotal(form.value))
const verdict = computed(() => passVerdict(total.value, props.passMark))
const tajweedBad = computed(() => form.value.tajweed_score !== '' && tajweedInvalid(form.value.tajweed_score))

function onInput(key: ScoreKey) {
  const next = clampScoreText(key, form.value[key])
  if (next !== form.value[key]) form.value[key] = next
}
</script>

<template>
  <div class="groups">
    <div
      v-for="g in SCORE_GROUPS"
      :key="g.title"
      class="qgroup"
      :class="{ single: g.keys.length === 1 }"
    >
      <div class="qgroup-title">
        {{ g.title }}
      </div>
      <div class="qgroup-fields">
        <div
          v-for="k in g.keys"
          :key="k"
          class="qfield"
        >
          <label
            class="qfield-label"
            :for="`score-${k}`"
          >{{ branchLabel(k) }}</label>
          <input
            :id="`score-${k}`"
            v-model="form[k]"
            type="number"
            :min="minFor(k)"
            :max="maxFor(k)"
            :step="EXAM_SCORE_STEP"
            inputmode="decimal"
            dir="ltr"
            class="qfield-input"
            :class="{ invalid: k === 'tajweed_score' && tajweedBad }"
            :aria-invalid="k === 'tajweed_score' && tajweedBad"
            @input="onInput(k)"
          >
          <span class="qfield-of">/{{ maxFor(k) }}</span>
        </div>
      </div>
    </div>
  </div>
  <div
    class="total"
    :class="{ ok: verdict === 'passed' }"
  >
    المجموع: <strong>{{ total }}</strong> / {{ EXAM_MAX_TOTAL }}
    <span
      v-if="verdict"
      class="pill"
    >{{ verdict === 'passed' ? 'مجتاز' : 'غير مجتاز' }}</span>
  </div>
</template>

<style scoped>
.groups { display: flex; flex-direction: column; gap: 14px; }
.qgroup { background: var(--surface-2); border: 1px solid var(--line); border-radius: 15px; padding: 14px 16px; }
.qgroup-title { font-size: 14px; font-weight: 700; color: var(--ink); margin-bottom: 12px; }
.qgroup-fields { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.qgroup.single .qgroup-fields { grid-template-columns: 1fr; max-width: 240px; }
.qfield { display: flex; flex-direction: column; gap: 6px; position: relative; }
.qfield-label { font-size: 13px; color: var(--ink-2); font-weight: 600; }
.qfield-input { width: 100%; height: 52px; padding: 0 14px; border-radius: 12px; border: 1.5px solid var(--line-2); background: var(--surface); color: var(--ink); font-size: 20px; font-weight: 700; text-align: center; outline: none; font-variant-numeric: tabular-nums; }
.qfield-input:focus { border-color: var(--blue); box-shadow: 0 0 0 3px var(--ring); }
.qfield-input.invalid { border-color: var(--err); }
.qfield-of { position: absolute; inset-inline-end: 12px; bottom: 15px; font-size: 12px; color: var(--ink-3); pointer-events: none; }
.total { display: flex; align-items: center; gap: 10px; font-size: 16px; color: var(--ink-2); padding: 12px 16px; border-radius: 13px; background: var(--surface-2); border: 1px solid var(--line); }
.total strong { font-size: 22px; color: var(--ink); }
.total .pill { margin-inline-start: auto; height: 28px; padding: 0 12px; display: inline-flex; align-items: center; border-radius: 999px; background: var(--err-soft); color: var(--err); font-size: 13px; font-weight: 700; }
.total.ok .pill { background: var(--green-soft); color: var(--green-ink); }

@media (max-width: 560px) { .qgroup-fields { grid-template-columns: 1fr 1fr; } }
</style>
