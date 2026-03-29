import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, Wand2, Scissors, LayoutTemplate, Type, 
  Maximize, Expand, UserPlus, Blend, Image as ImageIcon,
  Settings, Download, ChevronRight, Loader2, Play,
  FileJson, BookOpen, Cpu, Globe, Server, Key, Link as LinkIcon, 
  CheckCircle2, RefreshCcw, Trash2, AlignLeft, ImagePlus, Clock, Sparkles,
  Film, PlayCircle, Camera, Clapperboard, Copy, ArrowRight, Video,
  MessageSquarePlus // For prompt optimization icon
} from 'lucide-react';

// --- Gemini API Utility ---
const apiKey = ""; // Runtime provides the key

const callGeminiAPI = async (userPrompt, systemInstruction, isJson = false) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  const payload = {
    contents: [{ parts: [{ text: userPrompt }] }],
    systemInstruction: { parts: [{ text: systemInstruction }] },
  };
  
  if (isJson) {
    payload.generationConfig = { responseMimeType: "application/json" };
  }

  let retries = 0;
  const maxRetries = 5;
  const delays = [1000, 2000, 4000, 8000, 16000];

  while (retries < maxRetries) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const result = await response.json();
      return result.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (error) {
      if (retries === maxRetries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delays[retries]));
      retries++;
    }
  }
};

// Universal API caller that supports different providers
const callUniversalAPI = async (apiConfig, userPrompt, systemInstruction = "", isJson = false, taskType = "text") => {
  const { provider, endpoint, apiKey } = apiConfig;
  const modelName = apiConfig.model || apiConfig.name || 'gpt-4o-mini';

  try {
    if (provider === 'ToAPIs' || provider.includes('OpenAI')) {
      const endpointBase = endpoint.replace(/\/+$/, '');
      const requestBody = {
        model: modelName,
        messages: [
          ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 800
      };

      const request = async (authHeader) => {
        const headers = {
          'Content-Type': 'application/json',
          ...authHeader
        };

        const resp = await fetch(`${endpointBase}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody)
        });

        if (!resp.ok) {
          const text = await resp.text();
          const error = new Error(`API请求失败: ${resp.status} ${text}`);
          error.status = resp.status;
          error.body = text;
          throw error;
        }

        return resp.json();
      };

      // 优先 Bearer 授权
      try {
        const data = await request({ Authorization: `Bearer ${apiKey}` });
        const content = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || JSON.stringify(data);
        return content;
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          // 尝试 Api-Key 头 (ToAPIs 可能使用)
          try {
            const data2 = await request({ 'Api-Key': apiKey });
            const content2 = data2.choices?.[0]?.message?.content || data2.choices?.[0]?.text || JSON.stringify(data2);
            return content2;
          } catch (err2) {
            throw err2;
          }
        }
        throw err;
      }
    } else if (provider === 'ComfyUI') {
      // TODO: ComfyUI 具体实现
      throw new Error('ComfyUI API暂不支持直接调用。');
    } else {
      // fallback to Gemini API
      return await callGeminiAPI(userPrompt, systemInstruction, isJson);
    }
  } catch (error) {
    console.error(`callUniversalAPI for ${provider} failed:`, error);
    throw error;
  }
};

// --- Components ---

const SidebarItem = ({ icon: Icon, label, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all text-sm font-medium ${
      isActive 
        ? 'bg-[#eef2ff] text-indigo-600 shadow-sm' 
        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
    }`}
  >
    <Icon className={`w-5 h-5 ${isActive ? 'text-indigo-600' : 'text-gray-500'}`} />
    <span>{label}</span>
  </button>
);

const SectionTitle = ({ title, description }) => (
  <div className="mb-6">
    <h2 className="text-2xl font-bold text-gray-800 tracking-tight">{title}</h2>
    {description && <p className="text-gray-500 mt-1 text-sm">{description}</p>}
  </div>
);

// --- Main App ---

export default function EcomAIStudio() {
  const [activeTab, setActiveTab] = useState('video-prompt-gen'); // 默认打开新功能
  
  // ================= STATES =================

  // 1. States for Image Gen Tool
  const [promptText, setPromptText] = useState("帮我随机改为其他的展示方式、拍摄角度。要求：可整齐折叠摆放，也可以卷折。场景为：（纯白背景，极简排版，一个白色长方体置物台，棚拍均匀漫射光，光线明亮干净、阴影柔和，氛围清新简约，可以新生成一些彩色小毛球、冰淇淋造型小物件点缀，视觉纯净舒适，物件搭配层次简洁，光感柔和治愈。），有一束斜射光线，光感明亮洁净，阴影对比强烈，色调清新。额外要求：袜子与新生成的元素可以些许的叠加交错关系，使得画面更加协调，产品主体需严格参照图1的产品所有的信息，不可以改变。整体风格干净简约，光线柔和明亮，商业摄影大片的风格。");
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState(false);
  const [repeatCount, setRepeatCount] = useState(1);
  const [model, setModel] = useState("Banana Pro (nano-banana-2)");
  const [rotateModel, setRotateModel] = useState("不旋转 (保持正面)");
  const [aspectRatio, setAspectRatio] = useState("3:4 纵向");
  const [resolution, setResolution] = useState("2K 高清");
  const [tasks, setTasks] = useState([
    { id: 'T-8891', status: 'completed', image: 'https://images.unsplash.com/photo-1584735175315-9d5df23860e6?w=100&q=80', prompt: '[Banana Pro | 正面] 图1是4双儿童的袜子...', time: '10:42:15' },
    { id: 'T-8890', status: 'completed', image: 'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?w=100&q=80', prompt: '[即梦 5.0 | 侧面] 图1是4双儿童的袜子...', time: '10:41:02' },
  ]);
  const [queueStats, setQueueStats] = useState({ queued: 0, processing: 0 });

  // 2. States for Standardized Tools
  const [toolState, setToolState] = useState({ isProcessing: false, uploadedImage: null, results: [] });
  const [videoModelSelection, setVideoModelSelection] = useState('kling3');
  const [buyerShowMode, setBuyerShowMode] = useState('model');

  // 3. States for Prompt Reverse
  const [isReversing, setIsReversing] = useState(false);
  const [reverseImages, setReverseImages] = useState([]); 
  const [reverseRequirements, setReverseRequirements] = useState("");
  
  // Model Selection States for all features
  const [selectedModels, setSelectedModels] = useState({
    'video-prompt-gen': 'api-1', // Default to first API
    'image-gen-tool': 'api-1',
    'model-gen': 'api-1',
    'scene-gen': 'api-1',
    'buyer-show-gen': 'api-1',
    'video-gen': 'api-1',
    'detail-page': 'api-1',
    'matting': 'api-1',
    'remove-text': 'api-1',
    'image-retouch': 'api-1',
    'upscale': 'api-1',
    'outpaint': 'api-1',
    'blend': 'api-1',
    'prompt-reverse': 'api-1'
  });
  
  // API Management States
  const [apiForm, setApiForm] = useState({
    provider: 'ComfyUI 本地/云端节点',
    name: '',
    model: '',
    endpoint: '',
    apiKey: ''
  });
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [editingApi, setEditingApi] = useState(null);
  const [promptData, setPromptData] = useState(null);

  // 4. States for Video Storyboard Prompt Gen
  const [videoPromptMode, setVideoPromptMode] = useState('auto'); 
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [storyboardData, setStoryboardData] = useState(null);
  const [storyboardProductImage, setStoryboardProductImage] = useState(null);
  
  // New Gemini Inputs for Video Storyboard
  const [storyboardProductParams, setStoryboardProductParams] = useState("");
  const [storyboardPlatform, setStoryboardPlatform] = useState("带货口播类 (强调卖点、转化引导)");
  const [storyboardVibe, setStoryboardVibe] = useState("");

  // 5. States for API Settings
  const [configuredApis, setConfiguredApis] = useState([]);

  // File upload refs
  const fileInputRef = useRef(null);
  const reverseFileInputRef = useRef(null);
  const storyboardFileInputRef = useRef(null);

  // ================= HELPER FUNCTIONS =================
  const getCurrentApiConfig = (tabId) => {
    const selectedApiId = selectedModels[tabId] || 'api-1';
    return configuredApis.find(api => api.id === selectedApiId) || configuredApis[0];
  };

  // ================= EFFECTS =================
  useEffect(() => {
    setToolState({ isProcessing: false, uploadedImage: null, results: [] });
  }, [activeTab]);

  // Load API configurations and model selections from localStorage
  useEffect(() => {
    const savedApis = localStorage.getItem('ecomAiStudio_apis');
    const savedModels = localStorage.getItem('ecomAiStudio_selectedModels');
    
    if (savedApis) {
      try {
        setConfiguredApis(JSON.parse(savedApis));
      } catch (error) {
        console.error('Failed to load API configurations:', error);
        // Load default configurations if parsing fails
        setConfiguredApis([
          { id: 'api-1', provider: 'ComfyUI', name: '本地 ComfyUI API', endpoint: 'http://127.0.0.1:8188', status: 'connected', latency: '12ms' },
          { id: 'api-2', provider: 'Banana', name: 'Banana Pro (nano-banana-2)', endpoint: 'https://api.banana.dev', status: 'connected', latency: '145ms' },
          { id: 'api-3', provider: 'Jimeng', name: '即梦 5.0 (Jimeng)', endpoint: 'https://api.jimeng.com/v1', status: 'connected', latency: '89ms' },
          { id: 'api-4', provider: 'OpenAI', name: 'GPT (DALL-E 3)', endpoint: 'https://api.openai.com/v1', status: 'error', latency: '--' },
          { id: 'api-5', provider: 'ToAPIs', name: 'ToAPIs (OpenAI兼容)', endpoint: 'https://toapis.com/v1', apiKey: 'sk-mNoEAs7XJxuQ9ezAqGOojknwJQI3Qwrq3pOMsS8wo6aXZEGm', status: 'connected', latency: '89ms' },
        ]);
      }
    } else {
      // Load default configurations
      setConfiguredApis([
        { id: 'api-1', provider: 'ComfyUI', name: '本地 ComfyUI API', endpoint: 'http://127.0.0.1:8188', status: 'connected', latency: '12ms' },
        { id: 'api-2', provider: 'Banana', name: 'Banana Pro (nano-banana-2)', endpoint: 'https://api.banana.dev', status: 'connected', latency: '145ms' },
        { id: 'api-3', provider: 'Jimeng', name: '即梦 5.0 (Jimeng)', endpoint: 'https://api.jimeng.com/v1', status: 'connected', latency: '89ms' },
        { id: 'api-4', provider: 'OpenAI', name: 'GPT (DALL-E 3)', endpoint: 'https://api.openai.com/v1', status: 'error', latency: '--' },
        { id: 'api-5', provider: 'ToAPIs', name: 'ToAPIs (OpenAI兼容)', endpoint: 'https://toapis.com/v1', apiKey: 'sk-mNoEAs7XJxuQ9ezAqGOojknwJQI3Qwrq3pOMsS8wo6aXZEGm', status: 'connected', latency: '89ms' },
      ]);
    }

    if (savedModels) {
      try {
        setSelectedModels(JSON.parse(savedModels));
      } catch (error) {
        console.error('Failed to load model selections:', error);
      }
    }
  }, []);

  // Save API configurations and model selections to localStorage whenever they change
  useEffect(() => {
    if (configuredApis.length > 0) {
      localStorage.setItem('ecomAiStudio_apis', JSON.stringify(configuredApis));
    }
  }, [configuredApis]);

  useEffect(() => {
    localStorage.setItem('ecomAiStudio_selectedModels', JSON.stringify(selectedModels));
  }, [selectedModels]);

  // ================= HANDLERS =================
  
  // File Upload Handlers
  const handleFileUpload = (event, setter, maxSize = 10 * 1024 * 1024) => {
    const file = event.target.files[0];
    if (!file) return;
    
    // Check file type
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }
    
    // Check file size (max 10MB)
    if (file.size > maxSize) {
      alert('文件大小不能超过10MB');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
      setter(e.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleReverseFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }
    
    if (file.size > 10 * 1024 * 1024) {
      alert('文件大小不能超过10MB');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
      if (reverseImages.length >= 4) {
        alert("最多支持上传4张图片进行特征融合反推");
        return;
      }
      setReverseImages([...reverseImages, e.target.result]);
    };
    reader.readAsDataURL(file);
  };

  const triggerFileInput = (ref) => {
    ref.current?.click();
  };
  
  // Gemini Feature: Optimize Prompt
  const handleOptimizePrompt = async () => {
    if (!promptText.trim()) return alert("请先输入基础提示词");
    setIsOptimizingPrompt(true);
    try {
      const systemInstruction = "你是一个专业的AI电商绘画提示词工程师。请将用户输入的简单描述或中文描述，扩写为适合 Stable Diffusion 或 Midjourney 的高质量、细节丰富的英文为主的提示词（可以带少量中文注释）。重点补充：光影细节（如 studio lighting, soft shadows）、材质细节、相机参数（如 85mm lens, 8k resolution, highly detailed）、画面氛围。直接返回优化后的文本，不需要任何解释。";
      const currentApi = getCurrentApiConfig('image-gen-tool');
      const optimized = await callUniversalAPI(currentApi, promptText, systemInstruction, false);
      if (optimized) setPromptText(optimized);
    } catch (error) {
      console.error("优化提示词失败:", error);
      alert("提示词优化失败，请检查网络或稍后重试。");
    } finally {
      setIsOptimizingPrompt(false);
    }
  };

  const handleSubmitTask = () => {
    if (!promptText.trim()) return alert("请输入提示词");
    const newTasks = [];
    const rotateTag = rotateModel.split(" ")[0];
    const modelTag = model.split(" ")[0] === "Banana" ? "Banana Pro" : model.split(" ")[0];

    for (let i = 0; i < repeatCount; i++) {
      const isProcessing = tasks.filter(t => t.status === 'processing').length + i < 3; 
      newTasks.push({
        id: `T-${Math.floor(Math.random() * 10000)}`,
        status: isProcessing ? 'processing' : 'queued',
        image: null,
        prompt: `[${modelTag} | ${rotateTag}] ${promptText.substring(0, 15)}...`,
        time: new Date().toLocaleTimeString('en-US', { hour12: false })
      });
    }
    setTasks(prev => [...newTasks, ...prev]);
  };

  const handleGenericToolGenerate = () => {
    if (!toolState.uploadedImage) return alert("请先上传源图片/素材");
    setToolState(prev => ({ ...prev, isProcessing: true }));
    // 实际处理逻辑将在后续实现，这里暂时显示处理状态
    setTimeout(() => {
      setToolState(prev => ({ ...prev, isProcessing: false, results: [] }));
      alert("处理完成！（演示功能，实际结果将在后续版本中实现）");
    }, 2500);
  };

  const handleReversePrompt = async () => {
    if (reverseImages.length === 0) return alert("请先上传至少一张参考图");
    setIsReversing(true);

    const visualList = reverseImages.map((img, index) => `图片${index + 1}`).join("，");
    const requirementsText = reverseRequirements.trim() ? `\n【用户特别要求】：${reverseRequirements}` : '';

    const systemInstruction = `你是图片反推专家。请根据以下参考图像特征和用户要求，生成结构化反向提示词（正向及负向）以及 JSON Payload。
    返回格式必须是 JSON：{"positive_en":"...","positive_zh_1":"...","positive_zh_2":"...","negative":"...","jsonPayload":{...}}`;

    const userPrompt = `参考图像：${visualList}\n${requirementsText}\n请输出结果，不要 markdown。`;

    try {
      const currentApi = getCurrentApiConfig('prompt-reverse');
      const responseText = await callUniversalAPI(currentApi, userPrompt, systemInstruction, true);

      let parsed = null;
      if (typeof responseText === 'string') {
        try {
          parsed = JSON.parse(responseText);
        } catch (e) {
          console.warn('反推结果不是标准 JSON，尝试作为文本返回:', e);
          parsed = {
            positive_en: responseText,
            positive_zh_1: responseText,
            positive_zh_2: responseText,
            negative: '',
            jsonPayload: { raw: responseText }
          };
        }
      } else {
        parsed = responseText;
      }

      setPromptData(parsed);
      alert(`反推完成！已考虑您的特别要求：${reverseRequirements || '无'}`);
    } catch (error) {
      console.error('反推提示词失败:', error);
      alert('反推失败，请检查 API 连接或稍后重试。');
    } finally {
      setIsReversing(false);
    }
  };

  const handleAddReverseImage = () => {
    triggerFileInput(reverseFileInputRef);
  };

  const handleRemoveReverseImage = (idx) => {
    setReverseImages(reverseImages.filter((_, i) => i !== idx));
  };

  // API Management Functions
  const handleApiFormChange = (field, value) => {
    setApiForm(prev => ({ ...prev, [field]: value }));
  };

  const handleTestConnection = async () => {
    if (!apiForm.endpoint || !apiForm.apiKey) {
      alert("请填写完整的接口地址和API Key");
      return;
    }

    setIsTestingConnection(true);
    const endpoint = apiForm.endpoint.replace(/\/+$/, '');
    const testModel = apiForm.model || apiForm.name || 'gpt-4o-mini';

    console.log('🔍 开始测试API连接...');
    console.log('📍 Endpoint:', endpoint);
    console.log('🎯 Model:', testModel);
    console.log('🔑 ApiKey:', apiForm.apiKey.substring(0, 10) + '...');

    try {
      const url = `${endpoint}/chat/completions`;
      console.log('📤 请求URL:', url);

      const payload = {
        model: testModel,
        messages: [{ role: 'user', content: '测试连接，请返回一句“连接成功”' }],
        max_tokens: 20
      };

      console.log('📦 请求体:', payload);

      const requestWith = async (authHeader) => {
        console.log('🚀 尝试授权方式:', Object.keys(authHeader));
        const r = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeader
          },
          body: JSON.stringify(payload)
        });
        console.log('📨 响应状态:', r.status, r.statusText);

        if (!r.ok) {
          const errText = await r.text();
          console.error('❌ 响应体:', errText);
          const e = new Error(`状态 ${r.status}: ${errText}`);
          e.status = r.status;
          throw e;
        }
        return r.json();
      };

      let data;
      try {
        console.log('📋 尝试方式 1: Authorization Bearer');
        data = await requestWith({ Authorization: `Bearer ${apiForm.apiKey}` });
      } catch (err) {
        console.warn('⚠️ Bearer失败，尝试Api-Key方式', err);
        if (err.status === 401 || err.status === 403) {
          console.log('📋 尝试方式 2: Api-Key 头');
          data = await requestWith({ 'Api-Key': apiForm.apiKey });
        } else {
          throw err;
        }
      }

      if (!data.choices || !data.choices.length) throw new Error('没有返回choices');
      console.log('✅ 连接成功！响应:', data);
      alert('连接测试成功！可用模型: ' + testModel);
    } catch (error) {
      console.error('🚨 测试连接完全失败:', error);
      if (error.message) console.error('错误信息:', error.message);
      if (error.body) console.error('错误响应体:', error.body);
      alert('连接测试失败，请检查配置或Token。详细信息请打开控制台。');
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSaveApi = () => {
    if (!apiForm.name || !apiForm.endpoint || !apiForm.apiKey) {
      alert("请填写所有必填字段");
      return;
    }

    const newApi = {
      id: editingApi ? editingApi.id : Date.now().toString(),
      provider: apiForm.provider,
      name: apiForm.name,
      model: apiForm.model || apiForm.name,
    };

    if (editingApi) {
      setConfiguredApis(prev => prev.map(api => api.id === editingApi.id ? newApi : api));
      setEditingApi(null);
    } else {
      setConfiguredApis(prev => [...prev, newApi]);
    }

    // 重置表单
    setApiForm({
      provider: 'ComfyUI 本地/云端节点',
      name: '',
      model: '',
      endpoint: '',
      apiKey: ''
    });
    
    alert(editingApi ? "API配置已更新" : "新API已成功接入");
  };

  const handleEditApi = (api) => {
    setEditingApi(api);
    setApiForm({
      provider: api.provider,
      name: api.name,
      endpoint: api.endpoint,
      apiKey: api.apiKey
    });
  };

  const handleDeleteApi = (apiId) => {
    if (confirm("确定要移除这个API接口吗？")) {
      setConfiguredApis(prev => prev.filter(api => api.id !== apiId));
    }
  };

  // Gemini Feature: Video Storyboard Generator
  const handleGenerateStoryboard = async () => {
    if (!storyboardProductImage && videoPromptMode === 'auto') return alert("请先上传产品图以提取主体特征");
    if (!storyboardProductParams.trim()) return alert("请输入产品基本参数，这对于AI构思分镜非常重要");

    setIsGeneratingStoryboard(true);
    try {
      const systemInstruction = `你是一个专业的电商短视频带货导演。你需要根据用户提供的产品参数和视频风格要求，生成一个包含3个分镜的短视频脚本。这三个分镜通常是：1.黄金三秒(Hook吸引注意), 2.痛点/细节展示(Detail展示卖点), 3.上身效果/促单(Action引导转化)。必须严格返回如下格式的JSON数组，每个元素包含：id(数字), time(字符串如"0s - 3s"), sceneType(场景类型名称), visualPrompt(用于输入给AI视频生成大模型的精细英文画面视觉提示词), camera(运镜说明), voiceover(中文配音/口播文案)。不要输出任何 Markdown 标记或多余字符，只输出 JSON 数组本身。`;
      
      const userPrompt = `【产品参数】：${storyboardProductParams}\n【视频要求/平台风格】：${storyboardPlatform}\n【附加氛围要求】：${storyboardVibe || "无"}`;

      const currentApi = getCurrentApiConfig('video-prompt-gen');
      const responseText = await callUniversalAPI(currentApi, userPrompt, systemInstruction, true);
      const data = JSON.parse(responseText);
      setStoryboardData(data);
    } catch (error) {
      console.error("生成视频分镜失败:", error);
      alert("大模型推演分镜失败，请检查网络或稍后再试。");
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  // ================= DATA CONFIGURATIONS =================
  const menuGroups = [
    {
      title: "提示词工程",
      items: [
        { id: 'prompt-reverse', label: '图片反推', icon: FileJson, desc: '上传竞品图反推正反向提示词与JSON工作流参数' },
        { id: 'video-prompt-gen', label: '视频分镜生成', icon: Clapperboard, desc: '根据白底图与需求自动生成达人带货视频分镜脚本，支持参考视频反推' },
      ]
    },
    {
      title: "核心生成",
      items: [
        { id: 'image-gen-tool', label: '高并发生图', icon: ImagePlus, desc: '排队与管理大批量并发生成任务' },
        { id: 'model-gen', label: 'AI 模特上身', icon: UserPlus, desc: '将白底图一键真实穿戴到AI模特身上' },
        { id: 'scene-gen', label: '场景创意图', icon: Wand2, desc: '为白底产品生成各种高级感背景氛围' },
        { id: 'buyer-show-gen', label: '买家秀生成', icon: Camera, desc: '裂变同模特同款服饰的多视角、多场景种草图' },
        { id: 'video-gen', label: '视频生成', icon: Film, desc: '生成达人带货视频与小红书买家秀动态视频' },
        { id: 'detail-page', label: '详情页生成', icon: LayoutTemplate, desc: '多图智能排版，一键生成商品详情长图' },
      ]
    },
    {
      title: "智能编辑 (图像处理)",
      items: [
        { id: 'matting', label: '批量抠图', icon: Scissors, desc: '精准识别内衣蕾丝边缘，批量去除背景' },
        { id: 'remove-text', label: '移除文案', icon: Type, desc: '智能擦除原图水印、标签、商品文字' },
        { id: 'image-retouch', label: '图片精修', icon: Sparkles, desc: '支持单张与批量，AI 自动进行肤质优化、细节增强与商业调色' },
        { id: 'upscale', label: '高清放大', icon: Maximize, desc: '无损放大图片尺寸，增强材质纹理细节' },
        { id: 'outpaint', label: '智能扩图', icon: Expand, desc: 'AI自动补全画面外围边缘，适配不同画幅比例' },
        { id: 'blend', label: '产品溶图', icon: Blend, desc: '将抠图后的产品自然融入真实的拍摄场景中' },
      ]
    },
    {
      title: "系统集成",
      items: [
        { id: 'api-settings', label: '工作流配置', icon: Cpu, desc: '配置底层图像引擎接口与 ComfyUI 节点参数' },
      ]
    }
  ];

  const currentItem = menuGroups.flatMap(g => g.items).find(i => i.id === activeTab);

  // Configuration map for all standard tools (Fully Restored)
  const standardToolsConfig = {
    'buyer-show-gen': {
      uploadTitle: "1. 上传已有模特图",
      uploadPlaceholder: "上传需要延展不同视角的原模特图",
      paramsTitle: "2. 买家秀裂变配置",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">生图模式：</label>
            <div className="flex bg-gray-100 p-1 rounded-md mb-3">
              <button
                className={`flex-1 text-sm font-medium py-1.5 rounded transition-all ${buyerShowMode === 'model' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
                onClick={() => setBuyerShowMode('model')}
              >
                基于模特图延展
              </button>
              <button
                className={`flex-1 text-sm font-medium py-1.5 rounded transition-all ${buyerShowMode === 'product' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
                onClick={() => setBuyerShowMode('product')}
              >
                基于白底图反推
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">生成张数：</label>
              <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
                <option>4 张 (拼图推荐)</option>
                <option>3 张 (基础连排)</option>
                <option>6 张 (详情页穿插)</option>
                <option>9 张 (朋友圈/小红书)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">场景变换策略：</label>
              <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
                <option>保持相同场景</option>
                <option>随机不同场景</option>
                <option>室内外多场景混搭</option>
              </select>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">智能运镜与构图引擎：</label>
            <div className="text-xs text-indigo-800 bg-indigo-50/70 border border-indigo-100 p-3 rounded-md leading-relaxed">
              <span className="font-bold flex items-center mb-1"><Sparkles className="w-3 h-3 mr-1" /> AI 调度已就绪</span>
              生成时将严格锁定【模特容貌特征】与【产品布料细节】。AI 会自动分配正面、侧透、局部特写、生活化视角等多种构图，打造自然真实的买家秀套图。
            </div>
          </div>
        </>
      ),
      btnText: "一键裂变多图买家秀",
      mockImages: [
        'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=500&q=80',
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&q=80',
        'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=500&q=80',
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=500&q=80'
      ]
    },
    'video-gen': {
      uploadTitle: "1. 上传图片素材/首帧",
      uploadPlaceholder: "上传产品图或用于生成视频的首帧图片",
      paramsTitle: "2. 视频类型与模型配置",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">视频展现形式：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
              <option>小红书买家秀视频 (原生感、日常运镜)</option>
              <option>达人带货视频 (口播口吻、互动展示)</option>
              <option>商品360度纯展示 (平滑环绕)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">使用视频大模型：</label>
            <select 
              value={videoModelSelection}
              onChange={(e) => setVideoModelSelection(e.target.value)}
              className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white"
            >
              <option value="kling3">可灵 3.0 (Kling 3.0) - 强物理规律推荐</option>
              <option value="seedance2">Seedance 2.0 - 高动态/复杂动作</option>
              <option value="seedance15">Seedance 1.5 Pro - 快速生成</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">生成时长：</label>
              <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
                {videoModelSelection === 'kling3' ? (
                  <>
                    <option>5秒 (标准视频)</option>
                    <option>10秒 (延长视频)</option>
                  </>
                ) : (
                  <>
                    <option>4秒 (标准视频)</option>
                    <option>8秒 (延长视频)</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">分辨率：</label>
              <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
                {videoModelSelection === 'kling3' || videoModelSelection === 'seedance2' ? (
                  <>
                    <option>1080p (超清)</option>
                    <option>720p (高清)</option>
                  </>
                ) : (
                  <>
                    <option>720p (高清)</option>
                    <option>540p (流畅)</option>
                  </>
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">运镜及动作提示词 (选填)：</label>
            <textarea placeholder="例如：模特微笑着转身，镜头缓慢拉近展示面料细节..." className="w-full border border-gray-300 rounded-md p-2 text-sm h-16 resize-none focus:ring-[#5b52f6]" />
          </div>
        </>
      ),
      btnText: "开始生成视频",
      mockImages: [
        'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=500&q=80', 
        'https://images.unsplash.com/photo-1607083206968-13611e3d76db?w=500&q=80'
      ],
      isVideo: true
    },
    'model-gen': {
      uploadTitle: "1. 上传产品图",
      uploadPlaceholder: "上传内衣/内裤/袜子白底图",
      paramsTitle: "2. 配置模型与参数",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">使用生成模型：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
              <option>本地 ComfyUI API (内衣/袜子专属)</option>
              <option>即梦 5.0 (Jimeng)</option>
              <option>Banana Pro (nano-banana-2)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">旋转模特视角：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white">
              <option>不旋转 (保持正面穿戴)</option>
              <option>左侧微侧展示</option>
              <option>右侧微侧展示</option>
              <option>背面细节展示</option>
            </select>
          </div>
        </>
      ),
      btnText: "立即生成模特图",
      mockImages: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=500&q=80', 'https://images.unsplash.com/photo-1584735175315-9d5df23860e6?w=500&q=80']
    },
    'scene-gen': {
      uploadTitle: "1. 上传主体图/抠图",
      uploadPlaceholder: "上传已抠图的产品主体",
      paramsTitle: "2. 配置场景参数",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">场景风格设定：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>极简纯白光影</option>
              <option>法式阳光卧室</option>
              <option>大理石高级展台</option>
              <option>自然户外草地</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">环境光照强度：</label>
            <input type="range" min="1" max="100" defaultValue="70" className="w-full accent-[#5b52f6]" />
          </div>
        </>
      ),
      btnText: "生成场景图",
      mockImages: ['https://images.unsplash.com/photo-1618354691373-d851c5c3a990?w=500&q=80', 'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?w=500&q=80']
    },
    'detail-page': {
      uploadTitle: "1. 上传商品套图",
      uploadPlaceholder: "可上传多张 (最多9张)",
      paramsTitle: "2. 排版规则与文案",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">长图模板选择：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>淘宝/天猫 详情页模板 (宽750)</option>
              <option>小红书 多图拼接 (宽1080)</option>
              <option>跨境独立站 极简排版</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">核心卖点文案 (选填)：</label>
            <textarea placeholder="例如：透气排汗、100%纯棉..." className="w-full border border-gray-300 rounded-md p-2 text-sm h-16 resize-none" />
          </div>
        </>
      ),
      btnText: "一键排版生成",
      mockImages: ['https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=500&q=80']
    },
    'matting': {
      uploadTitle: "1. 上传原图 (支持批量)",
      uploadPlaceholder: "上传带背景的原图",
      paramsTitle: "2. 抠图算法参数",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">算法核心：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>SAM 2 (高精度分割，推荐内衣)</option>
              <option>RMBG v1.4 (极速去除，推荐常规)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">边缘处理策略：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>羽化平滑 (柔和毛发边缘)</option>
              <option>锐利裁切 (适合硬边缘商品)</option>
            </select>
          </div>
        </>
      ),
      btnText: "一键精准抠图",
      mockImages: ['https://images.unsplash.com/photo-1618354691229-88d47f285158?w=500&q=80', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=500&q=80']
    },
    'remove-text': {
      uploadTitle: "1. 上传需处理的图片",
      uploadPlaceholder: "上传带水印/文字的图片",
      paramsTitle: "2. 擦除模式",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">识别模式：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>AI 自动全图文字识别 (OCR)</option>
              <option>指定区域涂抹 (手动模式)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">背景修复算法：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>LAMA (纹理无缝修复)</option>
              <option>SD Inpainting (复杂背景重构)</option>
            </select>
          </div>
        </>
      ),
      btnText: "擦除并修复",
      mockImages: ['https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=500&q=80']
    },
    'image-retouch': {
      uploadTitle: "1. 上传原图 (支持批量)",
      uploadPlaceholder: "上传需要精修的图片",
      paramsTitle: "2. 精修参数与模式",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">处理模式：</label>
            <div className="flex bg-gray-100 p-1 rounded-md mb-3">
              <button className="flex-1 bg-white shadow-sm text-sm font-medium text-indigo-600 py-1.5 rounded">单张精细</button>
              <button className="flex-1 text-sm font-medium text-gray-500 py-1.5 hover:text-gray-700">批量统一</button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">精修强度预设：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white focus:ring-[#5b52f6]">
              <option>自然优化 (推荐，保留肌理)</option>
              <option>商业大片 (对比度与色彩增强)</option>
              <option>无瑕肤质 (重度磨皮与匀肤)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">细节保留程度：</label>
            <input type="range" min="1" max="100" defaultValue="80" className="w-full accent-[#5b52f6]" />
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>强涂抹</span>
              <span>高细节</span>
            </div>
          </div>
        </>
      ),
      btnText: "开始智能精修",
      mockImages: [
        'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=500&q=80',
        'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=500&q=80'
      ]
    },
    'upscale': {
      uploadTitle: "1. 上传低分辨率原图",
      uploadPlaceholder: "建议上传 < 1000px 的图片",
      paramsTitle: "2. 放大倍数与模型",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">放大倍率：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>200% (2x)</option>
              <option>400% (4x) - 最佳画质</option>
              <option>800% (8x) - 耗时较长</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">画质增强偏好：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>布料/纹理增强 (适合服饰箱包)</option>
              <option>人脸五官修复 (适合模特图)</option>
              <option>通用清晰度提升</option>
            </select>
          </div>
        </>
      ),
      btnText: "执行超分辨率放大",
      mockImages: ['https://images.unsplash.com/photo-1572915858055-680c6fb0e02c?w=500&q=80']
    },
    'outpaint': {
      uploadTitle: "1. 上传原图",
      uploadPlaceholder: "上传需要扩展的图片",
      paramsTitle: "2. 扩展区域设定",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">目标画幅比例：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>填补四周至 1:1 (主图)</option>
              <option>左右延展至 16:9 (横幅)</option>
              <option>上下延展至 9:16 (短视频/海报)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">扩图提示词 (选填)：</label>
            <input type="text" placeholder="描述希望在边缘生成的内容..." className="w-full border border-gray-300 rounded-md p-2 text-sm" />
          </div>
        </>
      ),
      btnText: "智能推演扩图",
      mockImages: ['https://images.unsplash.com/photo-1518804618751-6fc5e8e7c10b?w=500&q=80']
    },
    'blend': {
      uploadTitle: "1. 上传产品与背景",
      uploadPlaceholder: "上传前景商品与背景底图",
      paramsTitle: "2. 光影融合设置",
      paramsNode: (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">光照方向匹配：</label>
            <select className="w-full border border-gray-300 rounded-md p-2 text-sm bg-white">
              <option>AI 自动推算光源</option>
              <option>统一左侧高光</option>
              <option>统一右侧高光</option>
              <option>顶光漫反射</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">接触阴影强度：</label>
            <input type="range" min="1" max="100" defaultValue="50" className="w-full accent-[#5b52f6]" />
          </div>
        </>
      ),
      btnText: "自然融合生成",
      mockImages: ['https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=500&q=80']
    }
  };


  // ================= RENDER HELPERS =================

  // Render standardized UI layout based on config
  const renderStandardToolLayout = (config) => {
    return (
      <div className="max-w-[1200px] mx-auto h-full flex flex-col py-2 px-2">
        <SectionTitle title={currentItem?.label} description={currentItem?.desc} />
        
        <div className="flex flex-1 gap-6 min-h-0 items-start">
          
          {/* Left Column (Upload & Params) */}
          <div className="w-[340px] flex flex-col gap-5 flex-shrink-0">
            {/* Upload Box */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-[15px] font-bold text-gray-800 mb-4">{config.uploadTitle}</h3>
              <div 
                className={`border-[1.5px] border-dashed rounded-lg flex flex-col items-center justify-center cursor-pointer h-56 transition-all ${
                  toolState.uploadedImage 
                    ? 'border-indigo-400 bg-white' 
                    : 'border-indigo-300 hover:border-indigo-500 bg-[#f8faff]'
                }`}
                onClick={() => triggerFileInput(fileInputRef)}
              >
                {toolState.uploadedImage ? (
                  <img src={toolState.uploadedImage} className="max-h-full max-w-full object-contain p-2" alt="Uploaded" />
                ) : (
                  <>
                    {config.isVideo ? <Film className="w-8 h-8 text-indigo-300 mb-2" /> : <ImageIcon className="w-8 h-8 text-indigo-300 mb-2" />}
                    <span className="text-sm text-gray-500 px-4 text-center">{config.uploadPlaceholder}</span>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleFileUpload(e, (url) => setToolState(prev => ({ ...prev, uploadedImage: url })), 10 * 1024 * 1024)}
                className="hidden"
              />
            </div>

            {/* Config Box */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-[15px] font-bold text-gray-800 mb-4">{config.paramsTitle}</h3>
              
              <div className="space-y-4">
                {/* Model Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">选择AI模型</label>
                  <select 
                    value={selectedModels[activeTab] || 'api-1'}
                    onChange={(e) => setSelectedModels(prev => ({ ...prev, [activeTab]: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md p-2.5 text-sm focus:ring-[#5b52f6] bg-white"
                  >
                    {configuredApis.filter(api => api.status === 'connected').map(api => (
                      <option key={api.id} value={api.id}>{api.name} ({api.provider})</option>
                    ))}
                  </select>
                </div>

                {config.paramsNode}
              </div>

              <button 
                onClick={() => handleGenericToolGenerate()} 
                disabled={toolState.isProcessing} 
                className="w-full bg-[#5b52f6] text-white py-3 rounded-lg text-sm font-medium mt-6 flex justify-center items-center space-x-2 shadow hover:bg-[#4f46e5] transition-colors disabled:opacity-70"
              >
                {toolState.isProcessing ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /><span>处理中...</span></>
                ) : (
                  <><Play className="w-4 h-4 fill-current"/><span>{config.btnText}</span></>
                )}
              </button>
            </div>
          </div>

          {/* Right Column (Results) */}
          <div className="flex-1 flex flex-col min-w-0">
            <h3 className="text-[15px] font-bold text-gray-800 mb-4">生成结果展示</h3>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex-1 overflow-y-auto custom-scrollbar">
              {toolState.isProcessing ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400">
                  <Sparkles className="w-10 h-10 text-indigo-500 mb-4 animate-pulse" />
                  <p className="text-sm">正在调用云端算力处理任务...</p>
                </div>
              ) : toolState.results.length > 0 ? (
                <div className="grid grid-cols-2 gap-6">
                  {toolState.results.map((imgUrl, idx) => (
                    <div key={idx} className="rounded-xl overflow-hidden border border-gray-100 shadow-sm group relative">
                      <img src={imgUrl} className="w-full aspect-[3/4] object-cover" alt="Result" />
                      
                      {config.isVideo && (
                        <div className="absolute inset-0 bg-black/20 flex items-center justify-center pointer-events-none">
                          <PlayCircle className="w-12 h-12 text-white/90 drop-shadow-md" />
                        </div>
                      )}

                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button className="bg-white text-gray-800 p-2 rounded-full shadow-lg hover:text-indigo-600 transition-colors z-10">
                          <Download className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-300">
                  {config.isVideo ? <Film className="w-16 h-16 opacity-20 mb-3" /> : <ImageIcon className="w-16 h-16 opacity-20 mb-3" />}
                  <p className="text-sm">等待左侧发起任务生成</p>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-[#f5f6f8] font-sans">
      {/* ================= SIDEBAR ================= */}
      <div className="w-[260px] bg-white border-r border-gray-200 flex flex-col z-10 shadow-sm flex-shrink-0">
        <div className="p-6 border-b border-gray-100 flex items-center space-x-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold shadow-md shadow-indigo-200">
            AI
          </div>
          <span className="text-xl font-bold text-gray-800 tracking-tight">Min-G</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
          {menuGroups.map((group, idx) => (
            <div key={idx}>
              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 px-2">{group.title}</div>
              <div className="space-y-1">
                {group.items.map(item => (
                  <SidebarItem key={item.id} icon={item.icon} label={item.label} isActive={activeTab === item.id} onClick={() => setActiveTab(item.id)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ================= MAIN CONTENT ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 bg-white border-b border-gray-200 flex items-center px-6 shadow-sm z-0 flex-shrink-0">
          <div className="flex items-center text-sm text-gray-500 font-medium">
            <span className="text-gray-400">工作台</span>
            <ChevronRight className="w-4 h-4 mx-2 text-gray-300" />
            <span className="text-indigo-600">{currentItem?.label}</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 bg-[#f5f6f8] custom-scrollbar">
          
          {/* ----------------- TAB: Video Storyboard Prompt Gen ----------------- */}
          {activeTab === 'video-prompt-gen' && (
            <div className="max-w-[1300px] mx-auto h-full flex flex-col py-2 px-2">
              <SectionTitle title="视频分镜提示词生成" description="结合产品属性，自动推导适合视频大模型（如可灵、Seedance）的带货分镜提示词及对应口播文案。" />
              
              <div className="flex flex-1 gap-6 min-h-0 items-start">
                
                {/* Left Panel: Inputs */}
                <div className="w-[420px] flex flex-col gap-5 flex-shrink-0 overflow-y-auto custom-scrollbar pb-4 pr-1 h-full">
                  
                  {/* Mode Switch */}
                  <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                    <label className="block text-sm font-medium text-gray-700 mb-3">分镜生成模式</label>
                    <div className="flex bg-gray-100 p-1 rounded-md">
                      <button
                        className={`flex-1 text-sm font-medium py-2 rounded transition-all ${videoPromptMode === 'auto' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
                        onClick={() => setVideoPromptMode('auto')}
                      >
                        AI 智能生成分镜
                      </button>
                      <button
                        className={`flex-1 text-sm font-medium py-2 rounded transition-all ${videoPromptMode === 'reference' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
                        onClick={() => setVideoPromptMode('reference')}
                      >
                        参考视频反推
                      </button>
                    </div>
                  </div>

                  {/* Input Form */}
                  <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-5">
                    
                    {/* Common: Product Image */}
                    <div>
                      <h3 className="text-sm font-bold text-gray-800 mb-2">1. 上传产品图</h3>
                      <div 
                        className={`border-[1.5px] border-dashed rounded-lg flex items-center justify-center cursor-pointer h-24 transition-all ${storyboardProductImage ? 'border-indigo-400 bg-white' : 'border-indigo-300 hover:border-indigo-500 bg-[#f8faff]'}`}
                        onClick={() => triggerFileInput(storyboardFileInputRef)}
                      >
                        {storyboardProductImage ? (
                          <div className="flex items-center space-x-3 px-4 w-full">
                            <img src={storyboardProductImage} className="h-16 w-16 object-contain mix-blend-multiply border border-gray-200 rounded" alt="Product" />
                            <div className="flex-1"><p className="text-xs font-medium text-green-600">已提取产品主体特征</p><p className="text-[10px] text-gray-400">product_image.jpg</p></div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center">
                            <ImageIcon className="w-5 h-5 text-indigo-400 mb-1" />
                            <span className="text-xs text-gray-500">点击上传产品白底图/实拍图</span>
                          </div>
                        )}
                      </div>
                      <input
                        ref={storyboardFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, setStoryboardProductImage, 10 * 1024 * 1024)}
                        className="hidden"
                      />
                    </div>

                    {/* Reference Video (Only in Reference Mode) */}
                    {videoPromptMode === 'reference' && (
                      <div className="pt-2 border-t border-gray-100">
                        <h3 className="text-sm font-bold text-gray-800 mb-2">2. 参考爆款视频</h3>
                        <div className="flex flex-col space-y-3">
                          <div className="border border-gray-300 rounded-md p-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors">
                            <div className="flex items-center space-x-2 text-gray-600"><Video className="w-4 h-4"/> <span className="text-sm">本地上传视频 (.mp4)</span></div>
                            <Upload className="w-4 h-4 text-gray-400"/>
                          </div>
                          <div className="flex items-center px-2"><span className="flex-1 h-px bg-gray-200"></span><span className="text-xs text-gray-400 px-2">或</span><span className="flex-1 h-px bg-gray-200"></span></div>
                          <input type="text" placeholder="输入抖音/小红书/快手视频链接" className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500" />
                        </div>
                      </div>
                    )}

                    {/* Product Params */}
                    <div className="pt-2 border-t border-gray-100">
                      <h3 className="text-sm font-bold text-gray-800 mb-2">{videoPromptMode === 'reference' ? '3' : '2'}. 选择AI模型</h3>
                      <select 
                        className="w-full border border-gray-300 rounded-md p-2.5 text-sm focus:ring-[#5b52f6] bg-white mb-3"
                        value={selectedModels['video-prompt-gen']}
                        onChange={(e) => setSelectedModels(prev => ({ ...prev, 'video-prompt-gen': e.target.value }))}
                      >
                        {configuredApis.filter(api => api.status === 'connected').map(api => (
                          <option key={api.id} value={api.id}>{api.name} ({api.provider})</option>
                        ))}
                      </select>
                    </div>

                    <div className="pt-2 border-t border-gray-100">
                      <h3 className="text-sm font-bold text-gray-800 mb-2">{videoPromptMode === 'reference' ? '4' : '3'}. 产品基本参数</h3>
                      <textarea 
                        className="w-full h-20 p-2.5 text-sm border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 resize-none bg-white"
                        placeholder="例如：纯棉女士中筒袜，日系原宿风，透气排汗，弹力大不勒脚跟..."
                        value={storyboardProductParams}
                        onChange={(e) => setStoryboardProductParams(e.target.value)}
                      />
                    </div>

                    {/* Target Platform/Vibe (Only in Auto Mode) */}
                    {videoPromptMode === 'auto' && (
                      <div>
                        <h3 className="text-sm font-bold text-gray-800 mb-2">3. 视频生成要求</h3>
                        <select 
                          className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 bg-white mb-3"
                          value={storyboardPlatform}
                          onChange={(e) => setStoryboardPlatform(e.target.value)}
                        >
                          <option>带货口播类 (强调卖点、转化引导)</option>
                          <option>剧情种草类 (场景代入、情感共鸣)</option>
                          <option>纯沉浸展示类 (无口播、ASMR风格)</option>
                        </select>
                        <textarea 
                          className="w-full h-16 p-2.5 text-sm border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 resize-none bg-white"
                          placeholder="补充风格要求：例如需要法式阳光卧室的背景，整体氛围要温馨治愈..."
                          value={storyboardVibe}
                          onChange={(e) => setStoryboardVibe(e.target.value)}
                        />
                      </div>
                    )}

                    <button 
                      onClick={handleGenerateStoryboard}
                      disabled={isGeneratingStoryboard}
                      className="w-full bg-[#5b52f6] text-white py-3 rounded-lg text-sm font-medium mt-4 flex justify-center items-center space-x-2 shadow hover:bg-[#4f46e5] transition-colors disabled:opacity-70"
                    >
                      {isGeneratingStoryboard ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /><span>✨ 大模型推演分镜中...</span></>
                      ) : (
                        <><Clapperboard className="w-4 h-4"/><span>✨ {videoPromptMode === 'auto' ? 'AI 智能生成分镜脚本' : '反推并替换产品脚本'}</span></>
                      )}
                    </button>
                  </div>
                </div>

                {/* Right Panel: Results Timeline */}
                <div className="flex-1 flex flex-col min-w-0 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden h-full">
                  <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                    <h3 className="text-[15px] font-bold text-gray-800">生成的分镜与提示词大纲</h3>
                    {storyboardData && (
                      <div className="flex space-x-3">
                        <button className="text-indigo-600 hover:bg-indigo-50 px-3 py-1.5 rounded-md text-sm font-medium flex items-center transition-colors">
                          <Copy className="w-4 h-4 mr-1" /> 复制全部脚本
                        </button>
                        <button className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-md text-sm font-medium flex items-center shadow-sm transition-colors" onClick={() => setActiveTab('video-gen')}>
                          前往视频生成 <ArrowRight className="w-4 h-4 ml-1" />
                        </button>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 p-6 overflow-y-auto custom-scrollbar bg-gray-50">
                    {isGeneratingStoryboard ? (
                      <div className="h-full flex flex-col items-center justify-center text-gray-400 space-y-4">
                        <Sparkles className="w-10 h-10 text-indigo-500 animate-pulse" />
                        <div className="text-center">
                          <p className="text-sm font-medium text-gray-600 mb-1">{videoPromptMode === 'reference' ? '正在逐帧解析参考视频动作空间...' : '✨ 正在根据卖点构建分镜...'}</p>
                          <p className="text-xs text-gray-400">正在生成适配可灵/Seedance的高精度英文视觉提示词</p>
                        </div>
                      </div>
                    ) : storyboardData ? (
                      <div className="space-y-6">
                        {storyboardData.map((scene, index) => (
                          <div key={scene.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden relative group">
                            {/* Number Badge */}
                            <div className="absolute top-0 left-0 bg-indigo-600 text-white px-3 py-1 rounded-br-lg text-xs font-bold shadow-sm">
                              镜号 {index + 1}
                            </div>
                            
                            <div className="p-5 pt-8">
                              <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                                <div className="flex items-center space-x-3">
                                  <span className="text-sm font-bold text-gray-800">{scene.sceneType}</span>
                                  <span className="bg-indigo-50 text-indigo-600 text-xs px-2 py-0.5 rounded border border-indigo-100 flex items-center">
                                    <Clock className="w-3 h-3 mr-1" /> {scene.time}
                                  </span>
                                </div>
                                <span className="text-xs font-medium text-gray-500 flex items-center"><Camera className="w-3 h-3 mr-1"/> {scene.camera}</span>
                              </div>

                              <div className="space-y-4">
                                <div>
                                  <label className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider mb-1 block">视频大模型画面提示词 (Visual Prompt)</label>
                                  <div className="relative">
                                    <textarea 
                                      className="w-full bg-indigo-50/30 border border-indigo-100 rounded-lg p-3 text-sm text-gray-700 focus:ring-1 focus:ring-indigo-300 outline-none resize-none h-24"
                                      defaultValue={scene.visualPrompt}
                                    />
                                    <button className="absolute bottom-2 right-2 p-1.5 bg-white rounded shadow text-gray-500 hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                
                                <div>
                                  <label className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider mb-1 block">配音/口播文案 (Voiceover)</label>
                                  <div className="relative">
                                    <textarea 
                                      className="w-full bg-emerald-50/30 border border-emerald-100 rounded-lg p-3 text-sm text-gray-700 focus:ring-1 focus:ring-emerald-300 outline-none resize-none h-16"
                                      defaultValue={scene.voiceover}
                                    />
                                  </div>
                                </div>
                              </div>

                            </div>
                          </div>
                        ))}
                        
                        <div className="text-center text-xs text-gray-400 mt-4 flex justify-center items-center">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-green-500" /> 分镜脚本生成完毕，提示词已对齐主流视频生成大模型特性。
                        </div>
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-gray-300">
                        <Clapperboard className="w-16 h-16 opacity-20 mb-4" />
                        <p className="text-sm">在左侧配置参数，开启 AI 智能分镜推演</p>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ----------------- TAB: Image Gen Tool (High Concurrency) ----------------- */}
          {activeTab === 'image-gen-tool' && (
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-white rounded-xl border border-gray-200 shadow-sm">
              <div className="border-b border-gray-200 p-4 bg-gray-50/50 flex items-center space-x-4">
                <span className="text-sm font-semibold text-gray-700">队列状态：</span>
                <div className="flex space-x-2">
                  <span className="px-3 py-1 bg-white border border-blue-200 text-blue-600 rounded text-xs font-medium shadow-sm flex items-center">
                    排队 <span className="ml-1 bg-blue-100 px-1.5 rounded-full">{queueStats.queued}</span>
                  </span>
                  <span className="px-3 py-1 bg-white border border-amber-200 text-amber-600 rounded text-xs font-medium shadow-sm flex items-center">
                    处理中 <span className="ml-1 bg-amber-100 px-1.5 rounded-full">{queueStats.processing}</span>
                  </span>
                </div>
              </div>

              <div className="flex-1 flex overflow-hidden">
                <div className="w-[450px] border-r border-gray-200 flex flex-col bg-white overflow-y-auto custom-scrollbar">
                  <div className="flex border-b border-gray-200">
                    <button className="px-6 py-3 text-sm font-semibold text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/30">单图生成</button>
                    <button className="px-6 py-3 text-sm font-medium text-gray-500 hover:text-gray-800">批量任务</button>
                  </div>
                  
                  <div className="p-5 flex-1 flex flex-col space-y-5">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="block text-sm font-medium text-gray-700">基础提示词</label>
                        <button 
                          onClick={handleOptimizePrompt}
                          disabled={isOptimizingPrompt}
                          className="text-xs flex items-center bg-indigo-50 text-indigo-600 px-2 py-1 rounded border border-indigo-100 hover:bg-indigo-100 transition-colors disabled:opacity-50"
                        >
                          {isOptimizingPrompt ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <MessageSquarePlus className="w-3 h-3 mr-1" />}
                          ✨ AI 智能扩写
                        </button>
                      </div>
                      <textarea 
                        className="w-full h-[200px] p-3 text-sm border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 resize-none"
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        placeholder="输入简单的描述，或者直接点击右上角【AI 智能扩写】..."
                      />
                      <div className="text-right text-xs text-gray-400 mt-1">{promptText.length} / 2000</div>
                    </div>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">重复次数：</label>
                        <input type="number" min="1" max="20" value={repeatCount} onChange={(e) => setRepeatCount(parseInt(e.target.value) || 1)} className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500" />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">模型选择：</label>
                          <select 
                            value={selectedModels['image-gen-tool']} 
                            onChange={(e) => setSelectedModels(prev => ({ ...prev, 'image-gen-tool': e.target.value }))} 
                            className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                          >
                            {configuredApis.filter(api => api.status === 'connected').map(api => (
                              <option key={api.id} value={api.id}>{api.name} ({api.provider})</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">旋转模特：</label>
                          <select value={rotateModel} onChange={(e) => setRotateModel(e.target.value)} className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white">
                            <option>不旋转 (保持正面)</option>
                            <option>左侧微侧 (45°)</option>
                            <option>右侧微侧 (45°)</option>
                            <option>背面展示 (180°)</option>
                            <option>随机多角度</option>
                          </select>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">宽高比：</label>
                          <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)} className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 bg-white">
                            <option>3:4 纵向 (推荐内衣)</option>
                            <option>1:1 正方 (主图推荐)</option>
                            <option>9:16 竖屏 (短视频)</option>
                            <option>16:9 宽屏 (Banner)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">分辨率：</label>
                          <select value={resolution} onChange={(e) => setResolution(e.target.value)} className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-indigo-500 bg-white">
                            <option>2K 高清</option>
                            <option>4K 超清</option>
                            <option>1K 标清 (极速测试)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="flex space-x-3 pt-4">
                      <button onClick={handleSubmitTask} className="flex-1 bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center justify-center space-x-2 shadow-sm">
                        <Upload className="w-4 h-4" /><span>提交生图任务</span>
                      </button>
                      <button onClick={() => setPromptText("")} className="px-6 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 flex items-center space-x-2">
                        <Trash2 className="w-4 h-4" /><span>清空</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 flex flex-col bg-white overflow-hidden">
                  <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="flex items-center border border-gray-300 rounded overflow-hidden">
                        <span className="bg-gray-50 px-3 py-1.5 text-xs text-gray-500 border-r border-gray-300"><AlignLeft className="w-3 h-3" /></span>
                        <select className="px-3 py-1.5 text-sm bg-white border-none focus:ring-0 text-gray-700 min-w-[100px] outline-none"><option>全部</option></select>
                      </div>
                      <button className="flex items-center space-x-1 px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-600 hover:bg-gray-50"><RefreshCcw className="w-4 h-4" /><span>刷新</span></button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gray-50/50 sticky top-0 border-b border-gray-200 z-10">
                        <tr>
                          <th className="px-6 py-3 text-sm font-medium text-gray-500 w-24">任务ID</th>
                          <th className="px-6 py-3 text-sm font-medium text-gray-500 w-32">图片</th>
                          <th className="px-6 py-3 text-sm font-medium text-gray-500">提示词及配置</th>
                          <th className="px-6 py-3 text-sm font-medium text-gray-500 w-24 text-right">时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((task, index) => (
                          <tr key={index} className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
                            <td className="px-6 py-4 text-sm text-gray-600 font-mono">{task.id}</td>
                            <td className="px-6 py-4">
                              <div className="w-16 h-16 rounded border border-gray-200 bg-gray-100 flex items-center justify-center overflow-hidden">
                                {task.status === 'completed' && task.image ? <img src={task.image} className="w-full h-full object-cover" /> : task.status === 'processing' ? <Loader2 className="w-5 h-5 text-indigo-500 animate-spin" /> : <Clock className="w-5 h-5 text-gray-400" />}
                              </div>
                            </td>
                            <td className="px-6 py-4"><p className="text-sm text-gray-700 line-clamp-2">{task.prompt}</p></td>
                            <td className="px-6 py-4 text-sm text-gray-400 text-right">{task.time}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ----------------- STANDARDIZED TABS (Smart Editing & Gen) ----------------- */}
          {standardToolsConfig[activeTab] && renderStandardToolLayout(standardToolsConfig[activeTab])}

          {/* ----------------- TAB: Prompt Reverse ----------------- */}
          {activeTab === 'prompt-reverse' && (
            <div className="max-w-[1300px] mx-auto py-2 px-2">
              <SectionTitle title="图片反推提示词 (多图特征融合)" description="支持上传多张竞品图，使用顶尖视觉大模型反推生成 JSON 格式的结构化提示词（含双版本中文解析）。" />
              <div className="flex gap-6 items-start">
                
                {/* Left Panel: Upload & Model Config */}
                <div className="w-[380px] bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex-shrink-0">
                  
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[15px] font-bold text-gray-800">1. 上传参考图 ({reverseImages.length}/4)</h3>
                    {reverseImages.length > 0 && reverseImages.length < 4 && (
                      <button onClick={handleAddReverseImage} className="text-xs text-indigo-600 hover:text-indigo-800 font-medium px-2 py-1 bg-indigo-50 rounded transition-colors">+ 继续添加</button>
                    )}
                  </div>
                  
                  <div className={`mb-6 ${reverseImages.length > 0 ? 'grid grid-cols-2 gap-3' : ''}`}>
                    {reverseImages.length === 0 ? (
                      <div className="border-[1.5px] border-dashed border-indigo-300 hover:border-indigo-500 bg-[#f8faff] rounded-lg flex flex-col items-center justify-center cursor-pointer h-56 transition-all" onClick={handleAddReverseImage}>
                        <ImageIcon className="w-8 h-8 text-indigo-300 mb-2" />
                        <span className="text-gray-500 text-sm font-medium">点击上传参考图</span>
                        <span className="text-xs text-gray-400 mt-1">支持多图特征融合反推</span>
                      </div>
                    ) : (
                      reverseImages.map((img, idx) => (
                        <div key={idx} className="relative aspect-square border border-gray-200 rounded-lg overflow-hidden group shadow-sm">
                          <img src={img} className="w-full h-full object-cover" alt="ref" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <button onClick={() => handleRemoveReverseImage(idx)} className="p-2 bg-red-500 text-white rounded-full shadow-lg hover:bg-red-600 hover:scale-110 transition-all">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                    <input
                      ref={reverseFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleReverseFileUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="mb-6 space-y-3">
                    <h3 className="text-[15px] font-bold text-gray-800">2. 选择AI模型</h3>
                    <select 
                      value={selectedModels['prompt-reverse']}
                      onChange={(e) => setSelectedModels(prev => ({ ...prev, 'prompt-reverse': e.target.value }))}
                      className="w-full border border-gray-300 rounded-md p-2.5 text-sm focus:ring-[#5b52f6] bg-white"
                    >
                      {configuredApis.filter(api => api.status === 'connected').map(api => (
                        <option key={api.id} value={api.id}>{api.name} ({api.provider})</option>
                      ))}
                    </select>
                  </div>

                  <div className="mb-6 space-y-3">
                    <h3 className="text-[15px] font-bold text-gray-800">3. 反推要求 (可选)</h3>
                    <textarea
                      value={reverseRequirements}
                      onChange={(e) => setReverseRequirements(e.target.value)}
                      placeholder="例如：重点提取服装材质细节、颜色搭配、风格定位等..."
                      className="w-full border border-gray-300 rounded-md p-3 text-sm h-20 resize-none focus:ring-[#5b52f6] focus:border-[#5b52f6]"
                    />
                  </div>

                  <button onClick={handleReversePrompt} disabled={isReversing} className="w-full bg-[#5b52f6] text-white py-3 rounded-lg text-sm font-medium flex justify-center items-center space-x-2 shadow hover:bg-[#4f46e5] transition-colors disabled:opacity-70">
                    {isReversing ? <><Loader2 className="w-4 h-4 animate-spin" /><span>深度多模态解析中...</span></> : <><Wand2 className="w-4 h-4" /><span>一键多图融合反推</span></>}
                  </button>
                </div>
                
                {/* Right Panel: Results */}
                <div className="flex-1 space-y-5 min-w-0">
                  <div className="bg-gray-900 rounded-xl border border-gray-800 p-5 shadow-sm">
                    <span className="text-gray-300 text-sm font-bold mb-3 flex items-center justify-between">
                      JSON 解析数据（中文版本）
                      <span className="text-xs font-normal text-indigo-300 bg-indigo-900/50 px-2.5 py-0.5 rounded border border-indigo-700/50 flex items-center">
                        <Cpu className="w-3 h-3 mr-1"/> 已接入 {configuredApis.find(api => api.id === selectedModels['prompt-reverse'])?.name || '默认模型'} 引擎
                      </span>
                    </span>
                    <pre className="text-green-400 font-mono text-sm h-36 overflow-y-auto custom-scrollbar bg-black/30 p-3 rounded-lg border border-gray-700">{promptData ? JSON.stringify({
                      "英文正向提示词": promptData.positive_en,
                      "中文正向提示词v1": promptData.positive_zh_1,
                      "中文正向提示词v2": promptData.positive_zh_2,
                      "反向提示词": promptData.negative,
                      "API原始负载": promptData.jsonPayload
                    }, null, 2) : "等待解析..."}</pre>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ----------------- TAB: API Settings ----------------- */}
          {activeTab === 'api-settings' && (
            <div className="max-w-6xl mx-auto py-2">
              <SectionTitle title="API 与工作流配置" description="管理和配置底层图像引擎接口、模型权重及 ComfyUI 私有化节点参数。" />
              
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[15px] font-bold text-gray-800">已接入的模型列表</h3>
                    <span className="text-xs bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full font-medium">已激活 {configuredApis.filter(a => a.status === 'connected').length} 个接口</span>
                  </div>
                  
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gray-50/80 border-b border-gray-200">
                        <tr>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-600">模型名称 / 服务商</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-600">接口地址</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-600">状态 / 延迟</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-600 text-right">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {configuredApis.map(api => (
                          <tr key={api.id} className="hover:bg-gray-50/50 transition-colors">
                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-3">
                                <div className="w-8 h-8 rounded bg-gray-100 flex items-center justify-center border border-gray-200 flex-shrink-0">
                                  {api.provider === 'ComfyUI' ? <Server className="w-4 h-4 text-gray-600" /> : 
                                   api.provider === 'ToAPIs' ? <Globe className="w-4 h-4 text-green-600" /> : 
                                   <Cpu className="w-4 h-4 text-[#5b52f6]" />}
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-gray-800">{api.name}</p>
                                  <p className="text-[11px] text-gray-400 mt-0.5">{api.provider}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-xs text-gray-500 font-mono truncate max-w-[150px]" title={api.endpoint}>{api.endpoint}</p>
                            </td>
                            <td className="px-5 py-4">
                              {api.status === 'connected' ? (
                                <div className="flex flex-col">
                                  <span className="inline-flex items-center text-xs font-medium text-emerald-600">
                                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full mr-1.5"></span>正常
                                  </span>
                                  <span className="text-[11px] text-gray-400 mt-0.5">{api.latency}</span>
                                </div>
                              ) : (
                                <div className="flex flex-col">
                                  <span className="inline-flex items-center text-xs font-medium text-red-500">
                                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full mr-1.5"></span>连接失败
                                  </span>
                                  <span className="text-[11px] text-gray-400 mt-0.5">请检查 Token</span>
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-4 text-right">
                              <button onClick={() => handleEditApi(api)} className="text-indigo-600 hover:text-indigo-800 text-xs font-medium px-2 py-1 rounded hover:bg-indigo-50 transition-colors">编辑</button>
                              <button onClick={() => handleDeleteApi(api.id)} className="text-red-500 hover:text-red-700 text-xs font-medium px-2 py-1 rounded hover:bg-red-50 transition-colors ml-1">移除</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-[15px] font-bold text-gray-800 mb-2">{editingApi ? '编辑接口配置' : '添加新接口'}</h3>
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">服务商 / 平台类型</label>
                      <select 
                        value={apiForm.provider}
                        onChange={(e) => handleApiFormChange('provider', e.target.value)}
                        className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6] bg-white"
                      >
                        <option>ComfyUI 本地/云端节点</option>
                        <option>Banana API</option>
                        <option>即梦 (Jimeng) API</option>
                        <option>ToAPIs (OpenAI兼容)</option>
                        <option>OpenAI 兼容接口 (OneAPI)</option>
                        <option>阿里云百炼 / 腾讯混元</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">自定义模型名称</label>
                      <input 
                        type="text" 
                        value={apiForm.name}
                        onChange={(e) => handleApiFormChange('name', e.target.value)}
                        placeholder="例如：gemini-3-flash-official" 
                        className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6]" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">模型ID（OpenAI/ToAPIs）</label>
                      <input 
                        type="text" 
                        value={apiForm.model}
                        onChange={(e) => handleApiFormChange('model', e.target.value)}
                        placeholder="例如：gemini-3-flash-official" 
                        className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-[#5b52f6]" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">接口地址 (Endpoint)</label>
                      <input 
                        type="text" 
                        value={apiForm.endpoint}
                        onChange={(e) => handleApiFormChange('endpoint', e.target.value)}
                        placeholder="https://api.example.com/v1" 
                        className="w-full border border-gray-300 rounded-md p-2 text-sm font-mono focus:ring-[#5b52f6]" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">API Key / Token</label>
                      <input 
                        type="password" 
                        value={apiForm.apiKey}
                        onChange={(e) => handleApiFormChange('apiKey', e.target.value)}
                        placeholder="sk-..." 
                        className="w-full border border-gray-300 rounded-md p-2 text-sm font-mono focus:ring-[#5b52f6]" 
                      />
                    </div>
                    <div className="pt-2 flex space-x-3">
                      <button 
                        onClick={handleTestConnection}
                        disabled={isTestingConnection}
                        className="flex-1 bg-white border border-gray-300 text-gray-700 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-70 flex justify-center items-center"
                      >
                        {isTestingConnection ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RefreshCcw className="w-4 h-4 mr-2" />}
                        {isTestingConnection ? '测试中...' : '测试连接'}
                      </button>
                      <button 
                        onClick={handleSaveApi}
                        className="flex-1 bg-[#5b52f6] text-white py-2.5 rounded-lg text-sm font-medium hover:bg-[#4f46e5] transition-colors shadow-sm"
                      >
                        {editingApi ? '更新配置' : '保存接入'}
                      </button>
                    </div>
                    {editingApi && (
                      <button 
                        onClick={() => {
                          setEditingApi(null);
                          setApiForm({
                            provider: 'ComfyUI 本地/云端节点',
                            name: '',
                            endpoint: '',
                            apiKey: ''
                          });
                        }}
                        className="w-full bg-gray-100 text-gray-600 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors"
                      >
                        取消编辑
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
}