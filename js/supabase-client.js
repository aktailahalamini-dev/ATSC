// Konfigurasi Supabase
const SUPABASE_URL = 'https://ifoavcgfymqqsnqlmwbb.supabase.co' ;
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlmb2F2Y2dmeW1xZ3NucWxtd2JiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTE1ODAsImV4cCI6MjEwODc2NzU4MH0.7BnT9B9r7_QMxV7_-QqCcvbKlyiP-GgRfmwAXHd-klg';

// Inisialisasi klien Supabase
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.dbSupabase = supabaseClient;