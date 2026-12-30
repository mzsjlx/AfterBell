// Runs inside the projection window. It only sees the display and its expiry.
const title = document.body.firstElementChild;
const text = document.body.lastElementChild;

// Measure the actual line breaks in this window, including explicit newlines.
// Keep very long questions readable and scrollable at the minimum size.
function fitQuestion() {
  if (!text.hasAttribute('data-quiz')) return;
  const available = innerHeight * .90 - title.getBoundingClientRect().height;
  let low = 18;
  let high = Math.min(114, Math.floor(innerWidth * .08));
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    text.style.fontSize = mid + 'px';
    if (text.getBoundingClientRect().height <= available) low = mid;
    else high = mid - 1;
  }
  text.style.fontSize = low + 'px';
}
new MutationObserver(fitQuestion).observe(text, { childList: true });
window.addEventListener('resize', fitQuestion);

setInterval(() => {
  if (Date.now() > Number(document.body.dataset.until || 0)) {
    title.textContent = '铃后';
    delete text.dataset.quiz;
    text.style.fontSize = '6vw';
    text.textContent = '等待投影';
  }
}, 300);
document.body.dataset.watching = 'true';
