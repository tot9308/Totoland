-- Añadir columna para controlar notificaciones de pulverización por usuario
alter table public.profiles
add column if not exists misting_notifications boolean not null default true;