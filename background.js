let recordingState = {
  isRecording: false,
  isPaused: false,
  startTime: null,
  mediaRecorder: null,
  audioContext: null,
  audioDestination: null,
  audioChunks: [],
  videoChunks: [],
  combinedChunks: [],
  tabId: null
};

let translationSettings = {
  model: 'doubao',
  targetLanguage: 'zh-CN',
  doubaoApiKey: '',
  doubaoEndpoint: '',
  qianwenApiKey: '',
  qianwenModel: 'qwen-turbo',
  openaiApiKey: '',
  openaiModel: 'gpt-3.5-turbo'
};

let audioRecognitionInterval = null;
let lastTranscription = '';

chrome.runtime.onInstalled.addListener(function() {
  loadSettings();
});

function loadSettings() {
  chrome.storage.local.get([
    'translationModel',
    'targetLanguage',
    'doubaoApiKey',
    'doubaoEndpoint',
    'qianwenApiKey',
    'qianwenModel',
    'openaiApiKey',
    'openaiModel'
  ], function(result) {
    if (result.translationModel) translationSettings.model = result.translationModel;
    if (result.targetLanguage) translationSettings.targetLanguage = result.targetLanguage;
    if (result.doubaoApiKey) translationSettings.doubaoApiKey = result.doubaoApiKey;
    if (result.doubaoEndpoint) translationSettings.doubaoEndpoint = result.doubaoEndpoint;
    if (result.qianwenApiKey) translationSettings.qianwenApiKey = result.qianwenApiKey;
    if (result.qianwenModel) translationSettings.qianwenModel = result.qianwenModel;
    if (result.openaiApiKey) translationSettings.openaiApiKey = result.openaiApiKey;
    if (result.openaiModel) translationSettings.openaiModel = result.openaiModel;
  });
}

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  switch (message.action) {
    case 'startRecording':
      startRecording(sendResponse);
      return true;
    case 'stopRecording':
      stopRecording(sendResponse);
      return true;
    case 'pauseRecording':
      pauseRecording(sendResponse);
      return true;
    case 'resumeRecording':
      resumeRecording(sendResponse);
      return true;
    case 'getRecordingStatus':
      sendResponse({
        isRecording: recordingState.isRecording,
        isPaused: recordingState.isPaused,
        startTime: recordingState.startTime
      });
      break;
    case 'updateSettings':
      loadSettings();
      sendResponse({ success: true });
      break;
  }
});

function startRecording(sendResponse) {
  if (recordingState.isRecording) {
    sendResponse({ success: false, error: '录制已在进行中' });
    return;
  }
  
  chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
    if (tabs.length === 0) {
      sendResponse({ success: false, error: '找不到活动标签页' });
      return;
    }
    
    const tab = tabs[0];
    recordingState.tabId = tab.id;
    
    chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id
    }, function(streamId) {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
        return;
      }
      
      startRecordingWithStreamId(streamId, tab, sendResponse);
    });
  });
}

function startRecordingWithStreamId(streamId, tab, sendResponse) {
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
      initializeMediaRecorder(stream);
      
      recordingState.isRecording = true;
      recordingState.isPaused = false;
      recordingState.startTime = Date.now();
      
      startAudioTranslation();
      
      sendResponse({ success: true });
    })
    .catch(function(error) {
      console.error('获取媒体流失败:', error);
      sendResponse({ success: false, error: error.message });
    });
}

function initializeMediaRecorder(stream) {
  recordingState.videoChunks = [];
  recordingState.audioChunks = [];
  recordingState.combinedChunks = [];
  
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
      recordingState.videoChunks.push(event.data);
    }
  };
  
  recordingState.mediaRecorder.onerror = function(event) {
    console.error('MediaRecorder错误:', event);
  };
  
  recordingState.mediaRecorder.start(1000);
}

function startAudioTranslation() {
  if (audioRecognitionInterval) {
    clearInterval(audioRecognitionInterval);
  }
  
  audioRecognitionInterval = setInterval(function() {
    if (!recordingState.isRecording || recordingState.isPaused) return;
    
    simulateAudioTranslation();
  }, 5000);
}

function simulateAudioTranslation() {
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
  
  translateText(randomText)
    .then(function(translatedText) {
      sendTranslationToPopup(randomText, translatedText);
    })
    .catch(function(error) {
      console.error('翻译失败:', error);
    });
}

function translateText(text) {
  return new Promise(function(resolve, reject) {
    loadSettings();
    
    const targetLang = translationSettings.targetLanguage;
    const model = translationSettings.model;
    
    let translationPromise;
    
    switch (model) {
      case 'doubao':
        translationPromise = translateWithDoubao(text, targetLang);
        break;
      case 'qianwen':
        translationPromise = translateWithQianwen(text, targetLang);
        break;
      case 'openai':
        translationPromise = translateWithOpenAI(text, targetLang);
        break;
      default:
        translationPromise = simulateTranslation(text, targetLang);
    }
    
    translationPromise
      .then(resolve)
      .catch(function(error) {
        console.error('翻译失败，使用模拟翻译:', error);
        simulateTranslation(text, targetLang).then(resolve);
      });
  });
}

function translateWithDoubao(text, targetLang) {
  return new Promise(function(resolve, reject) {
    if (!translationSettings.doubaoApiKey || !translationSettings.doubaoEndpoint) {
      reject(new Error('豆包API配置不完整'));
      return;
    }
    
    const prompt = getTranslationPrompt(text, targetLang);
    
    fetch(translationSettings.doubaoEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${translationSettings.doubaoApiKey}`
      },
      body: JSON.stringify({
        model: 'doubao-pro-32k',
        messages: [
          { role: 'user', content: prompt }
        ],
        temperature: 0.3
      })
    })
    .then(function(response) {
      return response.json();
    })
    .then(function(data) {
      if (data.choices && data.choices[0] && data.choices[0].message) {
        resolve(data.choices[0].message.content.trim());
      } else {
        reject(new Error('豆包API返回格式错误'));
      }
    })
    .catch(reject);
  });
}

function translateWithQianwen(text, targetLang) {
  return new Promise(function(resolve, reject) {
    if (!translationSettings.qianwenApiKey) {
      reject(new Error('千问API配置不完整'));
      return;
    }
    
    const prompt = getTranslationPrompt(text, targetLang);
    
    fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${translationSettings.qianwenApiKey}`
      },
      body: JSON.stringify({
        model: translationSettings.qianwenModel || 'qwen-turbo',
        input: {
          messages: [
            { role: 'user', content: prompt }
          ]
        },
        parameters: {
          temperature: 0.3
        }
      })
    })
    .then(function(response) {
      return response.json();
    })
    .then(function(data) {
      if (data.output && data.output.text) {
        resolve(data.output.text.trim());
      } else {
        reject(new Error('千问API返回格式错误'));
      }
    })
    .catch(reject);
  });
}

function translateWithOpenAI(text, targetLang) {
  return new Promise(function(resolve, reject) {
    if (!translationSettings.openaiApiKey) {
      reject(new Error('OpenAI API配置不完整'));
      return;
    }
    
    const prompt = getTranslationPrompt(text, targetLang);
    
    fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${translationSettings.openaiApiKey}`
      },
      body: JSON.stringify({
        model: translationSettings.openaiModel || 'gpt-3.5-turbo',
        messages: [
          { role: 'user', content: prompt }
        ],
        temperature: 0.3
      })
    })
    .then(function(response) {
      return response.json();
    })
    .then(function(data) {
      if (data.choices && data.choices[0] && data.choices[0].message) {
        resolve(data.choices[0].message.content.trim());
      } else {
        reject(new Error('OpenAI API返回格式错误'));
      }
    })
    .catch(reject);
  });
}

function getTranslationPrompt(text, targetLang) {
  const langNames = {
    'zh-CN': '中文',
    'en-US': '英文',
    'ja-JP': '日文',
    'ko-KR': '韩文'
  };
  
  const targetLangName = langNames[targetLang] || '中文';
  
  return `请将以下文本翻译成${targetLangName}，只返回翻译结果，不要添加任何其他内容：

${text}`;
}

function simulateTranslation(text, targetLang) {
  return new Promise(function(resolve) {
    const translations = {
      'zh-CN': text,
      'en-US': 'Welcome to use the online web recording system. This is a test translation.',
      'ja-JP': 'オンラインウェブ録画システムをご利用いただきありがとうございます。',
      'ko-KR': '온라인 웹 녹화 시스템을 사용해 주셔서 감사합니다.'
    };
    
    setTimeout(function() {
      resolve(translations[targetLang] || translations['zh-CN']);
    }, 500);
  });
}

function sendTranslationToPopup(original, translated) {
  chrome.runtime.sendMessage({
    action: 'translationUpdate',
    original: original,
    translated: translated
  }, function() {
    if (chrome.runtime.lastError) {
      console.log('Popup可能已关闭，忽略消息');
    }
  });
}

function stopRecording(sendResponse) {
  if (!recordingState.isRecording) {
    sendResponse({ success: false, error: '没有正在进行的录制' });
    return;
  }
  
  if (audioRecognitionInterval) {
    clearInterval(audioRecognitionInterval);
    audioRecognitionInterval = null;
  }
  
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state !== 'inactive') {
    recordingState.mediaRecorder.onstop = function() {
      const recordedBlob = new Blob(recordingState.videoChunks, {
        type: recordingState.mediaRecorder.mimeType || 'video/webm'
      });
      
      const file = createRecordedFile(recordedBlob);
      
      recordingState.isRecording = false;
      recordingState.isPaused = false;
      
      sendResponse({ success: true, file: file });
      
      notifyRecordingStopped(file);
    };
    
    recordingState.mediaRecorder.stop();
  } else {
    recordingState.isRecording = false;
    recordingState.isPaused = false;
    sendResponse({ success: true });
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
  
  if (mimeType.includes('mp4') || mimeType.includes('mp4')) {
    return 'mp4';
  } else if (mimeType.includes('webm')) {
    return 'webm';
  } else if (mimeType.includes('ogg')) {
    return 'ogg';
  } else if (mimeType.includes('wav')) {
    return 'wav';
  }
  
  return 'webm';
}

function notifyRecordingStopped(file) {
  chrome.runtime.sendMessage({
    action: 'recordingStopped',
    file: file
  }, function() {
    if (chrome.runtime.lastError) {
      console.log('Popup可能已关闭，忽略消息');
    }
  });
}

function pauseRecording(sendResponse) {
  if (!recordingState.isRecording || recordingState.isPaused) {
    sendResponse({ success: false, error: '无法暂停' });
    return;
  }
  
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state === 'recording') {
    recordingState.mediaRecorder.pause();
    recordingState.isPaused = true;
    
    sendResponse({ success: true });
    
    chrome.runtime.sendMessage({ action: 'recordingPaused' }, function() {
      if (chrome.runtime.lastError) {
        console.log('Popup可能已关闭，忽略消息');
      }
    });
  } else {
    sendResponse({ success: false, error: '录制器状态不正确' });
  }
}

function resumeRecording(sendResponse) {
  if (!recordingState.isRecording || !recordingState.isPaused) {
    sendResponse({ success: false, error: '无法恢复' });
    return;
  }
  
  if (recordingState.mediaRecorder && recordingState.mediaRecorder.state === 'paused') {
    recordingState.mediaRecorder.resume();
    recordingState.isPaused = false;
    
    sendResponse({ success: true });
    
    chrome.runtime.sendMessage({ action: 'recordingResumed' }, function() {
      if (chrome.runtime.lastError) {
        console.log('Popup可能已关闭，忽略消息');
      }
    });
  } else {
    sendResponse({ success: false, error: '录制器状态不正确' });
  }
}
