# Manual Microphone, Speaker, and Live API Voice Verification Checklist

Because this environment does not contain a user-supplied Google AI Studio API key or live human voice microphone input during automated CI runs, complete these manual checks once you enter your API key in AURA:

1. **API Key & Ephemeral Token Verification**
   - Open AURA -> **Settings -> AI Provider** (or the Onboarding wizard).
   - Paste your Free Tier Google AI Studio key (`AIza...`), check the Free Tier Privacy Notice, and click **Save & Test Connection**.
   - Expected: `"Connected cleanly to gemini-3.5-flash-lite"`.

2. **Bilingual Companion Chat (Text + Tools)**
   - In **Companion**, send: `"AURA, তুমি আছো?"`
   - Expected: Warm natural Bengali response from Girlfriend Companion persona.
   - Send: `"Open Notepad and tell me what time it is."`
   - Expected: Notepad opens on Windows and AURA reports the verified local time.

3. **Voice Lab Audition (Bengali + English)**
   - Open **Voice Lab**.
   - Click **Preview EN** and **Preview বাংলা** for `Aoede`, `Sulafat`, `Vindemiatrix`, `Callirrhoe`, and `Achernar`.
   - Select your favorite natural feminine-sounding voice and restart AURA to confirm persistence.

4. **Real-Time Gemini 3.8 Live Conversation & Barge-In**
   - Open **Voice Studio** and click **Start Live Conversation** (grant microphone permission when prompted).
   - Speak in English (`"Hey AURA, how are you today?"`), Bengali (`"আমার AURA project-এর কাজ কোথায় শেষ হয়েছিল?"`), and mixed Bengali-English.
   - While AURA is speaking, interrupt aloud or click **Interrupt**.
   - Expected: Queued audio stops immediately, state transitions cleanly back to Listening, and AURA responds to your interruption.

5. **Push-to-Talk & Floating Mascot**
   - Minimize or focus another Windows app (e.g. Notepad), press `Alt+Space` (or click the floating white-and-orange robot mascot).
   - Verify the mascot transitions between Ready / Listening / Thinking / Speaking accurately and stops microphone capture after the session ends.
