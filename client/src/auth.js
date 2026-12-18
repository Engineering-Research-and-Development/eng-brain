// Login Microsoft Entra ID nel browser (MSAL). La configurazione arriva dal server
// (/api/v1/basic/config), così lo stesso build funziona in ogni ambiente.
// Con AUTH_MODE=none il server non chiede login e qui non succede nulla.

import { InteractionRequiredAuthError, PublicClientApplication } from '@azure/msal-browser';

let msal = null;
let scopes = [];

/** Prepara il login. Restituisce false se il browser sta per essere reindirizzato a Microsoft. */
export async function initAuth() {
  const res = await fetch('/api/v1/basic/config');
  if (!res.ok) throw new Error(`Server non raggiungibile (${res.status})`);
  const cfg = await res.json();
  if (cfg.auth !== 'entra') return true;

  const { clientId, authority } = cfg.entra;
  scopes = cfg.entra.scopes;
  msal = new PublicClientApplication({
    auth: { clientId, authority, redirectUri: window.location.origin },
    // sessionStorage: la sessione non sopravvive alla chiusura della scheda.
    cache: { cacheLocation: 'sessionStorage' },
  });
  await msal.initialize();
  const result = await msal.handleRedirectPromise();
  const account = result?.account || msal.getActiveAccount() || msal.getAllAccounts()[0];
  if (!account) {
    await msal.loginRedirect({ scopes });
    return false;
  }
  msal.setActiveAccount(account);
  return true;
}

/** Access token per l'API (rinnovato in silenzio; se serve, nuovo login). */
export async function getToken() {
  if (!msal) return null;
  const account = msal.getActiveAccount();
  try {
    return (await msal.acquireTokenSilent({ scopes, account })).accessToken;
  } catch (err) {
    if (err instanceof InteractionRequiredAuthError) {
      await msal.acquireTokenRedirect({ scopes, account });
      return new Promise(() => {}); // la pagina sta per essere reindirizzata
    }
    throw err;
  }
}

export const authEnabled = () => Boolean(msal);

export function signOut() {
  msal?.logoutRedirect({ account: msal.getActiveAccount(), postLogoutRedirectUri: window.location.origin });
}
