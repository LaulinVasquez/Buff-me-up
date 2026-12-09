-- Keep saved presets and allow validated six-digit custom colors.
alter table public.gym_profiles
  drop constraint gym_profiles_accent_theme_check,
  add constraint gym_profiles_accent_theme_check
    check (accent_theme in ('lime', 'ocean', 'purple', 'orange', 'rose')
      or accent_theme ~ '^#[0-9a-fA-F]{6}$');
