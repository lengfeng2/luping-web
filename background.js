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

chrome.runtime.onInstalled.addListener(function() {
  loadSettings();
});

function loadSettings() {
  chrome.storage.local.get([
    'translationModel',
    'targetLanguage',
    'doubaoApiKey',
    'doubaoEndpoint',
    'doubaoModel',
    'qianwenApiKey',
    'qianwenModel',
    'openaiApiKey',
    'openaiModel',
    'openaiBaseUrl'
  ], function(result) {
    if (result.translationModel) translationSettings.model = result.translationModel;
    if (result.targetLanguage) translationSettings.targetLanguage = result.targetLanguage;
    if (result.doubaoApiKey) translationSettings.doubaoApiKey = result.doubaoApiKey;
    if (result.doubaoEndpoint) translationSettings.doubaoEndpoint = result.doubaoEndpoint;
    if (result.doubaoModel) translationSettings.doubaoModel = result.doubaoModel;
    if (result.qianwenApiKey) translationSettings.qianwenApiKey = result.qianwenApiKey;
    if (result.qianwenModel) translationSettings.qianwenModel = result.qianwenModel;
    if (result.openaiApiKey) translationSettings.openaiApiKey = result.openaiApiKey;
    if (result.openaiModel) translationSettings.openaiModel = result.openaiModel;
    if (result.openaiBaseUrl) translationSettings.openaiBaseUrl = result.openaiBaseUrl;
  });
}

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  switch (message.action) {
    case 'getRecordingStatus':
      sendResponse({
        isRecording: false,
        isPaused: false,
        startTime: null
      });
      break;
    case 'updateSettings':
      loadSettings();
      sendResponse({ success: true });
      break;
    default:
      sendResponse({ success: false, error: '未知操作' });
  }
});
