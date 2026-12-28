-- Cardio as its own group, with its own equipment and icon.
-- Run the statements one after the other, not in a single transaction.
alter type public.muscle_group add value if not exists 'Cardio';
alter type public.equipment add value if not exists 'Macchina cardio';

update public.exercise set muscle_group = 'Cardio', equipment = 'Macchina cardio'
where name = 'Cardio MISS su bike o stairmaster' and muscle_group is null and equipment is null;
