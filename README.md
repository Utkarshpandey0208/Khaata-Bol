# KhataBol

Voice-first daily udhaar (credit) and payment ledger for small Indian shops. Runs completely in the browser with `localStorage` and no backend or API keys.

## Running locally

```bash
git clone https://github.com/Utkarshpandey0208/Khaata-Bol.git
cd Khaata-Bol
npm install
npm run dev
```

Or run with Docker on port `3000`:

```bash
docker compose up --build
```

For production builds and checks:

```bash
npx tsc --noEmit
npm test
npm run build
```

## How it works

Shopkeepers can speak Hinglish or mixed English commands to record credit, log Cash/UPI payments, check dues, look up a customer's previous transaction, or prepare a WhatsApp payment reminder.

- **Clear entries auto-save:** Straightforward entries for existing customers (up to ₹10,000) save right away with a brief spoken confirmation and an Undo pill.
- **Ambiguous entries ask first:** Low-confidence speech, new customers, unclear credit vs. payment direction, or large amounts open a bottom sheet where you can fix fields in one tap (or say `"confirm"` / `"haan"` or `"cancel"` / `"nahi"`).
- **Item & unit extraction:** Recognizes common kirana and trade items (`atta`, `chawal`, `dal-chawal`, `chai patti`, `sabun`, `led bulb`, etc.) with quantities (`5 kg`, `1 packet`, `20 box`) and strips filler verbs like `kiye`, `diya`, and `liya`.
- **Voice queries & reminders:** Ask *"Aaj total kitna cash aaya?"*, *"Aaj total udhaar kitna hua?"*, *"Suresh ka kitna baaki hai?"*, or *"Kavita ka last entry batao"*. Saying *"Ramesh ko yaad dilaao"* drafts a reminder message with Copy and WhatsApp (`wa.me`) share actions.
- **Offline fallback:** Live dictation uses the browser's `SpeechRecognition` / `webkitSpeechRecognition` API (works in Chrome and Edge). Where mic access isn't available, the bottom dock falls back to manual text entry and clickable sample phrases, plus a **Noisy Market** toggle to test low-confidence recovery.

## Sample phrases to try

- `Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai`
- `Suresh ko 450 ka dal-chawal udhaar`
- `Ramesh ko 650 ka 5 kg chawal aur sabun kiye`
- `Kavita se 1,500 UPI aaya`
- `Ramesh ko yaad dilaao`
- `Kavita ka last entry batao`
- `Aaj total kitna cash aaya?`
- `Aaj total udhaar kitna hua?`
- `Suresh ka kitna baaki hai?`
- `Rames ko kuch paise... shayad 300`

## Project layout

- `src/App.tsx`: Main ledger state, auto-save/undo flow, theme toggle, and sheet coordination
- `src/utils/intentParser.ts`: Hinglish normalization, intent routing, Indian number parsing, and item extraction
- `src/utils/speechEngine.ts`: `SpeechRecognition` wrapper, silence timeouts, and `speechSynthesis` readback
- `src/utils/storage.ts`: Schema-checked `localStorage` persistence and seed reset
- `src/data/itemLexicon.ts` & `src/data/seedData.ts`: Kirana item vocabulary and initial sample data
- `src/components/`: Bottom sheets, transaction feed, searchable customer list, and voice dock
