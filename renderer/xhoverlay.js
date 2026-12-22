/* The « Bureau » crosshair window: draws the crosshair at one screen pixel per crosshair pixel (box = screen pixels,
 * k = the screen's scale factor, so the CSS size is box / k). Called by src/xhoverlay.js. */
window.lgXh = ({ v, box, k }) => {
  const s = XH.shape('desktop', v); const el = document.getElementById('xh');
  if (!s) { el.innerHTML = ''; return false; }
  el.innerHTML = XH.svg(s, box, 1).replace('<svg', `<svg style="width:${box / k}px;height:${box / k}px"`);
  return true;
};
