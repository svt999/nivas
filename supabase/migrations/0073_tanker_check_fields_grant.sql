-- Authenticated tanker RPCs run as invokers and call this shared field validator.
grant execute on function public.tanker_check_fields(date, date, integer, numeric, numeric, text, text)
  to authenticated;
