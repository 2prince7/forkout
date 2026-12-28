-- Technique notes belong to the exercise, so every program shares them.
-- Two exercises were done in two different ways: the second way becomes its own exercise.
begin;

insert into public.exercise (user_id, name, muscle_group, equipment, notes)
select user_id, 'Leg press orizzontale', muscle_group, equipment, 'Pressa piana, piedi larghi' from public.exercise where name = 'Leg press'
union all
select user_id, 'Croci ai cavi su panca', muscle_group, equipment, 'Seduto, panca a 90°' from public.exercise where name = 'Croci ai cavi';

update public.program_exercise pe set exercise_id = n.id
from public.exercise o, public.exercise n
where pe.exercise_id = o.id and n.user_id = o.user_id
  and ((o.name = 'Leg press' and pe.notes = 'Pressa orizzontale piana, piedi larghi' and n.name = 'Leg press orizzontale')
    or (o.name = 'Croci ai cavi' and pe.notes = 'Seduto su panca a 90°' and n.name = 'Croci ai cavi su panca'));

update public.exercise e set notes = pe.notes
from public.program_exercise pe
where pe.exercise_id = e.id and pe.notes is not null and e.notes is null;

commit;
