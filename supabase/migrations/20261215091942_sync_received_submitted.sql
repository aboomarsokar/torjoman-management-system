-- «المستلم» في كشف الحوافز يتبع التخصيص حتى الاطّلاع، لا حتى الإرسال (طلب المستخدم 2026-12-15).
-- كانت `sync_statement_received` (20261024191310) تحدّث المسوّدةَ وحدها؛ فمعلّمٌ أرسل كشفه قبل أن يُحفظ تخصيصُ الشهر
-- بقي كشفُه «المستلم 0» والمتبقّي سالباً عند المراجِع (ديسمبر: ثلاثُ حلقات أُرسلت 3/12 والتخصيصُ حُفظ 15/12).
-- الأرقامُ التي روجعت فعلاً هي المُطّلَعُ عليها (`reviewed`) — فهي وحدها تثبت؛ والمُرسَلُ ما زال بانتظار المراجعة.

create or replace function private.sync_statement_received()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := coalesce(new, old);
begin
  perform private.assert_session_writable();
  update public.incentive_statements s
     set received_amount = case when tg_op = 'DELETE' then 0 else new.allocated_amount end
   where s.halaqa_id = r.halaqa_id
     and s.statement_month = r.incentive_month
     and s.statement_year = r.incentive_year
     and s.status in ('draft', 'submitted')
     and s.received_amount is distinct from (case when tg_op = 'DELETE' then 0 else new.allocated_amount end);
  return null;
end;
$$;
revoke all on function private.sync_statement_received() from public, anon, authenticated;

-- مواءمةُ القائم: مُرسَلاتٌ مستلمُها يخالف التخصيص
update public.incentive_statements s
   set received_amount = a.allocated_amount
  from public.halaqa_incentives a
 where a.halaqa_id = s.halaqa_id and a.incentive_month = s.statement_month and a.incentive_year = s.statement_year
   and s.status = 'submitted' and s.received_amount is distinct from a.allocated_amount;
