import { setToken } from '../../utils/auth';

export default class LoginPage {
  async render() {
    return `
      <section class="container view" id="login-view">
        <h1>Login</h1>
        <form id="login-form">
          <div class="form-group">
            <label for="email">Email</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div class="form-group">
            <label for="password">Password</label>
            <input id="password" name="password" type="password" required />
          </div>
          <button type="submit">Login</button>
        </form>
        <div id="result" aria-live="polite"></div>
      </section>
    `;
  }

  async afterRender() {
    const form = document.getElementById('login-form');
    const result = document.getElementById('result');
    const API = window.APP_API_BASE;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      result.textContent = 'Mengautentikasi...';
      try {
        const body = {
          email: form.email.value.trim(),
          password: form.password.value
        };
        const res = await fetch(API + '/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(res.status + ' ' + txt);
        }
        const data = await res.json();
        // API returns token in data.loginResult?.token
        const token = data.loginResult?.token || data.token || null;
        if (!token) throw new Error('Token tidak ditemukan pada respons login.');
        setToken(token);
        result.textContent = 'Login sukses.';
        // go home
        location.hash = '#/';
      } catch (err) {
        console.error(err);
        result.textContent = 'Gagal login: ' + err.message;
      }
    });
  }
}
