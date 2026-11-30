// Firebase project settings for ScreenGuard.
//
// A Firebase web config is not a secret: it identifies the project, and access is
// protected by App Check. Fill these in from
// Firebase console → Project settings → Your apps → Web app → SDK setup and configuration.
export const firebaseConfig = {
  apiKey: 'AIzaSyAoNojY6PlXMml5MXZtqgWAlvFSii2rqjI',
  authDomain: 'hybridlens-426f5.firebaseapp.com',
  projectId: 'hybridlens-426f5',
  storageBucket: 'hybridlens-426f5.firebasestorage.app',
  messagingSenderId: '1008101886902',
  appId: '1:1008101886902:web:e58ca757fc0c26232a4f17',
};

// Firebase AI Logic requires App Check.
// - recaptchaSiteKey: a reCAPTCHA Enterprise (Google Cloud Fraud Defense) site key, registered in
//   Firebase console → App Check with the reCAPTCHA Enterprise provider
//   (add your GitHub Pages domain and localhost to the key's allowed domains).
// - debugToken: optional. A debug token created in Firebase console → App Check → Manage debug
//   tokens. Use it for local development; anyone who has it can pass App Check, so prefer
//   reCAPTCHA for the public site.
export const appCheckConfig = {
  recaptchaSiteKey: '6Lc75DkuAAAAAFeUkj-vatUrpoyrZdLmhhq2JFaQ',
  debugToken: '',
};

// Cloud model used when the request goes to the cloud. This is the Firebase AI Logic
// SDK's default hybrid cloud model; any Gemini model that accepts image input works.
export const cloudModel = 'gemini-3.5-flash-lite';
