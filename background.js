const OPENAI_API_KEY = "sk-proj-key";
const OPENAI_TRANSCRIBE_URL = "https://api.openai.com/v1/audio/transcriptions";

// Base64 → ArrayBuffer
function base64ToArrayBuffer(base64) {
  const binary_string = atob(base64);
  const len = binary_string.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary_string.charCodeAt(i);
  return bytes.buffer;
}

async function transcribeAudio(arrayBuffer) {
  const uint8Array = new Uint8Array(arrayBuffer);
  const blob = new Blob([uint8Array], { type: 'audio/webm' });

  const file = new File([blob], `audio.webm`, { type: blob.type });
  const form = new FormData();
  form.append('file', file);
  form.append('model', 'whisper-1');

  const res = await fetch(OPENAI_TRANSCRIBE_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Whisper API error: ${res.status} ${errText}`);
  }

  const data = await res.json();
  return data.text || '';
}

// Listener Port
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "audioPort") {
    port.onMessage.addListener(async (msg) => {
      if (msg.type === 'TRANSCRIBE') {
        try {
          // ✅ декодируем Base64 обратно в ArrayBuffer
          const arrayBuffer = base64ToArrayBuffer(msg.audioBase64);

          const text = await transcribeAudio(arrayBuffer);
          port.postMessage({ ok: true, text });
        } catch (e) {
          port.postMessage({ ok: false, error: e.message });
        }
      }

      if (msg.type === 'SEARCH') {
        // chrome.search.search({ query: msg.query, disposition: 'NEW_TAB' });
        const query = encodeURIComponent(msg.query);
        const url = `https://www.google.com/search?q=${query}`;
        chrome.tabs.create({ url });
      }
    });
  }
});