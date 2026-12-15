<script setup lang="ts">
/**
 * تسجيلُ تسليم ملازم (المدير الإداري) — لحلقةٍ أو لشخصٍ خارج الكادر باسمه وسببه (2026-12-15)، ثم الملزمةُ
 * وعددُ النسخ والتاريخ وملاحظةٌ (إلزاميةٌ مع السبب «أخرى»). التسليمُ يتكرّر، والتحقّقُ في `useBooklets`.
 */
import { PROJECT_START_DATE } from '~/constants/project'
import { BOOKLETS, EXTERNAL_REASONS, MAX_RECIPIENT_NAME } from '~/constants/booklets'
import type { DeliveryDraft, DeliveryTarget } from '~/composables/useBooklets'
import type { HalaqaLite } from '~/utils/booklets'
import { gazaToday } from '~/utils/reportWindow'

const props = defineProps<{
  halaqat: HalaqaLite[]
  busy: boolean
}>()
const emit = defineEmits<{ save: [draft: DeliveryDraft, today: string] }>()
const open = defineModel<boolean>('open', { required: true })

const today = gazaToday()
const blank = (): DeliveryDraft => ({ target: 'halaqa', halaqaId: undefined, recipientName: '', recipientReason: undefined, booklet: undefined, copies: '', deliveredOn: today, note: '' })
const form = reactive<DeliveryDraft>(blank())
watch(open, (o) => {
  if (o) Object.assign(form, blank())
})

const halaqaItems = computed(() => props.halaqat.map(h => ({
  label: h.status === 'active' ? h.name : `${h.name} (متوقفة)`,
  value: h.id
})))
const TARGETS: { key: DeliveryTarget, label: string, icon: string }[] = [
  { key: 'halaqa', label: 'لحلقة', icon: 'i-lucide-users-round' },
  { key: 'external', label: 'لشخص خارج الكادر', icon: 'i-lucide-user-round' }
]
const reasonItems = Object.entries(EXTERNAL_REASONS).map(([value, label]) => ({ label, value }))
const external = computed(() => form.target === 'external')
const bookletItems = BOOKLETS.map(b => ({ label: `الملزمة ${b.no} — ${b.label}`, value: b.no }))
</script>

<template>
  <UModal
    v-model:open="open"
    title="تسليم ملازم"
    description="سجّل ما استلمته حلقةٌ أو شخصٌ خارج الكادر من نسخ ملزمةٍ واحدة."
  >
    <template #body>
      <div class="form">
        <div
          class="target"
          role="group"
          aria-label="المستلم"
        >
          <UButton
            v-for="t in TARGETS"
            :key="t.key"
            :label="t.label"
            :icon="t.icon"
            :color="form.target === t.key ? 'primary' : 'neutral'"
            :variant="form.target === t.key ? 'solid' : 'outline'"
            :aria-pressed="form.target === t.key"
            block
            :ui="{ base: 'rounded-[12px] min-h-11 font-semibold' }"
            @click="form.target = t.key"
          />
        </div>
        <UFormField
          v-if="!external"
          label="الحلقة"
        >
          <UiSelect
            v-model="form.halaqaId"
            :items="halaqaItems"
            placeholder="اختر الحلقة"
            size="lg"
          />
        </UFormField>
        <template v-else>
          <UFormField label="اسم المستلم">
            <UInput
              v-model="form.recipientName"
              :maxlength="MAX_RECIPIENT_NAME"
              placeholder="الاسم أو الجهة"
              size="lg"
              class="w-full"
              :ui="{ base: 'rounded-[13px] min-h-11' }"
            />
          </UFormField>
          <UFormField label="السبب">
            <UiSelect
              v-model="form.recipientReason"
              :items="reasonItems"
              placeholder="اختر السبب"
              size="lg"
            />
          </UFormField>
        </template>
        <UFormField label="الملزمة">
          <UiSelect
            v-model="form.booklet"
            :items="bookletItems"
            placeholder="اختر الملزمة"
            size="lg"
          />
        </UFormField>
        <div class="pair">
          <UFormField label="عدد النسخ">
            <UInput
              v-model="form.copies"
              inputmode="numeric"
              size="lg"
              class="w-full"
              :ui="{ base: 'rounded-[13px] min-h-11' }"
            />
          </UFormField>
          <UFormField label="تاريخ التسليم">
            <UInput
              v-model="form.deliveredOn"
              type="date"
              :min="PROJECT_START_DATE"
              :max="today"
              size="lg"
              class="w-full"
              :ui="{ base: 'rounded-[13px] min-h-11' }"
            />
          </UFormField>
        </div>
        <UFormField
          :label="external && form.recipientReason === 'other' ? 'تفصيل السبب' : 'ملاحظة'"
          :hint="external && form.recipientReason === 'other' ? 'إلزامي' : 'اختياري'"
        >
          <UInput
            v-model="form.note"
            size="lg"
            class="w-full"
            :ui="{ base: 'rounded-[13px] min-h-11' }"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="foot">
        <UButton
          label="إلغاء"
          color="neutral"
          variant="ghost"
          class="min-h-11"
          @click="open = false"
        />
        <UButton
          label="تسجيل التسليم"
          icon="i-lucide-check"
          color="primary"
          :loading="busy"
          class="min-h-11"
          :ui="{ base: 'rounded-[13px] font-semibold min-h-11' }"
          @click="emit('save', { ...form }, today)"
        />
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: 14px; }
.target { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.foot { display: flex; justify-content: flex-end; gap: 10px; width: 100%; }
@media (max-width: 480px) { .pair { grid-template-columns: 1fr; } }
</style>
