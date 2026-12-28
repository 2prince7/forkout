-- Link to a video that shows how the exercise is done.
alter table public.exercise add column if not exists video_url text check (video_url ~ '^https://');
