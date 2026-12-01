// Extension version of js/firebase.js: bundled Firebase SDK files instead of the CDN
// (Manifest V3 extensions can't load remote code).
export { initializeApp } from '../vendor/firebase/firebase-app.js';
export {
  getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource,
} from '../vendor/firebase/firebase-ai.js';

// The extension only runs Gemini Nano on the device (InferenceMode.ONLY_ON_DEVICE): it never calls
// the Gemini API in the cloud, so it needs no App Check token. reCAPTCHA can't load in an extension
// page anyway, so App Check is intentionally a no-op here.
export function initializeAppCheck() {}
export class ReCaptchaEnterpriseProvider {}
