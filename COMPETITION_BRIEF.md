# #BuildHybridAI 2026 — Competition Brief

Source: official Devpost page — https://firebasehybridaihackathon.devpost.com/
(Organizer: Google × Firebase. This brief summarizes the official requirements for our build.)

- **Deadline:** Monday Nov 30, 2026, 17:00 ET = **Tuesday Dec 1, 2026, 05:00 ICT (Vietnam)**.
- **Prize pool:** $30,000 cash.
  - Grand Prize: $10,000 (1 winner) + interview + featured blog post
  - 1st Runner Up: $7,000 + interview + featured blog post
  - 2nd Runner Up: $4,000
  - Best iOS App: $3,000 · Best Android App: $3,000 · **Best Web/Chrome App: $3,000**
- **Scale at registration time:** ~6,430 participants.

---

## 1. Aims of the competition

On-device models are fast, private and free to run, but they aren't available on every
device. The competition challenges builders to create apps that use **both** on-device and
cloud AI through one SDK:

- Use the **Firebase AI Logic Hybrid Inference SDK** so the app runs prompts **on-device**
  when a local model is available and **falls back to the cloud** when it isn't.
- Show why hybrid matters: privacy, speed, offline capability and zero marginal cost from
  the on-device path; capability and reach from the cloud path.
- Multi-platform apps (one hybrid SDK across Web, Android, iOS) get **strong consideration
  for the Grand Prize**, because that is where a single hybrid SDK shines most. An
  outstanding single-platform app can still win.

## 2. Input expectations — what to build

**Core requirement (hard):** a GenAI application whose AI runs on **Firebase AI Logic**.
Using other Firebase products (App Check, Remote Config, Firestore, Authentication) is
encouraged. Firebase AI Logic **requires App Check**; **debug tokens are accepted** in
submissions.

**Build for at least one platform:**

| Platform | On-device model (via Firebase AI Logic) | Form factor |
|---|---|---|
| **Web (Chrome)** | Gemini Nano | Web app or Chrome extension |
| Android | Gemini Nano | Android app |
| iOS | Apple Foundation Models (local execution API) | iOS app |

**Rules of the build:**

- New projects **and** significantly updated existing apps are both eligible. If the app
  existed before the submission period, the submission must summarize what was built during
  the submission period (and, for apps with public usage, describe the existing app's core
  value and optionally its usage).
- Build with any AI coding tool or IDE (Antigravity, Android Studio, Claude Code, Codex,
  Cursor, …) — Google tools are recommended but not required — **as long as the app's AI
  runs on Firebase AI Logic**.
- Optional: a **Google Account Quota** (increased model access, e.g. image generation) could
  be requested per sprint; the final sprint window has closed, so plan on the free tier:
  text inference with Firebase AI Logic is free within usage limits.

**Canonical example from the organizers:** a notes app that summarizes on-device while
offline and hands long documents to the cloud.

## 3. Output expectations — what to submit (all required)

1. **The project itself**, built with the required tools and meeting the requirements above.
2. **Platform selection:** select at least one platform that represents the project
   (organizers may reassign the category if applicable).
3. **Code repository (GitHub or GitLab), public**, containing:
   - All source code, assets and instructions needed for the project to function.
   - A README detailing the **value proposition**.
   - Code that **demonstrates Firebase AI Logic used at runtime** — imported **and actually
     called** (a library import, an app/backend entry point, or a loaded agent/flow/MCP
     config). Naming it in the README alone does **not** count.
   - An **open-source license file** (Apache preferred; any open-source license accepted).
     The license must be **detectable and visible at the top of the repository page**
     (in the About section).
4. **Text description** of the project, including:
   - How Firebase AI Logic was used.
   - A summary of the project's features and functionality.
   - A value proposition.
5. **Demonstration video:**
   - Shows the project **functioning** on the platform(s) it was built for.
   - **≤ 3 minutes** (if longer, only the first 3 minutes may be evaluated).
   - Uploaded to **YouTube** and **publicly visible**; link provided on the submission form.
   - In **English**, or with English subtitles.
6. **Strongly encouraged:** a hosted **URL to the live project** for judging and testing
   (web UI, Chrome extension, mobile app, …).

**Other output rules:**

- All submission materials must be in **English**.
- The project must be available **free of charge**.
- More than one project may be submitted if each is **substantially different**.

## 4. Scope

- **Who:** individuals, teams and organizations.
- **Where:** most countries (see the Official Rules for exclusions; Vietnam is eligible —
  exclusions named at registration include Brazil, Italy, Quebec, Russia, Crimea and other
  sanctioned regions).
- **What:** GenAI apps on Web (Chrome), Android and/or iOS that use Firebase AI Logic
  hybrid inference as their AI path. Apps outside this stack (e.g. calling a model API
  directly, or a non-Firebase on-device framework alone) do **not** meet the core
  requirement.
- **When:** submission period ends Nov 30, 2026, 17:00 ET (Dec 1, 05:00 ICT).

## 5. Judging criteria

1. **Technological Implementation** — How well is the project built, and how effectively
   does it use Firebase AI Logic hybrid inference as part of the solution?
2. **Design** — Does the project deliver a complete, coherent product experience, not just
   a technical proof of concept?
3. **Potential Impact** — Does the project make a credible, specific case for solving a real
   problem for a real audience, and does the demonstrated solution address it?
4. **Quality of the Idea** — Is this a creative, non-obvious use of Firebase AI Logic, and
   does the team show genuine understanding of the problem space?

---

## 6. What this means for HybridLens (our entry — Web/Chrome platform)

> **Update (Nov 30, 2026):** the entry pivoted to **ScreenGuard**, a privacy firewall for AI:
> Gemini Nano scans a screenshot on the device (`ONLY_ON_DEVICE`, no cloud fallback by design) and
> hides private data using the user's plain-language rules; only the redacted image goes to Gemini in
> the cloud (`PREFER_IN_CLOUD`, falling back to Nano offline). See README.md. The original HybridLens
> plan below is kept for reference.

Current state: HybridLens v1 demonstrates the hybrid *pattern* (on-device captioning in
the browser + optional cloud enhancement + fallback badge), but its AI does **not** run on
Firebase AI Logic yet — that is the gap to close before submitting.

**Target architecture for the Firebase version:**

- Firebase JS SDK (web) → `getAI(app, { backend: new GoogleAIBackend() })`.
- Hybrid model: `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, ... })`
  with an in-cloud Gemini model (e.g. Gemini 2.5 Flash) as the cloud path and Gemini Nano
  (Chrome Prompt API) as the on-device path. The SDK routes and falls back automatically.
- App Check initialized (debug token is acceptable for the submission) — Firebase AI Logic
  requires App Check.
- Keep the product story: image in → description / alt text / tags out; show which route
  (on-device vs cloud) served each answer, latency, and the offline/fallback behavior.
- Repo checklist before submitting: LICENSE file (Apache-2.0) at root, README with value
  proposition + how Firebase AI Logic is used, live demo URL (GitHub Pages), public
  YouTube demo video ≤ 3 minutes showing the app functioning.

**Links (ours):**

- Repo: https://github.com/bradduy/hybridlens
- Live demo: https://bradduy.github.io/hybridlens/
- Demo video: https://www.youtube.com/watch?v=YO6974OEwbc
