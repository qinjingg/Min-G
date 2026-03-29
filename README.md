# Min-G

AI-powered e-commerce image and video generation studio built with React.

## Features

- **Prompt Engineering**: Reverse image prompts and generate video storyboards
- **Image Generation**: High-concurrency image generation with queue management
- **AI Model Integration**: Support for various AI models (Banana Pro, Jimeng, ComfyUI, etc.)
- **Video Generation**: Create short videos for e-commerce content
- **Image Processing**: Tools for matting, retouching, upscaling, and blending
- **API Management**: Configure and manage AI service endpoints

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm start
   ```

3. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Tech Stack

- React 18
- Tailwind CSS
- Lucide React (icons)
- Gemini API integration

## Project Structure

```
src/
├── App.js          # Main application component
├── index.js        # React entry point
└── index.css       # Global styles with Tailwind
public/
└── index.html      # HTML template
```