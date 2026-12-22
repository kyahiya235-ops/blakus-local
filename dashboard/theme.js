// Runs first, so the page never flashes in the wrong colours.
const saved = localStorage.getItem('theme');
document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
