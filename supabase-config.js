/* ==========================================================================
   SUPABASE-CONFIG.JS - CONNEXION AU PROJET DR-PRESSION (CLÉ PUBLIQUE UNIQUEMENT)
   ========================================================================== */

window.DR_SUPABASE_URL = 'https://izqcrzmxyejxovckybcj.supabase.co';
window.DR_SUPABASE_KEY = 'sb_publishable_9XVQOEoTfjVWs2Z0JAsdhA_7la0BUSp';
window.DR_STORAGE_BUCKET = 'gallery-media';

if (window.supabase && typeof window.supabase.createClient === 'function') {
    window.drSupabase = window.supabase.createClient(
        window.DR_SUPABASE_URL,
        window.DR_SUPABASE_KEY
    );
}