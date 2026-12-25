/** Interface preferences. Kept in a cookie so the server renders the right layout first time. */
export const sidebarCookie = 'zs_sidebar';

export function rememberSidebar(collapsed: boolean) {
  document.cookie = `${sidebarCookie}=${collapsed ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
}
