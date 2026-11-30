-- المديرُ الفنيّ يحذف زياراتِ حلقات البنين (طلب المستخدم 2026-11-30): كالمدير الإداري في نطاقه — المقفلةَ وغيرَها —
-- لتنظيف الخطأ. وكان قبلها يحذف زياراتِه هو غيرَ المقفلة وحدها (صاحبُ الزيارة). نطاقُه حلقاتُ البنين (`visible_halaqa_ids`).

-- ١) سياسةُ الحذف
drop policy visits_delete on public.supervision_visits;
create policy visits_delete on public.supervision_visits
  for delete to authenticated
  using (
    supervisor_id = (select auth.uid())
    or public.is_admin_manager()
    or ((select public.current_user_role()) = 'technical_manager'
        and halaqa_id = any ((select public.visible_halaqa_ids())::uuid[]))
  );

-- ٢) حارسُ الإقفال: المقفلةُ يحذفها المديرُ الإداريّ، والفنيُّ في حلقات البنين
create or replace function private.visit_score_and_lock()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_unlock boolean := current_setting('torjoman.visit_unlock', true) is not distinct from coalesce(new.id, old.id)::text;
  v_ack boolean := current_setting('torjoman.visit_ack', true) is not distinct from coalesce(new.id, old.id)::text;
  v_scores smallint[];
begin
  -- الخدمةُ والهجرات تكتب كما تشاء (والحسابُ يجري لها أيضاً)
  if tg_op = 'DELETE' then
    if auth.uid() is not null and old.locked_at is not null and not public.is_admin_manager()
       and not (public.current_user_role() = 'technical_manager' and old.halaqa_id = any (public.visible_halaqa_ids())) then
      raise exception 'الزيارة مقفلة بعد حفظ نتيجتها — لا يحذفها إلا المدير الإداري أو الفنيّ.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and auth.uid() is not null then
    -- عمودا الإقفال والاطّلاع للمُشغِّل والدالّتين وحدها
    if not v_ack then new.teacher_ack_at := old.teacher_ack_at; end if;
    if v_unlock then
      new.locked_at := null;
      new.teacher_ack_at := null;
      return new;
    end if;
    if old.locked_at is not null then
      if (new.executed_at, new.deductions, new.notes, new.flow_rating, new.strengths, new.improvements,
          new.recommendations, new.scheduled_at, new.halaqa_id, new.supervisor_id)
         is distinct from
         (old.executed_at, old.deductions, old.notes, old.flow_rating, old.strengths, old.improvements,
          old.recommendations, old.scheduled_at, old.halaqa_id, old.supervisor_id) then
        raise exception 'الزيارة مقفلة بعد حفظ نتيجتها — يفتحها المدير الإداري أو الفنيّ للتعديل.' using errcode = '42501';
      end if;
      new.locked_at := old.locked_at;
      return new;
    end if;
  end if;

  -- المحصّلات: لكلّ معيارٍ max(0, 7 − Σ عدد المرّات × خصم المرّة)، والمجموعُ من 42
  if new.deductions is null then
    new.criteria_scores := null;
    new.score := null;
  else
    if exists (
      select 1 from jsonb_each(new.deductions) e
       where not exists (select 1 from public.visit_deduction_items i where i.key = e.key)
          or jsonb_typeof(e.value) <> 'number'
          or (e.value)::numeric <> trunc((e.value)::numeric)
          or (e.value)::numeric < 0 or (e.value)::numeric > 99
    ) then
      raise exception 'بنودُ الخصم: مفتاحٌ غير معروف أو عددٌ غير صحيح (0–99).' using errcode = '23514';
    end if;
    select array_agg(greatest(0, 7 - coalesce(d.total, 0))::smallint order by c.criterion)
      into v_scores
      from generate_series(1, 6) as c(criterion)
      left join (
        select i.criterion, sum(i.per_time * (e.value)::numeric)::int as total
          from jsonb_each(new.deductions) e
          join public.visit_deduction_items i on i.key = e.key
         group by i.criterion
      ) d on d.criterion = c.criterion;
    new.criteria_scores := v_scores;
    new.score := (select sum(x) from unnest(v_scores) x);
  end if;

  -- الإقفالُ عند حفظ النتيجة بالنموذج (يومُ التنفيذ + البنود)، ويُعاد الاطّلاعُ كلّما أُعيد الإقفال
  if auth.uid() is not null and new.executed_at is not null and new.deductions is not null then
    new.locked_at := now();
    new.teacher_ack_at := null;
  elsif tg_op = 'INSERT' then
    new.locked_at := null;
    new.teacher_ack_at := null;
  end if;
  return new;
end;
$function$;
