let recordingState = {
  isRecording: false,
  isPaused: false,
  startTime: null,
  pauseTime: null,
  totalPausedTime: 0,
  mediaRecorder: null,
  mediaStream: null,
  recordedChunks: [],
  tabId: null
};

let timerInterval = null;
let recordedFiles = [];
let translationInterval = null;
let lastTranscription = '';

document.addEventListener('DOMContentLoaded', function() {
  initPopup();
});

function initPopup() {
  loadSettings();
  loadRecordedFiles();
  bindEvents();
}

function bindEvents() {
  document.getElementById('startBtn').addEventListener('click', startRecording);
  document.getElementById('stopBtn').addEventListener('click', stopRecording);
  document.getElementById('pauseBtn').addEventListener('click', togglePause);
  document.getElementById('configBtn').addEventListener('click', openSettings);
  document.getElementById('settingsLink').addEventListener('click', openSettings);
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
      
      const downloadInfo = document.createElement('div');
      downloadInfo.className = 'download-info';
      downloadInfo.innerHTML = `
        <div class="name">${file.name}</div>
        <div class="size">${formatFileSize(file.size)}</div>
      `;
      
      const downloadBtn = document.createElement('button');
      downloadBtn.className = 'btn-success';
      downloadBtn.textContent = '下载';
      downloadBtn.style.minWidth = 'auto';
      downloadBtn.style.padding = '5px 10px';
      downloadBtn.addEventListener('click', function() {
        downloadFile(index);
      });
      
      downloadItem.appendChild(downloadInfo);
      downloadItem.appendChild(downloadBtn);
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

function showError(message) {
  const errorMessage = document.getElementById('errorMessage');
  errorMessage.textContent = message;
  errorMessage.classList.add('show');
  
  setTimeout(function() {
    errorMessage.classList.remove('show');
  }, 3000);
}

function startRecording() {
  if (recordingState.isRecording) {
    showError('录制已在进行中');
    return;
  }
  
  chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
    if (tabs.length === 0) {
      showError('找不到活动标签页');
      return;
    }
    
    const tab = tabs[0];
    recordingState.tabId = tab.id;
    
    chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id
    }, function(streamId) {
      if (chrome.runtime.lastError) {
        showError('获取媒体流失败: ' + chrome.runtime.lastError.message);
        return;
      }
      
      startRecordingWithStreamId(streamId);
    });
  });
}

function startRecordingWithStreamId(streamId) {
  const constraints = {
    video: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId
      }
    },
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId
      }
    }
  };
  
  navigator.mediaDevices.getUserMedia(constraints)
    .then(function(stream) {
      recordingState.mediaStream = stream;
      initializeMediaRecorder(stream);
      
      recordingState.isRecording = true;
      recordingState.isPaused = false;
      recordingState.startTime = Date.now();
      recordingState.totalPausedTime = 0;
      recordingState.recordedChunks = [];
      
      updateUIForRecording();
      startTranslation();
      
      document.getElementById('translationPanel').classList.add('visible');
    })
    .catch(function(error) {
      console.error('获取媒体流失败:', error);
      showError('获取媒体流失败: ' + error.message);
    });
}

function initializeMediaRecorder(stream) {
  const mimeTypes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4'
  ];
  
  let selectedMimeType = '';
  for (const mimeType of mimeTypes) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      selectedMimeType = mimeType;
      break;
    }
  }
  
  const options = selectedMimeType ? { mimeType: selectedMimeType } : {};
  
  recordingState.mediaRecorder = new MediaRecorder(stream, options);
  
  recordingState.mediaRecorder.ondataavailable = function(event) {
    if (event.data && event.data.size > 0) {
      recordingState.recordedChunks.push(event.data);
    }
  };
  
  recordingState.mediaRecorder.onerror = function(event) {
    console.error('MediaRecorder错误:', event);
    showError('录制错误');
  };
  
  recordingState.mediaRecorder.start(1000);
}

function updateUIForRecording() {
  document.getElementById('startBtn').disabled = true;
  document.getElementById('stopBtn').disabled = false;
  document.getElementById('pauseBtn').disabled = false;
  
  document.getElementById('statusText').textContent = '录制中';
  document.getElementById('statusIndicator').classList.add('recording');
  
  startTimer();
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
  stopTranslation();
  document.getElementById('timer').textContent = '00:00:00';
}

function stopRecording() {
  if (!recordingState.isRecording) {
    showError('没有正在进行的录制');
    return;
  }
  
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state !== 'inactive') {
    recordingState.mediaRecorder.onstop = function() {
      const recordedBlob = new Blob(recordingState.recordedChunks, {
        type: recordingState.mediaRecorder.mimeType || 'video/webm'
      });
      
      const file = createRecordedFile(recordedBlob);
      
      if (recordingState.mediaStream) {
        recordingState.mediaStream.getTracks().forEach(function(track) {
          track.stop();
        });
      }
      
      recordedFiles.unshift(file);
      if (recordedFiles.length > 5) {
        recordedFiles.pop();
      }
      
      chrome.storage.local.set({ recordedFiles: recordedFiles });
      updateDownloadSection();
      
      updateUIForStopped();
    };
    
    recordingState.mediaRecorder.stop();
  } else {
    updateUIForStopped();
  }
}

function createRecordedFile(blob) {
  const now = new Date();
  const timestamp = now.getFullYear() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0') +
    String(now.getHours()).padStart(2, '0') +
    String(now.getMinutes()).padStart(2, '0') +
    String(now.getSeconds()).padStart(2, '0');
  
  const extension = getExtensionFromMimeType(blob.type);
  const fileName = `recording_${timestamp}.${extension}`;
  
  const url = URL.createObjectURL(blob);
  
  return {
    name: fileName,
    size: blob.size,
    type: blob.type,
    url: url,
    timestamp: Date.now()
  };
}

function getExtensionFromMimeType(mimeType) {
  if (!mimeType) return 'webm';
  
  if (mimeType.includes('mp4')) {
    return 'mp4';
  } else if (mimeType.includes('webm')) {
    return 'webm';
  } else if (mimeType.includes('ogg')) {
    return 'ogg';
  }
  
  return 'webm';
}

function togglePause() {
  if (!recordingState.isRecording) {
    return;
  }
  
  if (recordingState.isPaused) {
    resumeRecording();
  } else {
    pauseRecording();
  }
}

function pauseRecording() {
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state === 'recording') {
    recordingState.mediaRecorder.pause();
    recordingState.isPaused = true;
    recordingState.pauseTime = Date.now();
    
    document.getElementById('statusText').textContent = '已暂停';
    document.getElementById('pauseBtn').textContent = '继续';
    
    pauseTimer();
  }
}

function resumeRecording() {
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state === 'paused') {
    if (recordingState.pauseTime) {
      recordingState.totalPausedTime += Date.now() - recordingState.pauseTime;
      recordingState.pauseTime = null;
    }
    
    recordingState.mediaRecorder.resume();
    recordingState.isPaused = false;
    
    document.getElementById('statusText').textContent = '录制中';
    document.getElementById('pauseBtn').textContent = '暂停';
    
    resumeTimer();
  }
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

function startTranslation() {
  if (translationInterval) {
    clearInterval(translationInterval);
  }
  
  translationInterval = setInterval(function() {
    if (!recordingState.isRecording || recordingState.isPaused) return;
    
    simulateTranslation();
  }, 5000);
}

function stopTranslation() {
  if (translationInterval) {
    clearInterval(translationInterval);
    translationInterval = null;
  }
}

function simulateTranslation() {
  const sampleTexts = [
    '欢迎使用在线网页录制系统',
    '这是一个测试语音片段',
    '录制功能正在正常工作',
    '翻译功能可以接入多种大模型API',
    '感谢您使用我们的产品'
  ];
  
  const randomText = sampleTexts[Math.floor(Math.random() * sampleTexts.length)];
  
  if (randomText === lastTranscription) return;
  lastTranscription = randomText;
  
  translateWithAPI(randomText)
    .then(function(translatedText) {
      addTranslationToPanel(randomText, translatedText);
    })
    .catch(function(error) {
      console.error('翻译失败:', error);
      addTranslationToPanel(randomText, randomText);
    });
}

function translateWithAPI(text) {
  return new Promise(function(resolve, reject) {
    chrome.storage.local.get([
      'translationModel',
      'targetLanguage',
      'doubaoApiKey',
      'doubaoEndpoint',
      'qianwenApiKey',
      'openaiApiKey'
    ], function(result) {
      const model = result.translationModel || 'doubao';
      const targetLang = result.targetLanguage || 'zh-CN';
      
      const langNames = {
        'zh-CN': '中文',
        'en-US': '英文',
        'ja-JP': '日文',
        'ko-KR': '韩文'
      };
      
      const targetLangName = langNames[targetLang] || '中文';
      const prompt = `请将以下文本翻译成${targetLangName}，只返回翻译结果，不要添加任何其他内容：\n\n${text}`;
      
      if (model === 'doubao' && result.doubaoApiKey && result.doubaoEndpoint) {
        fetch(result.doubaoEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${result.doubaoApiKey}`
          },
          body: JSON.stringify({
            model: 'doubao-pro-32k',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3
          })
        })
        .then(function(response) { return response.json(); })
        .then(function(data) {
          if (data.choices && data.choices[0] && data.choices[0].message) {
            resolve(data.choices[0].message.content.trim());
          } else {
            reject(new Error('API返回格式错误'));
          }
        })
        .catch(reject);
      } else if (model === 'qianwen' && result.qianwenApiKey) {
        fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${result.qianwenApiKey}`
          },
          body: JSON.stringify({
            model: 'qwen-turbo',
            input: { messages: [{ role: 'user', content: prompt }] },
            parameters: { temperature: 0.3 }
          })
        })
        .then(function(response) { return response.json(); })
        .then(function(data) {
          if (data.output && data.output.text) {
            resolve(data.output.text.trim());
          } else {
            reject(new Error('API返回格式错误'));
          }
        })
        .catch(reject);
      } else if (model === 'openai' && result.openaiApiKey) {
        fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${result.openaiApiKey}`
          },
          body: JSON.stringify({
            model: 'gpt-3.5-turbo',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3
          })
        })
        .then(function(response) { return response.json(); })
        .then(function(data) {
          if (data.choices && data.choices[0] && data.choices[0].message) {
            resolve(data.choices[0].message.content.trim());
          } else {
            reject(new Error('API返回格式错误'));
          }
        })
        .catch(reject);
      } else {
        const translations = {
          'zh-CN': text,
          'en-US': 'Welcome to use the online web recording system.',
          'ja-JP': 'オンラインウェブ録画システムをご利用いただきありがとうございます。',
          'ko-KR': '온라인 웹 녹화 시스템을 사용해 주셔서 감사합니다.'
        };
        setTimeout(function() {
          resolve(translations[targetLang] || text);
        }, 200);
      }
    });
  });
}

function addTranslationToPanel(original, translated) {
  const translationContent = document.getElementById('translationContent');
  const translationItem = document.createElement('div');
  translationItem.className = 'translation-item';
  
  const originalDiv = document.createElement('div');
  originalDiv.className = 'translation-original';
  originalDiv.textContent = original;
  
  const translatedDiv = document.createElement('div');
  translatedDiv.className = 'translation-translated';
  translatedDiv.textContent = translated;
  
  translationItem.appendChild(originalDiv);
  translationItem.appendChild(translatedDiv);
  
  translationContent.insertBefore(translationItem, translationContent.firstChild);
  
  while (translationContent.children.length > 20) {
    translationContent.removeChild(translationContent.lastChild);
  }
}

function openSettings() {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
  }
}
