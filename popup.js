let mediaRecorder = null;
let chunks = [];
let lastTranscript = '';
let port = null;

const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const micBtn = document.getElementById('micBtn');
const searchBtn = document.getElementById('searchBtn');
const copyBtn = document.getElementById('copyBtn');
const insertBtn = document.getElementById('insertBtn');

function connectPort() {
  if (port) port.disconnect();
  port = chrome.runtime.connect({ name: 'audioPort' });

  port.onMessage.addListener((msg) => {
    if (msg.ok) {
      lastTranscript = msg.text || '';
      resultEl.textContent = lastTranscript || '(пусто)';
      statusEl.textContent = lastTranscript ? 'Готово' : 'Ничего не распознано';
    } else {
      statusEl.textContent = 'Ошибка: ' + msg.error;
    }
  });

  port.onDisconnect.addListener(() => {
    setTimeout(connectPort, 500); // переподключение через полсекунды
  });
}

connectPort();

// Конвертируем ArrayBuffer → Base64
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function startRecording() {
  chunks = [];
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
  mediaRecorder = new MediaRecorder(stream, { mimeType });

  mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  mediaRecorder.onstop = async () => {
    try {
      statusEl.textContent = 'Распознаю…';
      const blob = new Blob(chunks, { type: mediaRecorder.mimeType });
      const arrayBuffer = await blob.arrayBuffer();
      const base64Audio = arrayBufferToBase64(arrayBuffer);

      // ✅ Отправляем Base64 через Port
      port.postMessage({
        type: 'TRANSCRIBE',
        audioBase64: base64Audio,
        mimeType: mediaRecorder.mimeType
      });

    } catch (e) {
      statusEl.textContent = 'Ошибка: ' + e.message;
    } finally {
      mediaRecorder.stream.getTracks().forEach(t => t.stop());
      mediaRecorder = null;
      micBtn.classList.remove('rec');
      micBtn.classList.add('idle');
    }
  };

  mediaRecorder.start();
  micBtn.classList.remove('idle');
  micBtn.classList.add('rec');
  statusEl.textContent = 'Говорите… Нажмите ещё раз, чтобы остановить';
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    statusEl.textContent = 'Завершаю запись…';
  }
}

micBtn.addEventListener('click', () => {
  if (!mediaRecorder) startRecording(); else stopRecording();
});

searchBtn.addEventListener('click', async () => {
  if (lastTranscript) {
    port.postMessage({ type: 'SEARCH', query: lastTranscript });
  }
  // if (lastTranscript) await chrome.runtime.sendMessage({ type: 'SEARCH', query: lastTranscript });
});

copyBtn.addEventListener('click', async () => {
  if (lastTranscript) {
    try { await navigator.clipboard.writeText(lastTranscript); statusEl.textContent = 'Скопировано'; } catch { }
  }
});

insertBtn.addEventListener('click', async () => {
  if (!lastTranscript) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    console.log('insertBtn.addEventListener', lastTranscript, tab.id);

    chrome.tabs.sendMessage(tab.id, { type: 'INSERT_TEXT', text: lastTranscript }, (resp) => {
      if (chrome.runtime.lastError) {
        statusEl.textContent = 'Не удалось вставить (вкладка не поддерживает)';
        return;
      }
      if (resp && resp.ok) {
        statusEl.textContent = 'Вставлено во вкладку';
      } else {
        statusEl.textContent = 'Не удалось вставить';
      }
    });
  } catch (e) {
    statusEl.textContent = 'Ошибка: ' + e.message;
  }
});
