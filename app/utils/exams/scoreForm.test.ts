import { describe, expect, it } from 'vitest'
import {
  SCORE_KEYS, canEditExamResult, clampScoreText, emptyScoreForm, roundToStep, scoreFormFrom, scoreFormTotal,
  scoreValues, tajweedInvalid, type ScoreValues
} from './scoreForm'

const row: ScoreValues = {
  q1_memorization: 9.5, q1_understanding: 9, q1_reflection: 9,
  q2_memorization: 9, q2_understanding: 9.5, q2_reflection: 9,
  q3_memorization: 9, q3_understanding: 9.5, q3_reflection: 9.5,
  tajweed_score: 9
}

describe('خاناتُ رصد الاختبار', () => {
  it('النموذجُ الفارغ عشرُ خاناتٍ فارغة، والمعبّأُ نصوصُ النتيجة ومجموعُه مجموعُها', () => {
    const empty = emptyScoreForm()
    expect(Object.keys(empty)).toEqual([...SCORE_KEYS])
    expect(Object.values(empty).every(v => v === '')).toBe(true)
    const form = scoreFormFrom(row)
    expect(form.q1_memorization).toBe('9.5')
    expect(scoreFormTotal(form)).toBe(92)
  })

  it('الحدُّ أثناء الكتابة: ما فوق الحدّ يُقصّ، وما تحت الصفر صفر، والنقطةُ المعلّقة تبقى', () => {
    expect(clampScoreText('q1_memorization', '12')).toBe('10')
    expect(clampScoreText('tajweed_score', '10')).toBe('9')
    expect(clampScoreText('q1_memorization', '-1')).toBe('0')
    expect(clampScoreText('q1_memorization', '9.')).toBe('9.')
    expect(clampScoreText('q1_memorization', '')).toBe('')
  })

  it('التجويدُ من 7 إلى 9 وحده، والفارغُ مرفوض', () => {
    expect(tajweedInvalid('')).toBe(true)
    expect(tajweedInvalid('6.5')).toBe(true)
    expect(tajweedInvalid('7')).toBe(false)
    expect(tajweedInvalid('9')).toBe(false)
  })

  it('درجاتُ الحفظ مقرّبةٌ لأقرب نصفٍ وفي حدودها', () => {
    expect(roundToStep(9.3)).toBe(9.5)
    expect(roundToStep(9.2)).toBe(9)
    const v = scoreValues({ ...emptyScoreForm(), q1_memorization: '9.3', q2_reflection: '11', tajweed_score: '8' })
    expect(v.q1_memorization).toBe(9.5)
    expect(v.q2_reflection).toBe(10)
    expect(v.q3_reflection).toBe(0)
    expect(v.tajweed_score).toBe(8)
  })
})

describe('من يعدّل درجاتِ نتيجةٍ مرصودة', () => {
  const ctx = { myId: 'me', examinerId: 'other', studentGender: 'female' }
  it('المديرُ الإداريّ لكلّ النتائج', () => {
    expect(canEditExamResult('admin_manager', ctx)).toBe(true)
  })
  it('المديرُ الفنيّ لطلاب البنين وحدهم', () => {
    expect(canEditExamResult('technical_manager', ctx)).toBe(false)
    expect(canEditExamResult('technical_manager', { ...ctx, studentGender: 'male' })).toBe(true)
  })
  it('المختبِرُ لما رصده هو وحده', () => {
    expect(canEditExamResult('examiner', ctx)).toBe(false)
    expect(canEditExamResult('examiner', { ...ctx, examinerId: 'me' })).toBe(true)
    expect(canEditExamResult('examiner', { myId: null, examinerId: null, studentGender: 'male' })).toBe(false)
  })
  it('غيرُهم لا يعدّل: المديرةُ الإدارية والمشرفُ والمعلمُ ومشرفُ المشروع', () => {
    for (const r of ['women_admin', 'field_supervisor', 'teacher', 'project_supervisor', 'student', null]) {
      expect(canEditExamResult(r, { ...ctx, examinerId: 'me', studentGender: 'male' })).toBe(false)
    }
  })
})
