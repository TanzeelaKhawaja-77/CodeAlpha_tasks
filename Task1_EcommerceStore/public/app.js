const Cart = {
  get() {
    try { return JSON.parse(localStorage.getItem('cart')) || []; }
    catch { return []; }
  },
  save(items) {
    localStorage.setItem('cart', JSON.stringify(items));
  },
  add(id, qty = 1) {
    const items = this.get();
    const line = items.find(i => i.id === id);
    if (line) line.qty += qty;
    else items.push({ id, qty });
    this.save(items);
  },
  setQty(id, qty) {
    const items = this.get()
      .map(i => i.id === id ? { ...i, qty } : i)
      .filter(i => i.qty > 0);
    this.save(items);
  }
};

// Header: Wishlist and Admin links, the user's name and a Logout link
(async () => {
  const nav = document.querySelector('header nav');
  if (!nav) return;

  try {
    const me = await (await fetch('/api/me')).json();
    if (!me) return;

    const link = (href, text) => {
      const a = document.createElement('a');
      a.href = href;
      a.className = 'home';
      a.textContent = text;
      return a;
    };

    const loginLink = nav.querySelector('a[href="/login.html"]');
    if (loginLink) loginLink.remove();

    if (!nav.querySelector('a[href="/wishlist.html"]')) {
      nav.appendChild(link('/wishlist.html', 'Wishlist'));
    }

    if (me.isAdmin && !nav.querySelector('a[href="/admin.html"]')) {
      nav.appendChild(link('/admin.html', 'Admin'));
    }

    const hello = document.createElement('span');
    hello.textContent = 'Hi, ' + me.name;
    nav.appendChild(hello);

    const logout = link('#', 'Log out');
    logout.onclick = async e => {
      e.preventDefault();
      await fetch('/api/logout', { method: 'POST' });
      location.href = '/';
    };
    nav.appendChild(logout);
  } catch (err) {}
})();