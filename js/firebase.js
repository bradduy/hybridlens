// Firebase JS SDK entry points used by ai.js.
// The web app loads them from Google's CDN. The Chrome extension ships its own version of this
// file (extension/lib/firebase.js) that loads bundled copies, because extensions can't run remote code.
export { initializeApp } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
export { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app-check.js';
export {
  getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource,
} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-ai.js';
