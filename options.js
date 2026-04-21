document.addEventListener('DOMContentLoaded', function() {
  initOptionsPage();
});

function initOptionsPage() {
  loadSettings();
  initTabs();
  bindEvents();
}

function initTabs() {
  const tabs = document.querySelectorAll('.tab');
  
  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() {
      switchTab(this.dataset.tab);
    });
  });
}

function bindEvents() {
  document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
  document.getElementById('resetSettingsBtn').addEventListener('click', resetSettings);
  document.getElementById('testDoubaoBtn').addEventListener('click', testDoubaoApi);
  document.getElementById('testQianwenBtn').addEventListener('click', testQianwenApi);
  document.getElementById('testOpenaiBtn').addEventListener('click', testOpenAIApi);
}

function switchTab(tabName) {
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');
  
  tabs.forEach(function(tab) {
    tab.classList.remove('active');
    if (tab.dataset.tab === tabName) {
      tab.classList.add('active');
    }
  });
  
  tabContents.forEach(function(content) {
    content.classList.remove('active');
    if (content.id === tabName + '-tab') {
      content.classList.add('active');
    }
  });
}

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
    if (result.translationModel) {
      document.getElementById('defaultModel').value = result.translationModel;
    }
    
    if (result.targetLanguage) {
      document.getElementById('defaultLanguage').value = result.targetLanguage;
    }
    
    if (result.doubaoApiKey) {
      document.getElementById('doubaoApiKey').value = result.doubaoApiKey;
    }
    
    if (result.doubaoEndpoint) {
      document.getElementById('doubaoEndpoint').value = result.doubaoEndpoint;
    }
    
    if (result.doubaoModel) {
      document.getElementById('doubaoModel').value = result.doubaoModel;
    }
    
    if (result.qianwenApiKey) {
      document.getElementById('qianwenApiKey').value = result.qianwenApiKey;
    }
    
    if (result.qianwenModel) {
      document.getElementById('qianwenModel').value = result.qianwenModel;
    }
    
    if (result.openaiApiKey) {
      document.getElementById('openaiApiKey').value = result.openaiApiKey;
    }
    
    if (result.openaiModel) {
      document.getElementById('openaiModel').value = result.openaiModel;
    }
    
    if (result.openaiBaseUrl) {
      document.getElementById('openaiBaseUrl').value = result.openaiBaseUrl;
    }
  });
}

function saveSettings() {
  const settings = {
    translationModel: document.getElementById('defaultModel').value,
    targetLanguage: document.getElementById('defaultLanguage').value,
    doubaoApiKey: document.getElementById('doubaoApiKey').value,
    doubaoEndpoint: document.getElementById('doubaoEndpoint').value,
    doubaoModel: document.getElementById('doubaoModel').value,
    qianwenApiKey: document.getElementById('qianwenApiKey').value,
    qianwenModel: document.getElementById('qianwenModel').value,
    openaiApiKey: document.getElementById('openaiApiKey').value,
    openaiModel: document.getElementById('openaiModel').value,
    openaiBaseUrl: document.getElementById('openaiBaseUrl').value
  };
  
  chrome.storage.local.set(settings, function() {
    if (chrome.runtime.lastError) {
      showMessage('error', '保存失败: ' + chrome.runtime.lastError.message);
    } else {
      try {
        chrome.runtime.sendMessage({ action: 'updateSettings' });
      } catch (e) {
        console.log('通知background失败:', e);
      }
      showMessage('success', '配置已保存成功！');
    }
  });
}

function resetSettings() {
  if (confirm('确定要重置所有设置吗？')) {
    chrome.storage.local.clear(function() {
      if (chrome.runtime.lastError) {
        showMessage('error', '重置失败: ' + chrome.runtime.lastError.message);
      } else {
        document.getElementById('defaultModel').value = 'doubao';
        document.getElementById('defaultLanguage').value = 'zh-CN';
        document.getElementById('doubaoApiKey').value = '';
        document.getElementById('doubaoEndpoint').value = '';
        document.getElementById('doubaoModel').value = 'doubao-pro-32k';
        document.getElementById('qianwenApiKey').value = '';
        document.getElementById('qianwenModel').value = 'qwen-turbo';
        document.getElementById('openaiApiKey').value = '';
        document.getElementById('openaiModel').value = 'gpt-3.5-turbo';
        document.getElementById('openaiBaseUrl').value = '';
        
        try {
          chrome.runtime.sendMessage({ action: 'updateSettings' });
        } catch (e) {
          console.log('通知background失败:', e);
        }
        showMessage('success', '设置已重置为默认值！');
      }
    });
  }
}

function showMessage(type, message) {
  const successMessage = document.getElementById('successMessage');
  const errorMessage = document.getElementById('errorMessage');
  
  successMessage.classList.remove('show');
  errorMessage.classList.remove('show');
  
  if (type === 'success') {
    successMessage.textContent = message;
    successMessage.classList.add('show');
    setTimeout(function() {
      successMessage.classList.remove('show');
    }, 3000);
  } else {
    errorMessage.textContent = message;
    errorMessage.classList.add('show');
    setTimeout(function() {
      errorMessage.classList.remove('show');
    }, 3000);
  }
}

function showTestResult(elementId, success, message) {
  const resultElement = document.getElementById(elementId);
  resultElement.className = 'test-result';
  
  if (success) {
    resultElement.classList.add('success');
    resultElement.textContent = '✓ ' + message;
  } else {
    resultElement.classList.add('error');
    resultElement.textContent = '✗ ' + message;
  }
}

async function testDoubaoApi() {
  const apiKey = document.getElementById('doubaoApiKey').value;
  const endpoint = document.getElementById('doubaoEndpoint').value;
  const model = document.getElementById('doubaoModel').value;
  
  if (!apiKey || !endpoint) {
    showTestResult('doubaoTestResult', false, '请先填写API Key和Endpoint');
    return;
  }
  
  showTestResult('doubaoTestResult', true, '正在测试连接...');
  
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'user', content: '你好，请回复"连接成功"' }
        ],
        max_tokens: 50
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      if (data.choices && data.choices[0] && data.choices[0].message) {
        showTestResult('doubaoTestResult', true, '连接成功！API配置正确。');
      } else {
        showTestResult('doubaoTestResult', false, 'API返回格式不正确，请检查Endpoint是否正确。');
      }
    } else {
      const errorText = await response.text();
      showTestResult('doubaoTestResult', false, `连接失败: ${response.status} - ${errorText}`);
    }
  } catch (error) {
    showTestResult('doubaoTestResult', false, `连接错误: ${error.message}`);
  }
}

async function testQianwenApi() {
  const apiKey = document.getElementById('qianwenApiKey').value;
  const model = document.getElementById('qianwenModel').value;
  
  if (!apiKey) {
    showTestResult('qianwenTestResult', false, '请先填写API Key');
    return;
  }
  
  showTestResult('qianwenTestResult', true, '正在测试连接...');
  
  try {
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        input: {
          messages: [
            { role: 'user', content: '你好，请回复"连接成功"' }
          ]
        },
        parameters: {
          max_tokens: 50
        }
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      if (data.output && data.output.text) {
        showTestResult('qianwenTestResult', true, '连接成功！API配置正确。');
      } else {
        showTestResult('qianwenTestResult', false, 'API返回格式不正确，请检查API Key是否正确。');
      }
    } else {
      const errorText = await response.text();
      showTestResult('qianwenTestResult', false, `连接失败: ${response.status} - ${errorText}`);
    }
  } catch (error) {
    showTestResult('qianwenTestResult', false, `连接错误: ${error.message}`);
  }
}

async function testOpenAIApi() {
  const apiKey = document.getElementById('openaiApiKey').value;
  const model = document.getElementById('openaiModel').value;
  const baseUrl = document.getElementById('openaiBaseUrl').value || 'https://api.openai.com';
  
  if (!apiKey) {
    showTestResult('openaiTestResult', false, '请先填写API Key');
    return;
  }
  
  showTestResult('openaiTestResult', true, '正在测试连接...');
  
  const apiUrl = baseUrl.endsWith('/') ? baseUrl + 'v1/chat/completions' : baseUrl + '/v1/chat/completions';
  
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'user', content: 'Please reply with "Connection successful"' }
        ],
        max_tokens: 50
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      if (data.choices && data.choices[0] && data.choices[0].message) {
        showTestResult('openaiTestResult', true, '连接成功！API配置正确。');
      } else {
        showTestResult('openaiTestResult', false, 'API返回格式不正确，请检查Base URL是否正确。');
      }
    } else {
      const errorText = await response.text();
      showTestResult('openaiTestResult', false, `连接失败: ${response.status} - ${errorText}`);
    }
  } catch (error) {
    showTestResult('openaiTestResult', false, `连接错误: ${error.message}`);
  }
}
