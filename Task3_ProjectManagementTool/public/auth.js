let isLogin = true;

const title = document.getElementById('title');
const nameInput = document.getElementById('name');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const errorBox = document.getElementById('error');
const submitBtn = document.getElementById('submitBtn');
const toggleText = document.getElementById('toggleText');
const toggleLink = document.getElementById('toggleLink');

// If already logged in, go straight to projects
if (localStorage.getItem('token')) {
  window.location.href = 'projects.html';
}

toggleLink.addEventListener('click', () => {
  isLogin = !isLogin;
  title.textContent = isLogin ? 'Login' : 'Register';
  submitBtn.textContent = isLogin ? 'Login' : 'Register';
  nameInput.style.display = isLogin ? 'none' : 'block';
  toggleText.textContent = isLogin ? 'No account?' : 'Already have an account?';
  toggleLink.textContent = isLogin ? 'Register' : 'Login';
  errorBox.textContent = '';
});

submitBtn.addEventListener('click', async () => {
  errorBox.textContent = '';

  const body = { email: emailInput.value, password: passwordInput.value };
  if (!isLogin) body.name = nameInput.value;

  try {
    const res = await fetch('/api/auth/' + (isLogin ? 'login' : 'register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.message;
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('name', data.name);
    window.location.href = 'projects.html';
  } catch (err) {
    errorBox.textContent = 'Could not reach the server';
  }
})