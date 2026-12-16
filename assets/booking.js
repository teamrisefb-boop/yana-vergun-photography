import { BOOKING_ENDPOINT, TURNSTILE_SITE_KEY } from './booking-config.js';
let validationModule;
const loadValidation = () => validationModule ||= import('./booking-validation.js?v=groups-1');
let turnstileModule;
function loadTurnstile() {
  if (typeof globalThis.turnstile?.render === 'function') return Promise.resolve(globalThis.turnstile);
  if (!TURNSTILE_SITE_KEY) return Promise.reject(new Error('Turnstile is not configured'));
  if (turnstileModule) return turnstileModule;
  turnstileModule = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', () => typeof globalThis.turnstile?.render === 'function' ? resolve(globalThis.turnstile) : reject(new Error('Turnstile did not load')), { once: true });
    script.addEventListener('error', () => reject(new Error('Turnstile did not load')), { once: true });
    document.head.append(script);
  }).catch(error => { turnstileModule = undefined; throw error; });
  return turnstileModule;
}

const copy = {
  uk: {
    idle: 'Надіслати заявку', busy: 'Надсилаємо…',
    success: 'Дякую! Заявку надіслано. Я зв’яжуся з тобою.',
    error: 'Не вдалося надіслати заявку. Спробуйте ще раз або напишіть у Telegram.',
    timeout: 'Не отримано підтвердження надсилання. Перевірте в Telegram або спробуйте ще раз.',
    rate: 'Забагато спроб. Зачекайте хвилину та повторіть або напишіть у Telegram.',
    unavailable: 'Онлайн-заявки тимчасово недоступні. Напишіть у Telegram.',
    turnstile: 'Не вдалося підтвердити безпечне надсилання. Спробуйте ще раз або напишіть у Telegram.',
    invalid: 'Перевірте заповнення полів.', telegram: 'Написати в Telegram',
    name: 'Вкажіть ім’я (до 80 символів).', phone: 'Вкажіть коректний український номер або міжнародний номер з кодом країни (+…).',
    instagram: 'Вкажіть @username або посилання https://instagram.com/username.',
    comment: 'Побажання мають містити не більше 1500 символів.',
  },
  en: {
    idle: 'Send request', busy: 'Sending…',
    success: 'Thank you! Your request was sent. I will get in touch with you.',
    error: 'Could not send your request. Please try again or message me on Telegram.',
    timeout: 'Delivery could not be confirmed. Please check on Telegram or try again.',
    rate: 'Too many attempts. Please wait a minute and try again, or message me on Telegram.',
    unavailable: 'Online requests are temporarily unavailable. Please message me on Telegram.',
    turnstile: 'Could not verify a secure submission. Please try again or message me on Telegram.',
    invalid: 'Please check the form fields.', telegram: 'Message on Telegram',
    name: 'Enter your name (up to 80 characters).', phone: 'Enter a valid Ukrainian phone number or an international number with country code (+…).',
    instagram: 'Enter @username or a https://instagram.com/username link.',
    comment: 'Please keep your wishes under 1500 characters.',
  },
};

const form = document.getElementById('form');
if (form) {
  const button = document.getElementById('submitBtn');
  const label = document.getElementById('submitLabel');
  const arrow = button.querySelector('.arr');
  const status = document.getElementById('formStatus');
  const fallback = document.getElementById('formTelegram');
  const turnstileSlot = document.getElementById('turnstile');
  const fields = ['name', 'phone', 'instagram', 'comment', 'website'];
  let busy = false;
  let state = '';
  let errors = {};
  let widgetId;
  let turnstileTimer;
  let resolveTurnstile;
  let rejectTurnstile;
  form.noValidate = true;
  form.addEventListener('focusin', () => { loadValidation().catch(() => { validationModule = undefined; }); }, { once: true });
  const language = () => document.documentElement.lang === 'en' ? 'en' : 'uk';
  function render() {
    const text = copy[language()];
    label.textContent = text[busy ? 'busy' : 'idle'];
    arrow.hidden = busy;
    button.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
    status.textContent = state ? text[state] : '';
    status.dataset.state = state === 'success' ? 'success' : 'error';
    fallback.hidden = !state || state === 'success' || state === 'invalid';
    fallback.textContent = text.telegram;
    for (const name of fields) {
      const field = form.elements.namedItem(name);
      field.setCustomValidity(errors[name] ? (text[name] || text.invalid) : '');
      field.setAttribute('aria-invalid', errors[name] ? 'true' : 'false');
      field.readOnly = busy;
    }
  }
  function endpoint() {
    if (!BOOKING_ENDPOINT) return null;
    try {
      const url = new URL(BOOKING_ENDPOINT);
      if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/booking' || url.search || url.hash) return null;
      return url.href;
    } catch { return null; }
  }
  function finishTurnstile(error, token) {
    clearTimeout(turnstileTimer);
    const resolve = resolveTurnstile;
    const reject = rejectTurnstile;
    resolveTurnstile = undefined;
    rejectTurnstile = undefined;
    if (error) reject?.(error);
    else resolve?.(token);
  }
  async function getTurnstileToken() {
    const api = await loadTurnstile();
    return new Promise((resolve, reject) => {
      resolveTurnstile = resolve;
      rejectTurnstile = reject;
      turnstileTimer = setTimeout(() => finishTurnstile(new Error('Turnstile timed out')), 60000);
      if (widgetId === undefined) {
        widgetId = api.render(turnstileSlot, {
          sitekey: TURNSTILE_SITE_KEY, action: 'booking', execution: 'execute', appearance: 'interaction-only',
          callback: token => finishTurnstile(null, token),
          'error-callback': () => finishTurnstile(new Error('Turnstile failed')),
          'expired-callback': () => finishTurnstile(new Error('Turnstile expired')),
          'timeout-callback': () => finishTurnstile(new Error('Turnstile timed out')),
        });
      } else api.reset(widgetId);
      api.execute(widgetId);
    });
  }
  function resetTurnstile() {
    clearTimeout(turnstileTimer);
    resolveTurnstile = undefined;
    rejectTurnstile = undefined;
    if (widgetId !== undefined && typeof globalThis.turnstile?.reset === 'function') globalThis.turnstile.reset(widgetId);
  }
  form.addEventListener('input', event => {
    delete errors[event.target.name];
    if (!busy) state = '';
    render();
  });
  document.addEventListener('site:languagechange', render);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    state = '';
    render();
    const payload = Object.fromEntries(new FormData(form));
    let validation;
    try {
      const { validateBooking } = await loadValidation();
      validation = validateBooking(payload);
    } catch {
      validationModule = undefined;
      busy = false;
      state = 'unavailable';
      render();
      return;
    }
    errors = validation.errors;
    if (!validation.valid) {
      busy = false;
      state = 'invalid';
      render();
      form.reportValidity();
      return;
    }
    const url = endpoint();
    if (!url) { busy = false; state = 'unavailable'; render(); return; }
    let turnstileToken;
    try {
      turnstileToken = await getTurnstileToken();
    } catch {
      resetTurnstile();
      busy = false;
      state = 'turnstile';
      render();
      return;
    }
    busy = true;
    state = '';
    render();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, {
        method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...validation.data, turnstileToken }), signal: controller.signal,
      });
      const result = await response.json();
      if (response.ok && result?.ok === true) {
        form.reset();
        errors = {};
        state = 'success';
      } else {
        if (response.status === 400 && result?.code === 'invalid' && result.fields && typeof result.fields === 'object') {
          errors = Object.fromEntries(fields.filter(name => Object.hasOwn(result.fields, name)).map(name => [name, name]));
          state = 'invalid';
        } else {
          state = response.status === 429 ? 'rate'
            : result?.code === 'timeout' ? 'timeout'
            : result?.code === 'turnstile' ? 'turnstile'
            : result?.code === 'unavailable' ? 'unavailable' : 'error';
        }
      }
    } catch {
      state = controller.signal.aborted ? 'timeout' : 'error';
    } finally {
      clearTimeout(timer);
      resetTurnstile();
      busy = false;
      render();
      if (state === 'invalid') form.reportValidity();
    }
  });
  render();
}
