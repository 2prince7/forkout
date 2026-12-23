import { $, esc } from '../ui.js';
import { auth } from '../db.js';

export const loginScreen = () => `
  <div class="login">
    <div class="hero"><h1>Forkout</h1></div>
    <form class="pad" data-form="login">
      <label class="field">Email<input id="email" type="email" autocomplete="username" required></label>
      <label class="field">Password<input id="password" type="password" autocomplete="current-password" required></label>
      <p class="error" id="login-error" role="alert"></p>
      <button class="main">Accedi</button>
    </form>
  </div>`;

export async function login(form) {
  const button = form.querySelector('button');
  button.disabled = true;
  $('#login-error').textContent = '';
  const { error } = await auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value });
  if (!error) return; // app.js notices the login and loads the data
  button.disabled = false;
  $('#login-error').innerHTML = esc(
    error.code === 'invalid_credentials' || error.status === 400 ? 'Email o password non corretti.'
    : error.status === 429 ? 'Troppi tentativi. Riprova tra qualche minuto.'
    : 'Accesso non riuscito. Controlla la connessione e riprova.');
}
