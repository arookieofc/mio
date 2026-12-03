export const HIDE_BROWSER_GRAB_OVERLAY_SCRIPT = `(function(){
  var g = window.__mioGrab;
  if (g && g.host) g.host.style.display = 'none';
  document.querySelectorAll('[data-mio-browser-annotation-overlay]').forEach(function(el) {
    el.setAttribute('data-mio-previous-display', el.style.display || '');
    el.style.display = 'none';
  });
})()`

export const RESTORE_BROWSER_GRAB_OVERLAY_SCRIPT = `(function(){
  var g = window.__mioGrab;
  if (g && g.host) g.host.style.display = '';
  document.querySelectorAll('[data-mio-browser-annotation-overlay]').forEach(function(el) {
    el.style.display = el.getAttribute('data-mio-previous-display') || '';
    el.removeAttribute('data-mio-previous-display');
  });
})()`
