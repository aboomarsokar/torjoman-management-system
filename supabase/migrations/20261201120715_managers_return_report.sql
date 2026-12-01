-- إعادةُ التقرير الشهريّ المُرسَل أو المعتمَد إلى المعلّم (طلب المستخدم 2026-12-01): كانت للمشرف الميدانيّ وحده، وصارت
-- أيضاً للمدير الإداريّ (كلّ الحلقات) والمديرة الإدارية (حلقات البنات) والمدير الفنيّ (حلقات البنين) — إعادةً بملاحظةٍ إلزامية
-- لا اعتماداً (الاعتمادُ للمشرف وحده كما كان). المسارُ دالّةٌ واحدة `return_monthly_report` يمرّ بها الجميع، والمشغّلان
-- (`guard_report_status` و`monthly_reports_flow`) يقبلان الإعادةَ حين تأتي منها (علمٌ محلّيٌّ بمعرّف التقرير).

-- ١) من يعيد في هذه الحلقة
create or replace function private.can_return_report_in_halaqa(hid uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select public.can_approve_report_in_halaqa(hid)
      or public.is_admin_manager()
      or exists (
        select 1 from public.halaqat h
         where h.id = hid
           and ((public.current_user_role() = 'women_admin' and h.gender = 'female')
             or (public.current_user_role() = 'technical_manager' and h.gender = 'male')));
$function$;
revoke all on function private.can_return_report_in_halaqa(uuid) from public, anon, authenticated;

-- ٢) دالّةُ الإعادة
create or replace function public.return_monthly_report(p_report uuid, p_note text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  r public.monthly_reports%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  perform private.assert_session_writable();
  select * into r from public.monthly_reports where id = p_report for update;
  if not found then
    raise exception 'التقرير غير موجود' using errcode = '22023';
  end if;
  if not private.can_return_report_in_halaqa(r.halaqa_id) then
    raise exception 'لا تملك إعادةَ تقرير هذه الحلقة' using errcode = '42501';
  end if;
  if r.status not in ('submitted', 'approved') then
    raise exception 'لا يُعاد إلا تقريرٌ مُرسَلٌ أو معتمَد' using errcode = '22023';
  end if;
  if v_note = '' then
    raise exception 'اكتب ملاحظةً توضّح سببَ الإعادة' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'الملاحظة لا تتجاوز 500 حرف' using errcode = '22023';
  end if;

  perform set_config('torjoman.report_return', p_report::text, true);
  update public.monthly_reports
     set status = 'draft', return_note = v_note, approval_note = null
   where id = p_report;
  perform set_config('torjoman.report_return', '', true);
end;
$function$;
revoke all on function public.return_monthly_report(uuid, text) from public, anon;
grant execute on function public.return_monthly_report(uuid, text) to authenticated;

-- ٣) الحارس: يقبل الإعادةَ القادمة من الدالّة
create or replace function public.guard_report_status()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and public.current_user_role() is distinct from 'admin_manager' then
      raise exception 'لا يُحذف التقرير بعد إرساله إلا بيد المدير الإداري' using errcode = '42501';
    end if;
    return old;
  end if;
  -- الإعادةُ إلى المسوّدة عبر `return_monthly_report` (وقد فحصت الصلاحيةَ والحالةَ والملاحظة)
  if tg_op = 'UPDATE' and current_setting('torjoman.report_return', true) = new.id::text
     and new.status = 'draft' and old.status in ('submitted', 'approved') then
    return new;
  end if;
  if public.can_approve_report_in_halaqa(new.halaqa_id)
     and (tg_op = 'INSERT' or public.can_approve_report_in_halaqa(old.halaqa_id)) then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'لا يُعدَّل التقرير بعد إرساله إلا بيد الإدارة' using errcode = '42501';
  end if;
  if new.status not in ('draft', 'submitted') then
    raise exception 'لا تملك اعتماد التقرير' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' and (new.approved_by is not null or new.approved_at is not null or new.approval_note is not null))
     or (tg_op = 'UPDATE' and (new.approved_by, new.approved_at, new.approval_note)
                              is distinct from (old.approved_by, old.approved_at, old.approval_note)) then
    raise exception 'لا تملك اعتماد التقرير' using errcode = '42501';
  end if;
  return new;
end
$function$;

-- ٤) المسار: ملاحظةُ الإعادة للمعتمِد أو للإعادة القادمة من الدالّة
create or replace function private.monthly_reports_flow()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_open date;
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'يُنشأ الرصدُ مسوّدةً ثم يُرسَل';
    end if;
    new.submitted_at := null;
    new.approved_by := null;
    new.approved_at := null;
    new.return_note := null;
    -- اللقطة تُملأ من الإعدادات وحدها: يصفّرها هذا المُشغّل ثم يملؤها monthly_reports_target_snapshot (يليه أبجدياً).
    new.target_pages_snapshot := null;
    return new;
  end if;

  -- التحديثُ التتابعيّ (مثل on delete set null لـapproved_by عند حذف حساب) لا يمسّه المسار.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if (new.halaqa_id, new.report_month, new.report_year)
     is distinct from (old.halaqa_id, old.report_month, old.report_year) then
    raise exception 'لا يُنقل الرصدُ إلى حلقةٍ أو شهرٍ آخر';
  end if;

  -- حقولُ الإرسال والاعتماد واللقطة يضبطها المسارُ وحده؛ أيُّ قيمةٍ قادمةٍ من العميل تُهمَل.
  new.submitted_at := old.submitted_at;
  new.approved_by := old.approved_by;
  new.approved_at := old.approved_at;
  new.target_pages_snapshot := old.target_pages_snapshot;
  if not public.can_approve_report_in_halaqa(new.halaqa_id)
     and current_setting('torjoman.report_return', true) is distinct from new.id::text then
    new.return_note := old.return_note;   -- ملاحظةُ الإعادة للمعتمِد ولدالّة الإعادة وحدهما
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if (old.status::text, new.status::text) not in
     (('draft', 'submitted'), ('submitted', 'approved'), ('submitted', 'draft'), ('approved', 'draft')) then
    raise exception 'انتقالٌ غيرُ مسموح';
  end if;

  if new.status = 'submitted' then
    -- المشرفُ وحده يعتمد (قرار 2026-10-21): حلقةٌ بلا مشرف لا يُرسَل رصدُها إلى أحد
    if (select h.supervisor_id from public.halaqat h where h.id = new.halaqa_id) is null then
      raise exception 'لا مشرفَ لهذه الحلقة يعتمد رصدَها — تواصل مع الإدارة لإسناد مشرف';
    end if;
    v_open := private.report_opening_day(new.report_year, new.report_month);
    if private.attendance_today() < v_open then
      raise exception 'يُرصَد الشهر ابتداءً من %', to_char(v_open, 'DD-MM-YYYY');
    end if;
    new.submitted_at := private.attendance_today();
    new.return_note := null;
  elsif new.status = 'approved' then
    new.approved_by := auth.uid();
    new.approved_at := now();
  else  -- إعادةٌ إلى المسوّدة
    if btrim(coalesce(new.return_note, '')) = '' then
      raise exception 'الإعادةُ تحتاج ملاحظة';
    end if;
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end;
$function$;
