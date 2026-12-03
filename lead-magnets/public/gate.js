// Shared signup gate. Every magnet surface carries one of these.
// Originally the pre-launch gate (owner directive 2026-11-19); reworded to
// the live signup CTA on 2026-12-03 when the set went live — bookkeeping is
// open now. No prices and no launch dates on any magnet, ever.
// Posts to the house capture store.
export function mountGate(el, { magnet, heading, blurb }) {
  el.classList.add('gate');
  el.innerHTML = `
    <h3>${heading}</h3>
    <p>${blurb}</p>
    <form novalidate>
      <div>
        <label>Your name
          <input type="text" name="name" autocomplete="name" required placeholder="Jane Alvarez">
        </label>
      </div>
      <div>
        <label>Email
          <input type="email" name="email" autocomplete="email" required placeholder="jane@yourbusiness.com">
        </label>
      </div>
      <input class="hp" type="text" name="company_website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="cta" type="submit">Sign up</button>
    </form>
    <p class="status" role="status"></p>
    <p class="fineprint">Bookkeeping is open now. No card, nothing to buy today to join this list.
    We will email you your full report and the new free tools as they are ready. Your email stays with Mind At Ease Solutions and is never sold.</p>`;
  const form = el.querySelector('form');
  const status = el.querySelector('.status');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    status.className = 'status';
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      status.textContent = 'Please add your name and a valid email so we can reach you.';
      status.classList.add('err');
      return;
    }
    const btn = form.querySelector('.cta');
    btn.disabled = true;
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name, email, magnet,
          company_website: data.get('company_website') ?? '',
          source: location.pathname,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error ?? 'failed');
      status.textContent = out.duplicate
        ? 'You are already on the list for this one — we have you.'
        : 'You are on the list. Watch your inbox for your report and the free tools.';
      status.classList.add('ok');
      form.reset();
    } catch {
      status.textContent = 'Something went wrong saving that. Please try again in a moment.';
      status.classList.add('err');
    } finally {
      btn.disabled = false;
    }
  });
}
