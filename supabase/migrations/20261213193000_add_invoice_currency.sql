alter table public.invoices
  add column if not exists currency text default 'EUR';

update public.invoices
set currency = 'EUR'
where currency is null;

alter table public.invoices
  alter column currency set default 'EUR',
  alter column currency set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.invoices'::regclass
      and conname = 'invoices_currency_check'
  ) then
    alter table public.invoices
      add constraint invoices_currency_check
      check (currency in ('EUR', 'ALL', 'USD'));
  end if;
end
$$;
