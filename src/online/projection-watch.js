// Runs in the public window, independently of the app and its network requests.
(() => {
  const { body, fonts } = document;
  const title = body.querySelector('[data-projection-title]');
  const text = body.querySelector('[data-projection-value]');
  const caption = body.querySelector('footer');
  function clearSlide() {
    body.dataset.mode = 'idle';
    body.dataset.until = '0';
    delete body.dataset.plain;
    delete text.dataset.quiz;
    text.style.removeProperty('font-size');
    title.textContent = '铃后';
    text.textContent = '等待投影';
    caption.textContent = '';
  }
  function guard() {
    if (body.dataset.mode !== 'idle' && !(Number(body.dataset.until) > Date.now())) clearSlide();
  }
  function fit() {
    guard();
    delete body.dataset.plain;
    text.style.removeProperty('font-size');
    body.toggleAttribute('data-dense',text.hasAttribute('data-quiz') && text.textContent.length>100);
    if (!text.hasAttribute('data-quiz')) return;
    let low = 18;
    let high = Math.max(low, Math.round(innerWidth * .0592));
    const fits = size => {
      text.style.fontSize = size + 'px';
      return text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1;
    };
    // Very narrow windows and deliberate line breaks can require scrolling.
    // In that case keep the entire text selectable and the lower corner clear.
    if (!fits(low)) body.dataset.plain = '';
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(mid)) low = mid;
      else high = mid - 1;
    }
    text.style.fontSize = low + 'px';
  }
  new MutationObserver(() => { text.scrollTop = 0; fit(); }).observe(text,{childList:true});
  window.addEventListener('resize',fit);
  fonts.addEventListener('loadingdone',fit);
  window.addEventListener('offline',clearSlide);
  window.addEventListener('pagehide',clearSlide);
  window.addEventListener('pageshow',guard);
  window.addEventListener('keydown',event => { if (event.key === 'Escape') clearSlide(); });
  document.addEventListener('visibilitychange',guard);
  setInterval(guard,200);
  body.dataset.watching = 'true';
})();
