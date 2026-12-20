// ===== Profile page =====
const profileName = new URLSearchParams(window.location.search).get('u');

let meUser = null;      // the logged-in user (or null)
let openList = null;    // 'followers', 'following' or null

function followText(following) {
  return following ? 'Following' : 'Follow';
}

async function loadProfile() {
  const card = document.getElementById('profile-card');

  if (!profileName) {
    card.innerHTML = '<p class="muted">No user selected.</p>';
    return;
  }

  let p;
  try {
    p = await api('/api/users/' + encodeURIComponent(profileName));
  } catch (err) {
    card.innerHTML = '<p class="error">' + esc(err.message) + '</p>';
    return;
  }

  const bioPart = p.is_me
    ? `
      <textarea id="bio-input" maxlength="160" placeholder="Write something about yourself...">${esc(p.bio)}</textarea>
      <button id="bio-save">Save bio</button>
      <p class="error" id="bio-error"></p>
    `
    : `
      <p class="muted">${esc(p.bio || 'No bio yet.')}</p>
      <button id="follow-btn" class="${p.is_following ? 'following' : ''}">${followText(p.is_following)}</button>
      <p class="error" id="follow-error"></p>
    `;

  card.innerHTML = `
    <h2>@${esc(p.username)}</h2>
    <p class="profile-stats">
      <span><strong>${p.post_count}</strong> posts</span>
      <button class="stat" data-list="followers"><strong id="follower-count">${p.follower_count}</strong> followers</button>
      <button class="stat" data-list="following"><strong id="following-count">${p.following_count}</strong> following</button>
    </p>
    ${bioPart}
  `;

  document.querySelectorAll('[data-list]').forEach(btn => {
    btn.addEventListener('click', () => toggleList(btn.dataset.list));
  });

  if (p.is_me) {
    document.getElementById('bio-save').addEventListener('click', saveBio);
  } else {
    document.getElementById('follow-btn').addEventListener('click', toggleFollow);
  }
}

// ----- Followers and following lists -----

async function toggleList(kind) {
  const box = document.getElementById('people');

  // Clicking the same list again closes it
  if (openList === kind) {
    openList = null;
    box.hidden = true;
    return;
  }

  openList = kind;
  await showList();
}

async function showList() {
  const box = document.getElementById('people');
  box.hidden = false;
  box.innerHTML = '<p class="muted">Loading...</p>';

  let people;
  try {
    people = await api('/api/users/' + encodeURIComponent(profileName) + '/' + openList);
  } catch (err) {
    box.innerHTML = '<p class="error">' + esc(err.message) + '</p>';
    return;
  }

  const title = openList === 'followers' ? 'Followers' : 'Following';

  box.innerHTML = `
    <div class="people-head">
      <h3>${title} (${people.length})</h3>
      <button class="link-btn" id="close-list">Close</button>
    </div>
    ${people.length
      ? people.map(u => `
          <div class="person-row">
            <div>
              <a class="user-link" href="/profile.html?u=${encodeURIComponent(u.username)}">@${esc(u.username)}</a>
              <div class="muted">${esc(u.bio || '')}</div>
            </div>
            ${meUser && meUser.id !== u.id
              ? `<button class="ghost" data-follow="${u.id}" data-on="${u.i_follow}">${u.i_follow ? 'Following' : 'Follow'}</button>`
              : ''}
          </div>`).join('')
      : `<p class="muted">${openList === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</p>`}
  `;

  document.getElementById('close-list').onclick = () => {
    openList = null;
    box.hidden = true;
  };

  box.querySelectorAll('[data-follow]').forEach(btn => {
    btn.onclick = async () => {
      const following = btn.dataset.on === '1';
      await api('/api/follow/' + btn.dataset.follow, { method: following ? 'DELETE' : 'POST' });
      await showList();
      refreshCounts();
    };
  });
}

// Update the numbers at the top without redrawing the whole card
async function refreshCounts() {
  try {
    const p = await api('/api/users/' + encodeURIComponent(profileName));
    document.getElementById('follower-count').textContent = p.follower_count;
    document.getElementById('following-count').textContent = p.following_count;
  } catch (err) {}
}

// ----- Follow button and bio -----

async function toggleFollow() {
  const btn = document.getElementById('follow-btn');
  const errorBox = document.getElementById('follow-error');
  errorBox.textContent = '';

  try {
    const data = await api('/api/users/' + encodeURIComponent(profileName) + '/follow', {
      method: 'POST',
    });
    btn.textContent = followText(data.following);
    btn.classList.toggle('following', data.following);
    document.getElementById('follower-count').textContent = data.follower_count;

    // Keep an open list in sync
    if (openList) showList();
  } catch (err) {
    // Visitors must log in first
    if (err.message === 'Please log in first') {
      window.location.href = '/login.html';
      return;
    }
    errorBox.textContent = err.message;
  }
}

async function saveBio() {
  const errorBox = document.getElementById('bio-error');
  errorBox.textContent = '';

  try {
    await api('/api/me/bio', {
      method: 'PUT',
      body: { bio: document.getElementById('bio-input').value },
    });
    errorBox.textContent = 'Saved!';
  } catch (err) {
    errorBox.textContent = err.message;
  }
}

async function startProfile() {
  meUser = await api('/api/me').catch(() => null);
  loadProfile();
}

startProfile();