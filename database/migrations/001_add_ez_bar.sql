-- EZ bar as its own equipment, so the app can use the right empty weight.
-- Run the two statements one after the other, not in a single transaction.
alter type public.equipment add value if not exists 'Barra angolata' after 'Bilanciere';

update public.exercise set equipment = 'Barra angolata'
where name in ('Curl alla panca Scott', 'French press') and equipment = 'Bilanciere';
