import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
    'https://mmakfckeshghxwmkgeid.supabase.co',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1tYWtmY2tlc2hnaHh3bWtnZWlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDU0MDA2MjUsImV4cCI6MjA2MDk3NjYyNX0.PiVLJu6MOEiHW3paA9KkvwiXdy3MMUvtI2TzL73QEPw'
  );