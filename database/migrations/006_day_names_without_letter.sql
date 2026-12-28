-- The letter of a day (A, B, C...) now comes from its position: take it out of the saved names.
update public.program_day set name = regexp_replace(name, '^[A-Z] – ', '') where name ~ '^[A-Z] – .*\S';
