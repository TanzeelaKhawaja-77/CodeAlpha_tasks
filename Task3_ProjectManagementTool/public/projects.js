const token = localStorage.getItem('token');
if (!token) window.location.href = 'index.html';

const headers = {
  'Content-Type': 'application/json',
  Authorization: 'Bearer ' + token
};

document.getElementById('userName').textContent = localStorage.getItem('name') || '';

document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.clear();
  window.location.href = 'index.html';
});

const list = document.getElementById('projectList');
const errorBox = document.getElementById('error');

// Escape text so user input cannot inject HTML
function esc(text) {
  const div = document.createElement('div');
  div.textContent = text || '';
  return div.innerHTML;
}

async function loadProjects() {
  const res = await fetch('/api/projects', { headers });

  if (res.status === 401) {
    localStorage.clear();
    window.location.href = 'index.html';
    return;
  }

  const projects = await res.json();
  list.innerHTML = '';

  if (projects.length === 0) {
    list.innerHTML = '<p class="empty">No projects yet. Create your first one above.</p>';
    return;
  }

  projects.forEach(p => {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.innerHTML = `
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.description) || 'No description'}</p>
      <div class="members">Members: ${p.members.map(m => esc(m.name)).join(', ')}</div>
      <div class="actions">
        <input type="email" placeholder="Add member by email">
        <button class="add-btn">Add</button>
      </div>
      <div class="error"></div>
      <button class="open-btn">Open Board</button>
    `;

    card.querySelector('.open-btn').addEventListener('click', () => {
      window.location.href = 'board.html?id=' + p._id;
    });

    card.querySelector('.add-btn').addEventListener('click', async () => {
      const email = card.querySelector('.actions input').value;
      const err = card.querySelector('.error');
      err.textContent = '';

      const r = await fetch('/api/projects/' + p._id + '/members', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email })
      });
      const data = await r.json();

      if (!r.ok) {
        err.textContent = data.message;
        return;
      }
      loadProjects();
    });

    list.appendChild(card);
  });
}

document.getElementById('createBtn').addEventListener('click', async () => {
  errorBox.textContent = '';
  const title = document.getElementById('title').value;
  const description = document.getElementById('description').value;

  const res = await fetch('/api/projects', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, description })
  });
  const data = await res.json();

  if (!res.ok) {
    errorBox.textContent = data.message;
    return;
  }

  document.getElementById('title').value = '';
  document.getElementById('description').value = '';
  loadProjects();
});

loadProjects();