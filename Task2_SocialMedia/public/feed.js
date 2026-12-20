// ===== Feed, posts, comments and likes =====
// Used on profile pages.
// A profile page sets window.FEED_URL before this file loads.
let feedUser = null;

function timeText(dateString) {
  // SQLite stores time in UTC, so we add 'Z'
  const d = new Date(dateString.replace(' ', 'T') + 'Z');
  return d.toLocaleString();
}

function userLink(username) {
  return `<a class="user-link" href="/profile.html?u=${encodeURIComponent(username)}">@${esc(username)}</a>`;
}

// ----- Posts -----

function likeText(liked, count) {
  return (liked ? '♥ ' : '♡ ') + count;
}

async function loadFeed() {
  const feed = document.getElementById('feed');
  const res = await fetch(window.FEED_URL || '/api/posts');

  if (!res.ok) {
    feed.innerHTML = '<p class="muted">Could not load posts.</p>';
    return;
  }

  const posts = await res.json();

  if (posts.length === 0) {
    feed.innerHTML = '<p class="muted">No posts yet.</p>';
    return;
  }

  feed.innerHTML = posts
    .map((p) => {
      const mine = feedUser && feedUser.id === p.user_id;
      return `
        <div class="card post">
          <div class="post-head">
            ${userLink(p.username)}
            <span class="muted">${esc(timeText(p.created_at))}</span>
          </div>
          <div id="pbody-${p.id}"><p class="post-text">${esc(p.content)}</p></div>
          <div class="post-actions">
            <button class="like-btn ${p.liked_by_me ? 'liked' : ''}" id="like-btn-${p.id}" onclick="toggleLike(${p.id})">
              ${likeText(p.liked_by_me, p.like_count)}
            </button>
            <button class="comment-toggle" id="comment-btn-${p.id}" onclick="toggleComments(${p.id})">
              Comments (${p.comment_count})
            </button>
            ${mine ? `<button class="link-btn" onclick="startEditPost(${p.id})">Edit</button>` : ''}
            ${mine ? `<button class="link-btn" onclick="deletePost(${p.id})">Delete</button>` : ''}
          </div>
          <div class="comments" id="comments-${p.id}" style="display:none;"></div>
        </div>
      `;
    })
    .join('');
}

async function createPost() {
  const textarea = document.getElementById('post-content');
  const errorBox = document.getElementById('post-error');
  errorBox.textContent = '';

  const res = await fetch('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: textarea.value }),
  });
  const data = await res.json();

  if (!res.ok) {
    errorBox.textContent = data.error || 'Something went wrong';
    return;
  }

  textarea.value = '';
  document.getElementById('char-count').textContent = '0 / 280';
  loadFeed();
}

async function deletePost(id) {
  if (!confirm('Delete this post?')) return;
  await fetch('/api/posts/' + id, { method: 'DELETE' });
  loadFeed();
}

// ----- Edit my own post -----

function startEditPost(postId) {
  const body = document.getElementById('pbody-' + postId);
  const oldText = body.textContent.trim();

  body.innerHTML = `
    <textarea id="edit-${postId}" rows="3" maxlength="280"></textarea>
    <div class="edit-actions">
      <button id="edit-save-${postId}">Save</button>
      <button class="link-btn" id="edit-cancel-${postId}">Cancel</button>
    </div>
    <p class="error" id="edit-error-${postId}"></p>
  `;

  const box = document.getElementById('edit-' + postId);
  box.value = oldText;
  box.focus();

  document.getElementById('edit-cancel-' + postId).onclick = () => {
    body.innerHTML = '<p class="post-text">' + esc(oldText) + '</p>';
  };

  document.getElementById('edit-save-' + postId).onclick = async () => {
    try {
      await api('/api/posts/' + postId, { method: 'PUT', body: { content: box.value } });
      loadFeed();
    } catch (err) {
      document.getElementById('edit-error-' + postId).textContent = err.message;
    }
  };
}

// ----- Likes -----

async function toggleLike(postId) {
  // Visitors must log in first
  if (!feedUser) {
    window.location.href = '/login.html';
    return;
  }

  const res = await fetch('/api/posts/' + postId + '/like', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) return;

  const btn = document.getElementById('like-btn-' + postId);
  btn.textContent = likeText(data.liked, data.like_count);
  btn.classList.toggle('liked', data.liked);
}

// ----- Comments -----

function commentHtml(c) {
  const mine = feedUser && feedUser.id === c.user_id;
  return `
    <div class="comment">
      <div class="post-head">
        ${userLink(c.username)}
        <span class="muted">${esc(timeText(c.created_at))}</span>
      </div>
      <p class="post-text">${esc(c.content)}</p>
      ${mine ? `<button class="link-btn" onclick="deleteComment(${c.id}, ${c.post_id})">Delete</button>` : ''}
    </div>
  `;
}

async function loadComments(postId) {
  const box = document.getElementById('comments-' + postId);

  try {
    const res = await fetch('/api/posts/' + postId + '/comments');
    if (!res.ok) throw new Error('Server error ' + res.status);
    const comments = await res.json();

    const list = comments.length
      ? comments.map(commentHtml).join('')
      : '<p class="muted">No comments yet.</p>';

    const form = feedUser
      ? `
        <div class="comment-form">
          <input type="text" id="comment-input-${postId}" maxlength="200" placeholder="Write a comment...">
          <button onclick="addComment(${postId})">Send</button>
        </div>
        <p class="error" id="comment-error-${postId}"></p>
      `
      : '<p class="muted">Log in to write a comment.</p>';

    box.innerHTML = list + form;

    // Keep the button text in sync with the real count
    document.getElementById('comment-btn-' + postId).textContent =
      'Comments (' + comments.length + ')';
  } catch (err) {
    box.innerHTML = '<p class="error">Could not load comments: ' + esc(err.message) + '</p>';
  }
}

async function toggleComments(postId) {
  const box = document.getElementById('comments-' + postId);

  if (box.style.display === 'block') {
    box.style.display = 'none';
    return;
  }

  box.style.display = 'block';
  box.innerHTML = '<p class="muted">Loading...</p>';
  await loadComments(postId);
}

async function addComment(postId) {
  const input = document.getElementById('comment-input-' + postId);
  const errorBox = document.getElementById('comment-error-' + postId);
  errorBox.textContent = '';

  const res = await fetch('/api/posts/' + postId + '/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: input.value }),
  });
  const data = await res.json();

  if (!res.ok) {
    errorBox.textContent = data.error || 'Something went wrong';
    return;
  }

  loadComments(postId);
}

async function deleteComment(commentId, postId) {
  if (!confirm('Delete this comment?')) return;
  await fetch('/api/comments/' + commentId, { method: 'DELETE' });
  loadComments(postId);
}

// ----- Start -----

async function startFeed() {
  // loadNav (from app.js) fills the navigation bar and returns the logged-in user
  feedUser = await loadNav();

  // These elements exist only on the home page
  const postBox = document.getElementById('post-box');
  const welcome = document.getElementById('welcome');

  if (feedUser) {
    if (postBox) postBox.style.display = 'block';
    if (welcome) welcome.style.display = 'none';
  }

  if (postBox) {
    document.getElementById('post-btn').addEventListener('click', createPost);
    document.getElementById('post-content').addEventListener('input', (e) => {
      document.getElementById('char-count').textContent = e.target.value.length + ' / 280';
    });
  }

  loadFeed();
}

startFeed();