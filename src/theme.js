// 'system' follows the device; 'light' and 'dark' are fixed choices saved in this browser.
const key = 'plutus/theme'
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

export function savedTheme() {
  const theme = localStorage.getItem(key)
  return theme === 'light' || theme === 'dark' ? theme : 'system'
}

function paintBrowserChrome() {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : darkQuery.matches
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1a16' : '#f6f7f4')
}

export function applyTheme(theme = savedTheme()) {
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  paintBrowserChrome()
}

export function saveTheme(theme) {
  if (theme === 'system') localStorage.removeItem(key)
  else localStorage.setItem(key, theme)
  applyTheme(theme)
}

darkQuery.addEventListener('change', paintBrowserChrome)
