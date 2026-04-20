let recordingState = {
  isRecording: false,
  isPaused: false,
  startTime: null,
  pauseTime: null,
  totalPausedTime: 0
};

let timerInterval = null;
let recordedFiles = [];

document.addEventListener('DOMContentLoaded', function() {
  initPopup();
});

function initPopup() {
  loadSettings();
  checkRecordingStatus();
  loadRecordedFiles();
  
  document.getElementById('modelSelect').addEventListener('change', saveSettings);
  document.getElementById('languageSelect').addEventListener('change', saveSettings);
}

function loadSettings() {
  chrome.storage.local.get(['translationModel', 'targetLanguage'], function(result) {
    if (result.translationModel) {
      document.getElementById('modelSelect').value = result.translationModel;
    }
    if (result.targetLanguage) {
      document.getElementById('languageSelect').value = result.targetLanguage;
    }
  });
}

function saveSettings() {
  const model = document.getElementById('modelSelect').value;
  const language = document.getElementById('languageSelect').value;
  
  chrome.storage.local.set({
    translationModel: model,
    targetLanguage: language
  });
}

function checkRecordingStatus() {
  chrome.runtime.sendMessage({ action: 'getRecordingStatus' }, function(response) {
    if (response && response.isRecording) {
      updateUIForRecording(response.startTime, response.isPaused);
    }
  });
}

function loadRecordedFiles() {
  chrome.storage.local.get(['recordedFiles'], function(result) {
    if (result.recordedFiles && result.recordedFiles.length > 0) {
      recordedFiles = result.recordedFiles;
      updateDownloadSection();
    }
  });
}

function updateDownloadSection() {
  const downloadSection = document.getElementById('downloadSection');
  const downloadList = document.getElementById('downloadList');
  
  if (recordedFiles.length > 0) {
    downloadSection.classList.add('show');
    downloadList.innerHTML = '';
    
    recordedFiles.forEach((file, index) => {
      const downloadItem = document.createElement('div');
      downloadItem.className = 'download-item';
      downloadItem.innerHTML = `
        <div class="download-info">
          <div class="name">${file.name}</div>
          <div class="size">${formatFileSize(file.size)}</div>
        </div>
        <button class="btn-success" onclick="downloadFile(${index})" style="min-width: auto; padding: 5px 10px;">下载</button>
      `;
      downloadList.appendChild(downloadItem);
    });
  } else {
    downloadSection.classList.remove('show');
  }
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function downloadFile(index) {
  const file = recordedFiles[index];
  if (file && file.url) {
    const a = document.createElement('a');
    a.href = file.url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

function startRecording() {
  chrome.runtime.sendMessage({ action: 'startRecording' }, function(response) {
    if (response && response.success) {
      updateUIForRecording(Date.now(), false);
      document.getElementById('translationPanel').style.display = 'block';
    } else {
      alert('开始录制失败: ' + (response ? response.error : '未知错误'));
    }
  });
}

function stopRecording() {
  chrome.runtime.sendMessage({ action: 'stopRecording' }, function(response) {
    if (response && response.success) {
      updateUIForStopped();
      
      if (response.file) {
        recordedFiles.unshift(response.file);
        if (recordedFiles.length > 5) {
          recordedFiles.pop();
        }
        chrome.storage.local.set({ recordedFiles: recordedFiles });
        updateDownloadSection();
      }
    } else {
      alert('停止录制失败: ' + (response ? response.error : '未知错误'));
    }
  });
}

function pauseRecording() {
  const pauseBtn = document.getElementById('pauseBtn');
  
  if (recordingState.isPaused) {
    chrome.runtime.sendMessage({ action: 'resumeRecording' }, function(response) {
      if (response && response.success) {
        resumeRecordingUI();
      }
    });
  } else {
    chrome.runtime.sendMessage({ action: 'pauseRecording' }, function(response) {
      if (response && response.success) {
        pauseRecordingUI();
      }
    });
  }
}

function updateUIForRecording(startTime, isPaused) {
  recordingState.isRecording = true;
  recordingState.isPaused = isPaused;
  recordingState.startTime = startTime;
  recordingState.totalPausedTime = 0;
  
  document.getElementById('startBtn').disabled = true;
  document.getElementById('stopBtn').disabled = false;
  document.getElementById('pauseBtn').disabled = false;
  
  document.getElementById('statusText').textContent = isPaused ? '已暂停' : '录制中';
  document.getElementById('statusIndicator').classList.add('recording');
  
  if (!isPaused) {
    startTimer();
  } else {
    pauseTimer();
    document.getElementById('pauseBtn').textContent = '继续';
  }
}

function updateUIForStopped() {
  recordingState.isRecording = false;
  recordingState.isPaused = false;
  
  document.getElementById('startBtn').disabled = false;
  document.getElementById('stopBtn').disabled = true;
  document.getElementById('pauseBtn').disabled = true;
  
  document.getElementById('statusText').textContent = '准备就绪';
  document.getElementById('statusIndicator').classList.remove('recording');
  document.getElementById('pauseBtn').textContent = '暂停';
  
  stopTimer();
  document.getElementById('timer').textContent = '00:00:00';
}

function pauseRecordingUI() {
  recordingState.isPaused = true;
  recordingState.pauseTime = Date.now();
  
  document.getElementById('statusText').textContent = '已暂停';
  document.getElementById('pauseBtn').textContent = '继续';
  
  pauseTimer();
}

function resumeRecordingUI() {
  if (recordingState.pauseTime) {
    recordingState.totalPausedTime += Date.now() - recordingState.pauseTime;
    recordingState.pauseTime = null;
  }
  
  recordingState.isPaused = false;
  
  document.getElementById('statusText').textContent = '录制中';
  document.getElementById('pauseBtn').textContent = '暂停';
  
  resumeTimer();
}

function startTimer() {
  stopTimer();
  timerInterval = setInterval(updateTimer, 1000);
}

function pauseTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resumeTimer() {
  if (!timerInterval) {
    timerInterval = setInterval(updateTimer, 1000);
  }
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimer() {
  if (!recordingState.startTime) return;
  
  let elapsed = Date.now() - recordingState.startTime - recordingState.totalPausedTime;
  
  if (recordingState.isPaused && recordingState.pauseTime) {
    elapsed -= (Date.now() - recordingState.pauseTime);
  }
  
  const seconds = Math.floor(elapsed / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  const formattedTime = [
    String(hours).padStart(2, '0'),
    String(minutes % 60).padStart(2, '0'),
    String(seconds % 60).padStart(2, '0')
  ].join(':');
  
  document.getElementById('timer').textContent = formattedTime;
}

function openSettings() {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
  }
}

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  if (message.action === 'translationUpdate') {
    addTranslationToPanel(message.original, message.translated);
  }
  
  if (message.action === 'recordingStopped') {
    updateUIForStopped();
    if (message.file) {
      recordedFiles.unshift(message.file);
      if (recordedFiles.length > 5) {
        recordedFiles.pop();
      }
      chrome.storage.local.set({ recordedFiles: recordedFiles });
      updateDownloadSection();
    }
  }
  
  if (message.action === 'recordingPaused') {
    pauseRecordingUI();
  }
  
  if (message.action === 'recordingResumed') {
    resumeRecordingUI();
  }
  
  sendResponse({ received: true });
});

function addTranslationToPanel(original, translated) {
  const translationContent = document.getElementById('translationContent');
  const translationItem = document.createElement('div');
  translationItem.className = 'translation-item';
  translationItem.innerHTML = `
    <div class="translation-original">${escapeHtml(original)}</div>
    <div class="translation-translated">${escapeHtml(translated)}</div>
  `;
  
  translationContent.insertBefore(translationItem, translationContent.firstChild);
  
  while (translationContent.children.length > 20) {
    translationContent.removeChild(translationContent.lastChild);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
