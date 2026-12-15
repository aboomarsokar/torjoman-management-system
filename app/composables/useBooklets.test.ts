import { describe, expect, it } from 'vitest'
import { deliveryError, type DeliveryDraft } from './useBooklets'

const ok: DeliveryDraft = { target: 'halaqa', halaqaId: 'h1', recipientName: '', recipientReason: undefined, booklet: 1, copies: '12', deliveredOn: '2026-10-21', note: '' }
const ext: DeliveryDraft = { ...ok, target: 'external', halaqaId: undefined, recipientName: 'أحمد سالم', recipientReason: 'gift' }
const today = '2026-10-21'

describe('التحقّق من تسليم الملازم', () => {
  it('السليم', () => {
    expect(deliveryError(ok, today)).toBeNull()
  })

  it('الحلقةُ والملزمة', () => {
    expect(deliveryError({ ...ok, halaqaId: undefined }, today)).toBe('اختر الحلقة.')
    expect(deliveryError({ ...ok, booklet: undefined }, today)).toBe('اختر الملزمة.')
    expect(deliveryError({ ...ok, booklet: 16 }, today)).toBe('اختر الملزمة.')
  })

  it('عددُ النسخ', () => {
    expect(deliveryError({ ...ok, copies: '0' }, today)).toMatch('أكبر من صفر')
    expect(deliveryError({ ...ok, copies: '2.5' }, today)).toMatch('أكبر من صفر')
    expect(deliveryError({ ...ok, copies: '' }, today)).toMatch('أكبر من صفر')
    expect(deliveryError({ ...ok, copies: '1001' }, today)).toBe('عدد النسخ لا يتجاوز 1000.')
  })

  it('التاريخُ والملاحظة', () => {
    expect(deliveryError({ ...ok, deliveredOn: '' }, today)).toBe('اختر تاريخ التسليم.')
    expect(deliveryError({ ...ok, deliveredOn: '2026-10-22' }, today)).toBe('تاريخ التسليم لا يكون في المستقبل.')
    expect(deliveryError({ ...ok, note: 'x'.repeat(301) }, today)).toMatch('300')
  })

  it('التسليمُ خارج الكادر: الاسمُ والسبب، والملاحظةُ مع «أخرى»', () => {
    expect(deliveryError(ext, today)).toBeNull()
    expect(deliveryError({ ...ext, recipientName: ' ' }, today)).toBe('اكتب اسم المستلم.')
    expect(deliveryError({ ...ext, recipientName: 'x'.repeat(121) }, today)).toMatch('120')
    expect(deliveryError({ ...ext, recipientReason: undefined }, today)).toBe('اختر سبب التسليم.')
    expect(deliveryError({ ...ext, recipientReason: 'other' }, today)).toBe('اكتب تفصيل السبب في الملاحظة.')
    expect(deliveryError({ ...ext, recipientReason: 'other', note: 'لجنة المسابقة' }, today)).toBeNull()
  })
})
