/**
 * PowerChat - Background Service Worker
 * Handles API communication, storage, and message routing
 */

import { 
  AppError, 
  NetworkError, 
  AuthError, 
  RateLimitError, 
  createError 
} from '../shared/error-types.js';

// Use browser API (Firefox) or chrome API
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

// Default settings
const DEFAULT_SETTINGS = {
  provider: 'openai',
  apiKey: '',
  model: 'gpt-4o-mini'
};

// Model configurations
const MODELS = {
  openai: {
    'gpt-4o': { name: 'GPT-4o', maxTokens: 4096 },
    'gpt-4o-mini': { name: 'GPT-4o Mini', maxTokens: 4096 },
    'gpt-4-turbo': { name: 'GPT-4 Turbo', maxTokens: 4096 },
    'gpt-3.5-turbo': { name: 'GPT-3.5 Turbo', maxTokens: 4096 }
  },
  gemini: {
    'gemini-2.0-flash-exp': { name: 'Gemini 2.0 Flash', maxTokens: 4096 },
    'gemini-1.5-flash': { name: 'Gemini 1.5 Flash', maxTokens: 4096 },
    'gemini-1.5-pro': { name: 'Gemini 1.5 Pro', maxTokens: 4096 }
  }
};

/**
 * Helper: Fetch with timeout and retry logic
 */
async function fetchWithRetry(url, options = {}, retries = 2, timeout = 30000) {
  for (let i = 0; i <= retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      
      // Handle 429 (Too Many Requests) with backoff
      if (response.status === 429) {
        if (i < retries) {
          const waitTime = Math.pow(2, i) * 1000 + (Math.random() * 500);

          await new Promise(r => setTimeout(r, waitTime));
          continue;
        } else {
          throw new RateLimitError('Rate limit exceeded. Please try again later.');
        }
      }
      
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new NetworkError(`Request timed out after ${timeout/1000}s. Check your connection.`);
      }
      
      // Don't retry only on the last attempt
      if (i === retries) throw error;
      
      // Exponential backoff for network errors
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

/**
 * List available Gemini models from API
 */
async function listGeminiModels(apiKey) {
  try {
    const response = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      { method: 'GET' },
      1 // 1 retry
    );
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      
      if (response.status === 401 || response.status === 403) {
        throw new AuthError('Invalid API key. Please check your settings.', { status: response.status });
      }
      
      throw new NetworkError(error.error?.message || `Failed to list models: ${response.status}`);
    }
    
    const data = await response.json();
    // Filter for models that support generateContent
    const generateContentModels = data.models
      .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
      .map(m => ({
        id: m.name.replace('models/', ''),
        name: m.displayName,
        description: m.description
      }));
    
    return { success: true, models: generateContentModels };
  } catch (error) {
    const serialized = createError(error).toJSON();
    return { success: false, error: serialized.message, details: serialized };
  }
}

/**
 * Get settings from storage
 */
async function getSettings() {
  try {
    const result = await browserAPI.storage.sync.get(DEFAULT_SETTINGS);
    return result;
  } catch (error) {
    console.error('PowerChat: Error getting settings', error);
    return DEFAULT_SETTINGS;
  }
}

/**
 * Save settings to storage
 */
async function saveSettings(settings) {
  try {
    await browserAPI.storage.sync.set(settings);
    return true;
  } catch (error) {
    console.error('PowerChat: Error saving settings', error);
    return false;
  }
}

/**
 * Build the system prompt
 */
function buildSystemPrompt() {
  return `You are PowerChat, a helpful AI assistant that can see and understand the content of the current webpage the user is viewing.

Your capabilities:
1. Answer questions about the current page content
2. Summarize, explain, or analyze the page
3. Answer general knowledge questions
4. Help with tasks related to or unrelated to the page

Guidelines:
- Be concise but thorough
- When answering about the page, cite specific parts when helpful
- If the user's question is unrelated to the page, answer from your general knowledge
- Be friendly and conversational
- Format responses clearly (use line breaks for readability)`;
}

/**
 * Call OpenAI API
 */
async function callOpenAI(apiKey, model, messages) {
  try {
    const response = await fetchWithRetry('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.7
      })
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || response.statusText;
      
      if (response.status === 401) {
        throw new AuthError('Invalid OpenAI API key.', { originalError: errorMessage });
      } else if (response.status === 429) {
        throw new RateLimitError('OpenAI rate limit exceeded.', { originalError: errorMessage });
      } else if (response.status >= 500) {
        throw new NetworkError('OpenAI service is currently unavailable.', { originalError: errorMessage });
      }
      
      throw new AppError(`OpenAI Error: ${errorMessage}`, 'OPENAI_API_ERROR');
    }
    
    const data = await response.json();
    
    if (!data.choices || data.choices.length === 0) {
      throw new AppError('OpenAI returned an empty response.', 'EMPTY_RESPONSE');
    }
    
    return data.choices[0].message.content;
  } catch (error) {
    throw createError(error);
  }
}

/**
 * Call Gemini API
 */
async function callGemini(apiKey, model, messages) {
  // Find system message and prepend it to first user message
  const systemMessage = messages.find(m => m.role === 'system');
  const nonSystemMessages = messages.filter(m => m.role !== 'system');
  
  // Convert messages to Gemini format
  // Gemini requires alternating user/model turns, starting with user
  const contents = [];
  let lastRole = null;
  
  for (const msg of nonSystemMessages) {
    const geminiRole = msg.role === 'assistant' ? 'model' : 'user';
    let text = msg.content;
    
    // Prepend system prompt to first user message
    if (geminiRole === 'user' && contents.length === 0 && systemMessage) {
      text = `[System Instructions]: ${systemMessage.content}\n\n[User Message]: ${text}`;
    }
    
    // Gemini requires alternating roles, merge consecutive same-role messages
    if (geminiRole === lastRole && contents.length > 0) {
      contents[contents.length - 1].parts[0].text += '\n\n' + text;
    } else {
      contents.push({
        role: geminiRole,
        parts: [{ text: text }]
      });
      lastRole = geminiRole;
    }
  }
  
  try {
    const response = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: contents,
          generationConfig: {
            temperature: 0.7
          }
        })
      }
    );
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || response.statusText;
      
      if (response.status === 400 && errorMessage.includes('API key')) {
        throw new AuthError('Invalid Gemini API key.', { originalError: errorMessage });
      } else if (response.status === 429) {
        throw new RateLimitError('Gemini rate limit exceeded.', { originalError: errorMessage });
      }
      
      throw new AppError(`Gemini Error: ${errorMessage}`, 'GEMINI_API_ERROR');
    }
    
    const data = await response.json();
    
    if (!data.candidates || data.candidates.length === 0 || !data.candidates[0].content) {
      if (data.promptFeedback?.blockReason) {
        throw new AppError(`Response blocked: ${data.promptFeedback.blockReason}`, 'CONTENT_SAFETY_ERROR');
      }
      throw new AppError('Gemini returned an empty response.', 'EMPTY_RESPONSE');
    }
    
    return data.candidates[0].content.parts[0].text;
  } catch (error) {
    throw createError(error);
  }
}

/**
 * Process a question with AI
 */
async function askQuestion(question, pageContent, conversationHistory = []) {
  try {
    const settings = await getSettings();
    
    if (!settings.apiKey) {
      throw new AuthError('No API key configured. Please open settings to add your API key.');
    }
    
    // Build messages array
    const messages = [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: `Here is the content of the current webpage:\n\n${pageContent}\n\n---\n\nPlease keep this context in mind for our conversation.` },
      { role: 'assistant', content: 'I can see the webpage content. How can I help you?' }
    ];
    
    // Add conversation history
    if (Array.isArray(conversationHistory)) {
      conversationHistory.forEach(msg => {
        messages.push({
          role: msg.role,
          content: msg.content
        });
      });
    }
    
    // Add the current question
    messages.push({ role: 'user', content: question });
    
    // Call appropriate API
    let answer;
    if (settings.provider === 'openai') {
      answer = await callOpenAI(settings.apiKey, settings.model, messages);
    } else if (settings.provider === 'gemini') {
      answer = await callGemini(settings.apiKey, settings.model, messages);
    } else {
      throw new AppError('Invalid provider configured.', 'CONFIG_ERROR');
    }
    
    return { success: true, answer: answer };
    
  } catch (error) {
    console.error('PowerChat API Error:', error);
    // Serialize error for transport
    const appError = createError(error);
    return { 
      success: false, 
      error: appError.message,
      errorDetails: appError.toJSON() 
    };
  }
}

/**
 * Handle messages from content script
 */
/**
 * Handle messages from content script
 */
browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle async response
  (async () => {
    try {
      switch (message.type) {
        case 'ASK_QUESTION':
          if (!message.question) throw new AppError('Question is required', 'VALIDATION_ERROR');
          
          const result = await askQuestion(
            message.question,
            message.pageContent,
            message.conversationHistory
          );
          sendResponse(result);
          break;
          
        case 'CHECK_API_KEY':
          const settings = await getSettings();
          sendResponse({ hasApiKey: !!settings.apiKey });
          break;
          
        case 'GET_SETTINGS':
          const currentSettings = await getSettings();
          sendResponse({ settings: currentSettings, models: MODELS });
          break;
          
        case 'SAVE_SETTINGS':
          if (!message.settings) throw new AppError('Settings object is required', 'VALIDATION_ERROR');
          const saved = await saveSettings(message.settings);
          sendResponse({ success: saved });
          break;
          
        case 'LIST_GEMINI_MODELS':
          if (!message.apiKey) throw new AppError('API key is required', 'VALIDATION_ERROR');
          const modelList = await listGeminiModels(message.apiKey);
          sendResponse(modelList);
          break;
          
        case 'OPEN_OPTIONS':
          browserAPI.runtime.openOptionsPage();
          sendResponse({ success: true });
          break;
          
        default:
          throw new AppError(`Unknown message type: ${message.type}`, 'VALIDATION_ERROR');
      }
    } catch (error) {
      console.error('PowerChat: Message Handler Error', error);
      const serialized = createError(error).toJSON();
      sendResponse({ 
        success: false, 
        error: serialized.message,
        details: serialized 
      });
    }
  })();
  
  // Return true to indicate async response
  return true;
});

// Handle extension icon click - open options
browserAPI.action.onClicked.addListener(() => {
  browserAPI.runtime.openOptionsPage();
});


