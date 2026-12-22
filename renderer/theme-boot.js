// Applies the last used theme before first paint (avoids a flash of the wrong theme).
try {
  const t = localStorage.getItem('nexus-theme');
  if (t && t !== 'classic') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('nexus-navpos') === 'bottom') document.documentElement.dataset.navpos = 'bottom'; // menu at the bottom
} catch { /* storage unavailable */ }
