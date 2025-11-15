export default class RegisterPage {
  async render() {
    return `
      <section class="container view" id="register-view">
        <h1>Register</h1>
        <form id="register-form">
          <div class="form-group">
            <label for="name">Name</label>
            <input id="name" name="name" type="text" required />
          </div>
          <div class="form-group">
            <label for="email">Email</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div class="form-group">
            <label for="password">Password</label>
            <input id="password" name="password" type="password" required minlength="6" />
          </div>
          <button type="submit">Register</button>
        </form>
        <div id="result" aria-live="polite"></div>
      </section>
    `;
  }

  async afterRender() {
    const form = document.getElementById('register-form');
    const result = document.getElementById('result');
    const API = window.APP_API_BASE;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      result.textContent = 'Mendaftarkan...';
      try {
        const body = {
          name: form.name.value.trim(),
          email: form.email.value.trim(),
          password: form.password.value
        };
        const res = await fetch(API + '/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(res.status + ' ' + txt);
        }
        result.textContent = 'Registrasi sukses. Silakan login.';
        form.reset();
        // redirect to login
        location.hash = '#/login';
      } catch (err) {
        console.error(err);
        result.textContent = 'Gagal registrasi: ' + err.message;
      }
    });
  }
}
