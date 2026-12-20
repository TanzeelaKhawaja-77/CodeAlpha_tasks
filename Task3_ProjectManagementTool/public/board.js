const token = localStorage.getItem('token');
if (!token) window.location.href = 'index.html';

const headers = {
  'Content-Type': 'application/json',
  Authorization: 'Bearer ' + token
};

const projectId = new URLSearchParams(window.location.search).get('id');
if (!projectId) window.location.href = 'projects.html';

document.getElementById('userName').textContent = localStorage.getItem('name') || '';
document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.clear();
  window.location.href = 'index.html';
});

const errorBox = document.getElementById('error');
const panel = document.getElementById('commentPanel');
let currentTaskId = null;

// Escape text so user input cannot inject HTML
function esc(text) {
  const div = document.createElement('div');
  div.textContent = text || '';
  return div.innerHTML;
}

function checkAuth(res) {
  if (res.status === 401) {
    localStorage.clear();
    window.location.href = 'index.html';
    return false;
  }
  return true;
}

// Load project info and fill the assignee dropdown with members
async function loadProject() {
  const res = await fetch('/api/projects', { headers });
  if (!checkAuth(res)) return;

  const projects = await res.json();
  const project = projects.find(p => p._id === projectId);
  if (!project) {
    window.location.href = 'projects.html';
    return;
  }

  document.getElementById('projectTitle').textContent = project.title;

  const select = document.getElementById('assignee');
  project.members.forEach(m => {
    const option = document.createElement('option');
    option.value = m._id;
    option.textContent = m.name;
    select.appendChild(option);
  });
}

// Load tasks and draw them in the 3 columns
async function loadTasks() {
  const res = await fetch('/api/tasks/project/' + projectId, { headers });
  if (!checkAuth(res)) return;

  const tasks = await res.json();
  ['todo', 'doing', 'done'].forEach(s => (document.getElementById(s).innerHTML = ''));

  tasks.forEach(task => {
    const card = document.createElement('div');
    card.className = 'task-card';
    card.innerHTML = `
      <h4>${esc(task.title)}</h4>
      <p>${esc(task.description)}</p>
      <div class="assignee">Assigned to: ${task.assignedTo ? esc(task.assignedTo.name) : 'Nobody'}</div>
      <select>
        <option value="todo">To Do</option>
        <option value="doing">Doing</option>
        <option value="done">Done</option>
      </select>
      <button class="comment-btn">Comments</button>
    `;

    const statusSelect = card.querySelector('select');
    statusSelect.value = task.status;
    statusSelect.addEventListener('change', async () => {
      await fetch('/api/tasks/' + task._id, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status: statusSelect.value })
      });
      loadTasks();
    });

    card.querySelector('.comment-btn').addEventListener('click', () => openComments(task));

    document.getElementById(task.status).appendChild(card);
  });
}

// Create a new task
document.getElementById('addTaskBtn').addEventListener('click', async () => {
  errorBox.textContent = '';

  const body = {
    title: document.getElementById('taskTitle').value,
    description: document.getElementById('taskDescription').value,
    projectId
  };
  const assignee = document.getElementById('assignee').value;
  if (assignee) body.assignedTo = assignee;

  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  const data = await res.json();

  if (!res.ok) {
    errorBox.textContent = data.message;
    return;
  }

  document.getElementById('taskTitle').value = '';
  document.getElementById('taskDescription').value = '';
  loadTasks();
});

// Comments panel
async function loadComments() {
  const res = await fetch('/api/tasks/' + currentTaskId + '/comments', { headers });
  const comments = await res.json();
  const box = document.getElementById('commentList');

  box.innerHTML = comments.length
    ? comments.map(c => `<div class="comment"><strong>${esc(c.author && c.author.name)}</strong>${esc(c.text)}</div>`).join('')
    : '<p class="empty">No comments yet.</p>';
}

function openComments(task) {
  currentTaskId = task._id;
  document.getElementById('panelTitle').textContent = task.title;
  panel.classList.add('open');
  loadComments();
}

document.getElementById('closePanel').addEventListener('click', () => {
  panel.classList.remove('open');
});

document.getElementById('sendComment').addEventListener('click', async () => {
  const input = document.getElementById('commentText');
  if (!input.value.trim()) return;

  await fetch('/api/tasks/' + currentTaskId + '/comments', {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: input.value })
  });
  input.value = '';
  loadComments();
});

loadProject();
loadTasks();
// ---------- Real-time updates ----------
const socket = io({ auth: { token } });

// Join the project room (also runs again after a reconnect)
socket.on('connect', () => socket.emit('join-project', projectId));

// Someone changed a task: reload the board
socket.on('tasks-changed', loadTasks);

// Someone commented: reload comments if that task's panel is open
socket.on('comments-changed', data => {
  if (panel.classList.contains('open') && data.taskId === currentTaskId) loadComments();
});

// Personal notification popup
socket.on('notification', data => showToast(data.message));

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}