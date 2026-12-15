-- تسليمُ ملازم لشخصٍ خارج الكادر (طلب المستخدم 2026-12-15): التسليمُ إمّا لحلقة (كما كان) وإمّا لمستلمٍ خارجيّ
-- باسمه وسببه، في الجدول نفسه — فيخصم المخزونُ ويُرجَع بالمشغّل القائم دون تغيير، ويبقى السجلُّ واحداً.
-- الأسباب: gift إهداء · mosque مسجدٌ أو مركز تحفيظ · sponsor جهةٌ داعمة أو زائر · parent وليُّ أمر ·
-- replacement تعويضُ نسخةٍ تالفة أو مفقودة · other أخرى (والملاحظةُ إلزاميةٌ معها).

alter table public.booklet_deliveries
  alter column halaqa_id drop not null,
  add column recipient_name text,
  add column recipient_reason text;

alter table public.booklet_deliveries
  add constraint booklet_deliveries_recipient_reason_check
    check (recipient_reason in ('gift', 'mosque', 'sponsor', 'parent', 'replacement', 'other')),
  add constraint booklet_deliveries_recipient_name_check
    check (recipient_name = btrim(recipient_name) and char_length(recipient_name) between 2 and 120),
  add constraint booklet_deliveries_target_check
    check (
      (halaqa_id is not null and recipient_name is null and recipient_reason is null)
      or (halaqa_id is null and recipient_name is not null and recipient_reason is not null
          and (recipient_reason <> 'other' or nullif(btrim(note), '') is not null))
    );

comment on column public.booklet_deliveries.halaqa_id is 'الحلقةُ المستلِمة — أو null لتسليمٍ خارج الكادر (recipient_name)';
comment on column public.booklet_deliveries.recipient_name is 'اسمُ المستلم خارج الكادر (حين لا حلقة)';
comment on column public.booklet_deliveries.recipient_reason is 'سببُ التسليم الخارجيّ: gift · mosque · sponsor · parent · replacement · other';

-- إشعارُ «استلمت حلقتُك ملازم» لتسليم الحلقة وحده
create or replace function private.notify_booklet_delivered()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  h record;
begin
  if new.halaqa_id is null then return null; end if;
  select name, teacher_id, gender into h from public.halaqat where id = new.halaqa_id;
  perform private.notify(
    h.teacher_id, 'booklet_delivered',
    case when h.gender = 'female' then 'استلمت حلقتُكِ ملازم' else 'استلمت حلقتُك ملازم' end,
    'الجزء ' || (31 - 2 * new.booklet) || ' + ' || (32 - 2 * new.booklet) || ' × ' || new.copies
      || ' نسخة · ' || to_char(new.delivered_on, 'DD-MM-YYYY'),
    '/dashboard', 'booklet_deliveries', new.id);
  return null;
end;
$function$;
revoke all on function private.notify_booklet_delivered() from public, anon, authenticated;
