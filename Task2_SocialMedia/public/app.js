const api = async (url, opts = {}) => {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
};

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Fills the header and returns the logged-in user (or null)
async function loadNav() {
  const nav = document.querySelector('header nav');
  const me = await api('/api/me').catch(() => null);

  nav.innerHTML = me
    ? `<a href="/">Home</a>
       <a href="/profile.html?u=${encodeURIComponent(me.username)}">@${esc(me.username)}</a>
       <a href="#" id="logout">Log out</a>`
    : `<a href="/login.html">Log in</a>`;

  const logout = document.getElementById('logout');
  if (logout) {
    logout.onclick = async e => {
      e.preventDefault();
      await api('/api/logout', { method: 'POST' });
      location.href = '/';
    };
  }
  return me;
}