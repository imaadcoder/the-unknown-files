(function () {
  'use strict';
  const config = window.UNKNOWN_FILES_SUPABASE_CONFIG || {};
  const projectUrl = typeof config.projectUrl === 'string' ? config.projectUrl.trim() : '';
  const publishableKey = typeof config.publishableKey === 'string' ? config.publishableKey.trim() : '';
  let sdkPromise;
  let privateClientPromise;
  let publicClientPromise;

  function isSafePublicKey(key) {
    if (key.startsWith('sb_publishable_')) return true;
    if (key.startsWith('sb_secret_')) return false;
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    try {
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = payload + '='.repeat((4 - payload.length % 4) % 4);
      return JSON.parse(atob(padded)).role === 'anon';
    } catch (error) {
      return false;
    }
  }
  function isConfigured() {
    try {
      const url = new URL(projectUrl);
      return (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) &&
        isSafePublicKey(publishableKey);
    } catch (error) {
      return false;
    }
  }
  function loadSdk() {
    if (!sdkPromise) {
      sdkPromise = import('https://esm.sh/@supabase/supabase-js@2').catch((error) => {
        sdkPromise = undefined;
        throw error;
      });
    }
    return sdkPromise;
  }
  async function getClient() {
    if (!isConfigured()) throw new Error('Supabase is missing a safe public URL or publishable key.');
    if (!privateClientPromise) {
      privateClientPromise = loadSdk().then(({ createClient }) => createClient(projectUrl, publishableKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
          storageKey: 'unknown-files-auth-token'
        }
      })).catch((error) => {
        privateClientPromise = undefined;
        throw error;
      });
    }
    return privateClientPromise;
  }
  async function getPublicClient() {
    if (!isConfigured()) throw new Error('Supabase is missing a safe public URL or publishable key.');
    if (!publicClientPromise) {
      publicClientPromise = loadSdk().then(({ createClient }) => createClient(projectUrl, publishableKey, {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
          storageKey: 'unknown-files-public-client'
        }
      })).catch((error) => {
        publicClientPromise = undefined;
        throw error;
      });
    }
    return publicClientPromise;
  }
  window.unknownFilesSupabase = { getClient, getPublicClient, isConfigured };
})();
