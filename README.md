# KhataBol — Voice-First Udhaar & Payment Ledger

**KhataBol** is an offline-first, zero-API-key daily credit (*udhaar*) and payment ledger built for small Indian merchants (*kirana* & general stores). Merchants can speak naturally in **Hinglish / Hindi-in-Latin / English** to log credit, record Cash/UPI payments, check pending dues, look up past transactions, and generate one-tap WhatsApp payment reminders—all persisted locally in `localStorage`.

---

## What It Solves

Small Indian shopkeepers frequently juggle busy counters where typing customer names, item lists, and balances into ledger apps slows down service. KhataBol turns natural counter speech—such as *"Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai"* or *"Suresh ko 450 ka dal-chawal udhaar"*—into structured ledger updates with spoken confirmation and instant `Undo`.

---

## Key Features

- **Hinglish & Code-Switched Voice Capture:** Uses the browser `SpeechRecognition` / `webkitSpeechRecognition` (`en-IN` → `hi-IN` fallback) with live interim transcript, silence/timeout watchdogs, and automatic fallback to manual text input when unsupported or blocked.
- **Confidence-Based Auto-Save + 1-Tap Undo:** Clear, high-confidence entries for known customers (`<= ₹10,000`) save immediately with a spoken confirmation and a one-tap **Undo last** toast pill. Low-confidence, ambiguous, new-customer, or large-amount entries open a confirmation bottom sheet (supporting optional `"Confirm / Haan"` and `"Cancel / Nahi"` voice replies).
- **General-Store Item & Note Lexicon:** Extracts common kirana/trade items and quantities (`5 kg chawal`, `dal-chawal`, `1 packet chai patti`, `20 box led bulb`) while stripping filler verbs (`kiye`, `kiya`, `diya`, `liya`).
- **Voice Queries & Highlighting:** Answers daily totals (*"Aaj total kitna cash aaya?"*, *"Aaj total udhaar kitna hua?"*), customer balances (*"Suresh ka kitna baaki hai?"*), and last-transaction lookups (*"Kavita ka last entry batao"*), highlighting matching cards on screen and reading answers aloud.
- **Spoken Due Reminders:** Commands like *"Ramesh ko yaad dilaao"* generate a polite Hinglish reminder with current due and item context, ready for **Copy Message**, **Open WhatsApp** (`wa.me`), or **Speak Reminder**.
- **Noisy Market Simulation Toggle:** One-tap **Noisy Market** toggle in the bottom dock degrades the next input into a low-confidence partial transcript so fallback UX can be reliably demonstrated anywhere.
- **100% Local & Offline Persistence:** Zero backend, zero `.env` files, and zero API keys—all customers, ledger entries, and light/dark theme preferences persist in `localStorage` with schema validation and a **Reset Demo Data** button.

---

## Zero-API-Key Local Setup

```bash
git clone <your-repo-url>
cd Khaatabol
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173/`).

### Verification Commands

```bash
npx tsc --noEmit   # Strict TypeScript check
npm test           # Vitest unit tests for parser, normalization & speech error handling
npm run build      # Production build (tsc -b && vite build)
```

---

## Sample Voice Phrases to Test

You can speak these into the mic (in **Google Chrome** or **Microsoft Edge**) or test with **zero microphone** using the **"Try saying:"** pill bar and keyboard fallback in the bottom dock:

| Flow | Sample Phrase | Expected Behavior |
| :--- | :--- | :--- |
| **Cash Payment + Explicit Balance** | `Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai` | Auto-saves `Cash In` ₹2,000 (Cash), sets Ramesh balance to ₹5,500, shows Undo |
| **Udhaar + Items** | `Suresh ko 450 ka dal-chawal udhaar` | Auto-saves `Udhaar Out` ₹450 with `itemsNote: "dal-chawal"` |
| **Kirana Multi-Item + Filler Cleanup** | `Ramesh ko 650 ka 5 kg chawal aur sabun kiye` | Auto-saves `Udhaar Out` ₹650 with `itemsNote: "5 kg chawal, sabun"` |
| **UPI Payment** | `Kavita se 1,500 UPI aaya` | Auto-saves `Cash In` ₹1,500 (UPI), updates Kavita's remaining balance |
| **Spoken Due Reminder** | `Ramesh ko yaad dilaao` | Opens Reminder Sheet with Copy, WhatsApp share link & Speak Reminder |
| **Last Transaction Lookup** | `Kavita ka last entry batao` | Highlights Kavita's latest entry in Recent Activity & reads summary aloud |
| **Daily Totals Query** | `Aaj total kitna cash aaya?` / `Aaj total udhaar kitna hua?` | Displays Voice Answer banner + highlights matching Hero stat |
| **Customer Balance Query** | `Suresh ka kitna baaki hai?` | Switches to Customers tab, highlights Suresh, speaks due amount |
| **Ambiguous / Noisy Fallback** | `Rames ko kuch paise... shayad 300` (or enable **Noisy Market**) | Opens Confirmation Sheet with highlighted fields & 1-tap customer/amount chips |

---

## Architecture & Browser Speech API Notes

```text
src/
├── components/
│   ├── ConfirmationCard.tsx    # Bottom confirmation sheet with quick-fix chips & voice reply
│   ├── CustomerDetailModal.tsx # Customer ledger sheet & quick actions
│   ├── CustomersList.tsx       # Searchable & filterable customers list
│   ├── EntryDetailSheet.tsx    # Tap-to-inspect, edit, or undo/delete any ledger row
│   ├── ErrorBoundary.tsx       # Top-level crash recovery (Reload / Reset Demo Data)
│   ├── QueryBanner.tsx         # Highlighted voice answer card with inline customer picker
│   ├── RecentEntriesFeed.tsx   # Payment-feed style activity rows
│   ├── ReminderSheet.tsx       # WhatsApp / SMS reminder copy & share sheet
│   └── VoiceDock.tsx           # Floating dock with mic, waveform, sample pills & manual input
├── data/
│   ├── itemLexicon.ts          # Indian general-store / kirana & hardware item catalog
│   └── seedData.ts             # Preloaded merchant seed customers, today's entries & samples
├── types/
│   └── ledger.ts               # Strict TypeScript interfaces for ledger, parser & reminders
└── utils/
    ├── formatters.ts           # Intl.NumberFormat('en-IN') currency & NaN-safe helpers
    ├── intentParser.ts         # Normalization, priority intent routing & entity extraction
    ├── speechEngine.ts         # Web Speech API lifecycle, silence watchdog & TTS readback
    └── storage.ts              # Schema-validated localStorage persistence
```

- **Browser Speech Notes:** Live microphone dictation uses `window.SpeechRecognition` / `window.webkitSpeechRecognition`, which is supported in desktop/Android **Google Chrome** and **Microsoft Edge**. On browsers or embedded webviews without Web Speech support or offline access, KhataBol automatically falls back to the manual Hinglish input box and one-tap **Try saying:** sample phrase bar. `window.speechSynthesis` is wrapped with safe availability and timeout guards.
