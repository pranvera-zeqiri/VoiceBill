# Politika e Privatësisë / Privacy Policy — VoiceBill

**Data e hyrjes në fuqi:** 11 dhjetor 2026

## Përmbledhje (Shqip)

VoiceBill është një aplikacion për regjistrimin e punës dhe krijimin e faturave. Kur përdorni regjistrimin zanor, audioja dhe/ose transkripti dërgohen te shërbimet e përpunimit të inteligjencës artificiale (Groq Whisper/Groq AI, ose alternativisht OpenAI), për t'u kthyer në tekst dhe strukturë faturimi.

### Të dhënat që ruhen
- Informacioni i llogarisë: emri, biznesi, email-i dhe preferencat e regjistruara.
- Klientët dhe faturat: emrat, zërat, sasitë, çmimet, statuset e pagesës dhe data.
- Të dhënat opsionale të biznesit: numri fiskal, telefoni, emri i bankës dhe IBAN.
- Këto të dhëna ruhen në Supabase dhe lidhen me llogarinë tuaj. Skedarët audio trajtohen për përpunim dhe nuk synohen si ruajtje afatgjatë nga aplikacioni.

### Përdorimi dhe pjesëtueshmëria
- Zëri përdoret vetëm për transkriptim dhe nxjerrje të të dhënave të faturës.
- Përdoruesi duhet të rishikojë klientin, zërat, sasitë, çmimet dhe statusin para se të ruajë faturën.
- Nuk shiten të dhëna. Audioja/transkripti mund të përpunohen nga furnizuesi AI i konfiguruar në Supabase.

### Lejet
VoiceBill kërkon lejen `RECORD_AUDIO`/mikrofonin vetëm kur përdorni regjistrimin zanor. Mund ta revokoni lejen nga cilësimet e pajisjes.

### Fshirja dhe kontrolli i të dhënave
- Mund të korrigjoni të dhënat e profilit dhe biznesit nga Cilësimet.
- Mund të fshini klientët/faturat që aplikacioni i lejon; funksioni i fshirjes së llogarisë së plotë duhet të aktivizohet vetëm pas verifikimit të backend-ut.
- Për kërkesë aksesimi, korrigjimi ose fshirjeje të të dhënave: **[PRIVACY_CONTACT_EMAIL]**

## English

VoiceBill creates invoices from spoken work descriptions. Voice recordings and/or transcripts are sent to the configured AI provider (Groq Whisper/Groq AI, or OpenAI fallback) for transcription and structured invoice extraction.

We store account/profile information, customers, invoices, invoice items, payment status, optional business/tax details, and optional bank/IBAN details in Supabase, associated with the signed-in account. Audio is processed for transcription and is not intended for long-term application storage.

Microphone access is requested only for voice recording and can be revoked in device settings. Voice data is processed only to produce invoice text and structure. We do not sell personal data.

Users can edit profile and business details in Settings and review invoice data before saving. For access, correction, or deletion requests, contact: **[PRIVACY_CONTACT_EMAIL]**.

## Data retention and deletion

Invoice and account data remain until the user deletes them or requests account deletion. Service and provider retention is governed by the active provider's contract and policies. Replace provider-specific retention limits before public release.

## Publishing

Publish `privacy-policy.html` at:
`https://voicebill-app.netlify.app/privacy-policy.html`.

The app uses this URL by default. If overriding it, set `EXPO_PUBLIC_PRIVACY_POLICY_URL` to the public HTTPS URL in the local `.env` file for local development and in the EAS environment used by each build profile. Rebuild the app after changing this build-time variable. The Settings link opens HTTPS links using the device's external browser.

The "Kthehu te aplikacioni" link uses the `voicebill://` app scheme configured in `app.json`; it opens the app when installed. There is no verified app-store/download URL configured yet.
