drop policy if exists "usuario elimina su reporte reciente" on public.reports;
drop policy if exists "usuario elimina su reporte" on public.reports;
create policy "usuario elimina su reporte" on public.reports for delete
  using (user_id = auth.uid());

create or replace function public.decrement_reports_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set reports_count = greatest(0, reports_count - 1)
  where id = old.user_id;
  return old;
end;
$$;

drop trigger if exists reports_decrement_count on public.reports;
create trigger reports_decrement_count
  after delete on public.reports
  for each row execute function public.decrement_reports_count();

update public.reports
set is_hidden = true,
    hidden_by = user_id
where id = '227bf1c5-f564-4540-984f-3ac70275b6ed'
  and user_id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6'
  and station_id = 'cbdde4d3-bd00-4291-a953-1f4f8624473a'
  and congestion_level = 'red'
  and people_count = 200
  and wait_minutes = '15-30'
  and is_hidden = false;
