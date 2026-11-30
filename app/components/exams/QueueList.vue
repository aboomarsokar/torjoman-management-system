<script setup lang="ts">
/**
 * طابورُ الرصد قائمةً واحدة (طلب المستخدم 2026-11-30 — «ما بدي تفرزلي كل اختبارات معلم على حدة»، وكان مجمّعاً
 * بالحلقة في `ExamsQueueGroup`): الأطولُ انتظاراً أولاً، ولكلّ طالبٍ تحت اسمه حلقتُه ومعلّمُه ودورتُه وحدودُها،
 * ثم انتظارُه وزرُّ الرصد (وسحبُ الترشيح للمديرَين). الانتظارُ هادئٌ حتى أسبوع، ثم برتقاليّ، ثم أحمر (`waitTone`).
 */
import { waitLabel, waitTone, type QueueItem } from '~/utils/exams/queueGroups'

interface Props {
  items: QueueItem[]
  /** سحبُ الترشيح المعلّق — للمديرَين. */
  canWithdraw: boolean
  online: boolean
}
const props = defineProps<Props>()
defineEmits<{ grade: [QueueItem], withdraw: [QueueItem] }>()

/** الأطولُ انتظاراً أولاً، ومن لا يُعرف انتظارُه آخراً، ثم بالاسم. */
const sorted = computed(() => [...props.items].sort((a, b) =>
  (b.waitDays ?? -1) - (a.waitDays ?? -1) || a.name.localeCompare(b.name, 'ar')))
const teacherLabel = (it: QueueItem) => (it.gender === 'female' ? 'المعلّمة' : 'المعلّم')
</script>

<template>
  <ol class="ql">
    <li
      v-for="(it, i) in sorted"
      :key="it.id"
      class="ql-row"
    >
      <span class="ql-seq">{{ i + 1 }}</span>
      <span class="ql-who">
        <b>{{ it.name }}</b>
        <small class="ql-meta">
          <span>{{ it.halaqa }}</span>
          <span>{{ teacherLabel(it) }}: {{ it.teacher }}</span>
        </small>
        <small class="ql-cycle">{{ it.title }}<template v-if="it.span"> — {{ it.span }}</template></small>
      </span>
      <span
        v-if="it.waitDays !== null"
        class="ql-wait"
        :class="`w-${waitTone(it.waitDays)}`"
      ><i aria-hidden="true" />{{ waitLabel(it.waitDays) }}</span>
      <span class="ql-acts">
        <UButton
          label="رصد النتيجة"
          color="primary"
          variant="soft"
          icon="i-lucide-clipboard-pen"
          class="ql-btn ql-grade"
          :ui="{ base: 'rounded-[10px]' }"
          @click="$emit('grade', it)"
        />
        <UButton
          v-if="canWithdraw"
          color="neutral"
          variant="ghost"
          icon="i-lucide-undo-2"
          class="ql-btn ql-btn-icon"
          :aria-label="`سحب ترشيح ${it.name}`"
          :disabled="!online"
          :title="online ? 'سحب الترشيح' : 'يحتاج اتصالاً'"
          :ui="{ base: 'rounded-[10px] justify-center' }"
          @click="$emit('withdraw', it)"
        />
      </span>
    </li>
  </ol>
</template>

<style scoped>
.ql { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-card); overflow: hidden; }
.ql-row { display: flex; align-items: center; gap: 12px; padding: 10px 18px; min-height: 64px; transition: background-color .15s ease-out; }
.ql-row + .ql-row { border-top: 1px solid var(--line); }
.ql-row:hover { background: var(--surface-2); }
.ql-row:hover .ql-grade, .ql-grade:focus-visible { background: var(--primary); color: var(--surface); }
.ql-seq { flex: none; width: 28px; text-align: center; font-size: 13px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.ql-who { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ql-who b { font-size: 15px; font-weight: 600; color: var(--ink); }
.ql-meta { display: flex; flex-wrap: wrap; gap: 0 14px; font-size: 13px; color: var(--ink-2); }
.ql-cycle { font-size: 12.5px; color: var(--blue-ink); }
.ql-wait { flex: none; display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--ink-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ql-wait i { width: 7px; height: 7px; border-radius: 50%; background: var(--line-2); }
.ql-wait.w-warn i { background: var(--chip-warn-ink); }
.ql-wait.w-late i { background: var(--err); }
.ql-acts { flex: none; display: flex; gap: 8px; }
.ql-btn { min-height: 40px; transition: background-color .15s ease-out, color .15s ease-out; }
.ql-btn-icon { min-width: 40px; color: var(--ink-3); }

@media (prefers-reduced-motion: reduce) {
  .ql-row, .ql-btn { transition: none; }
}
@media (max-width: 600px) {
  /* سطران: الاسمُ وبياناته وانتظارُه وزرُّ السحب في طرفه، ثم زرُّ الرصد بعرض السطر */
  .ql-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; grid-template-areas: "seq who wd" "seq wait wd" ". grade grade"; column-gap: 10px; row-gap: 2px; padding: 12px 14px; }
  .ql-seq { grid-area: seq; align-self: start; padding-top: 2px; }
  .ql-who { grid-area: who; }
  .ql-wait { grid-area: wait; }
  .ql-acts { display: contents; }
  .ql-grade { grid-area: grade; margin-top: 8px; }
  .ql-btn-icon { grid-area: wd; align-self: center; }
  .ql-btn { min-height: 44px; }
  .ql-btn-icon { min-width: 44px; }
}
</style>
