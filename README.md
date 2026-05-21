# 🫀 VitalLens

VitalLens is a personal health and habits AI that tracks and visualizes your health logs, sleep, workouts, habits, and nutrition. It leverages a local Large Language Model (Llama 3.2 via Ollama) and LangGraphto process natural language inputs and dynamically renders rich, interactive React dashboard components (Generative UI) to visualize your data.

## ✨ Features
* **Conversational Logging**: Log your day in plain English. No forms.
* **Generative UI**: The AI automatically renders Metric Cards, Bar Charts, Pie Charts, and Data Tables based on your conversations.
* **Long-Term Memory**: The agent remembers your habits, goals, and health profile across sessions by extracting facts in the background.
* **Rich Speech-to-Text (STT)**: Native browser Web Speech API integration for continuous, high-performance voice logging.
* **Secure Auth & Sync**: Powered by Supabase GoTrue authentication and PostgreSQL.

## 🛠️ Tech Stack
* **Frontend**: React 18, Vite, TypeScript, Recharts
* **Backend**: FastAPI, Python 3.12, Uvicorn
* **AI Agent**: LangGraph, LangChain, Ollama (Llama 3.2)
* **Database & Auth**: Supabase

---

## 🚀 Local Setup Guide

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Python 3.12+](https://www.python.org/) & [uv](https://github.com/astral-sh/uv) package manager
- [Supabase](https://supabase.com/) Account (Free tier)
- [Ollama](https://ollama.com/) installed on your machine

### 2. Start the Local AI Model
You need to pull and run the `llama3.2` model locally via Ollama:
```bash
ollama run llama3.2
```
*Leave this running in the background.*

### 3. Database & Auth Setup (Supabase)
1. Create a new Supabase project.
2. Go to the SQL Editor and run the schema script located in `backend/supabase_schema.sql`. This will create the `profiles`, `conversations`, `messages`, and `user_memory` tables, along with necessary Row Level Security (RLS) policies and triggers.
3. Obtain your `Project URL`, `anon public` key, and `service_role` key from the Project Settings -> API.

### 4. Backend Setup
1. In the root directory, configure your environment variables:
   Create `backend/.env` with:
   ```env
   SUPABASE_URL=your_supabase_project_url
   SUPABASE_ANON_KEY=your_supabase_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
   ```
   *(Make sure to remove any `/rest/v1/` suffixes from the URL)*
2. Start the FastAPI server using `uv`:
   ```bash
   uv run uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
   ```

### 5. Frontend Setup
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables:
   Create `frontend/.env` with:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```
4. Start the Vite development server:
   ```bash
   npm run dev
   ```

You can now visit `http://localhost:5173` to use the application!