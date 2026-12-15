/**
 * أرشيفُ تسليم الملازم للحلقات — جلبُ التسليمات والحلقات، وتسجيلُ تسليمٍ وحذفُه (المديرُ الإداريّ وحده؛
 * ومشرفُ المشروع يقرأ — RLS هي الحَكَم). التحقّقُ نقيٌّ ومختبَر. والتسليمُ لحلقةٍ أو لشخصٍ خارج الكادر باسمه
 * وسببه (2026-12-15 — قيدُ القاعدة `booklet_deliveries_target_check`).
 */
import type { Database } from '~/types/database.types'
import { BOOKLET_COUNT, EXTERNAL_REASONS, MAX_BOOKLET_COPIES, MAX_BOOKLET_NOTE, MAX_RECIPIENT_NAME, MIN_RECIPIENT_NAME, type ExternalReason } from '~/constants/booklets'
import type { DeliveryRow, HalaqaLite } from '~/utils/booklets'

export type DeliveryTarget = 'halaqa' | 'external'

export interface DeliveryDraft {
  target: DeliveryTarget
  halaqaId: string | undefined
  recipientName: string
  recipientReason: ExternalReason | undefined
  booklet: number | undefined
  copies: string
  deliveredOn: string
  note: string
}

/** خطأُ نموذج التسليم بالعربية، أو null. `today` بصيغة `YYYY-MM-DD`. */
export function deliveryError(d: DeliveryDraft, today: string): string | null {
  if (d.target === 'halaqa' && !d.halaqaId) return 'اختر الحلقة.'
  if (d.target === 'external') {
    const name = d.recipientName.trim()
    if (name.length < MIN_RECIPIENT_NAME) return 'اكتب اسم المستلم.'
    if (name.length > MAX_RECIPIENT_NAME) return `اسم المستلم لا يتجاوز ${MAX_RECIPIENT_NAME} حرفاً.`
    if (!d.recipientReason || !(d.recipientReason in EXTERNAL_REASONS)) return 'اختر سبب التسليم.'
    if (d.recipientReason === 'other' && !d.note.trim()) return 'اكتب تفصيل السبب في الملاحظة.'
  }
  if (!d.booklet || d.booklet < 1 || d.booklet > BOOKLET_COUNT) return 'اختر الملزمة.'
  const copies = Number(d.copies)
  if (!Number.isInteger(copies) || copies < 1) return 'عدد النسخ يجب أن يكون رقماً صحيحاً أكبر من صفر.'
  if (copies > MAX_BOOKLET_COPIES) return `عدد النسخ لا يتجاوز ${MAX_BOOKLET_COPIES}.`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.deliveredOn)) return 'اختر تاريخ التسليم.'
  if (d.deliveredOn > today) return 'تاريخ التسليم لا يكون في المستقبل.'
  if (d.note.trim().length > MAX_BOOKLET_NOTE) return `الملاحظة لا تتجاوز ${MAX_BOOKLET_NOTE} حرف.`
  return null
}

export function useBooklets() {
  const supabase = useSupabaseClient<Database>()
  const { handle } = useErrorHandler()
  const toast = useToast()
  const busy = ref(false)

  const { data: deliveries, pending, refresh } = useLazyAsyncData<DeliveryRow[]>('booklet-deliveries', async () => {
    const { data, error } = await supabase.from('booklet_deliveries')
      .select('id, halaqa_id, recipient_name, recipient_reason, booklet, copies, delivered_on, note')
      .order('delivered_on', { ascending: false }).order('created_at', { ascending: false })
    if (error) handle(error)
    return data ?? []
  }, { server: false, default: () => [] })

  const { data: halaqat } = useLazyAsyncData<HalaqaLite[]>('booklet-halaqat', async () => {
    const { data, error } = await supabase.from('halaqat').select('id, name, status, gender, teacher:teacher_id(full_name)').order('name')
      .returns<HalaqaLite[]>()
    if (error) handle(error)
    return data ?? []
  }, { server: false, default: () => [] })

  /** يسجّل تسليماً بعد التحقّق؛ يُرجع true عند النجاح. */
  async function addDelivery(d: DeliveryDraft, today: string): Promise<boolean> {
    const problem = deliveryError(d, today)
    if (problem) {
      toast.add({ title: problem, color: 'warning', icon: 'i-lucide-circle-alert' })
      return false
    }
    busy.value = true
    try {
      const external = d.target === 'external'
      const { error } = await supabase.from('booklet_deliveries').insert({
        halaqa_id: external ? null : d.halaqaId!,
        recipient_name: external ? d.recipientName.trim() : null,
        recipient_reason: external ? d.recipientReason! : null,
        booklet: d.booklet!, copies: Number(d.copies), delivered_on: d.deliveredOn, note: d.note.trim() || null
      })
      if (error) throw error
      toast.add({ title: 'سُجّل التسليم.', color: 'success', icon: 'i-lucide-circle-check' })
      await refresh()
      return true
    } catch (err) {
      handle(err)
      return false
    } finally {
      busy.value = false
    }
  }

  /** يحذف تسليماً مسجَّلاً خطأً؛ يُرجع true عند النجاح. */
  async function removeDelivery(id: string): Promise<boolean> {
    busy.value = true
    try {
      const { error } = await supabase.from('booklet_deliveries').delete().eq('id', id)
      if (error) throw error
      toast.add({ title: 'حُذف التسليم.', color: 'success', icon: 'i-lucide-trash-2' })
      await refresh()
      return true
    } catch (err) {
      handle(err)
      return false
    } finally {
      busy.value = false
    }
  }

  return { deliveries, halaqat, pending, busy, addDelivery, removeDelivery, refresh }
}
