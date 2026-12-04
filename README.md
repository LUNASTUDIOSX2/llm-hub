# LLM Hub

LLM Hub is a bring-your-own-key (BYOK) AI chat workspace. Users create an account, save named API-key connections, choose a provider/model for each conversation, and keep their chats in one place.

## What is included

- Email/password sign-up and sign-in with Supabase Auth
- Named API-key connections for OpenAI, Anthropic, and OpenRouter
- Connection test before a key is saved
- Model discovery from each connected provider
- Separate saved chats with a connection and model selector
- Server-side provider requests (raw API keys are never returned to the browser)
- API keys encrypted at rest using AES-256-GCM
- Supabase Row Level Security policies for user-owned data
- Responsive chat workspace

## Important: GitHub repository vs. GitHub Pages

You can store the complete source code in a **GitHub repository**. However, this project uses Next.js server routes for authentication-aware API requests and encrypted API-key handling. **GitHub Pages cannot run those server routes** and must not be used to host this full application by itself.

Recommended setup:

- **GitHub:** store and version the source code.
- **Vercel:** run and host the Next.js website and its server routes. Connect Vercel to your GitHub repository so pushes can deploy automatically.
- **Supabase:** provide user accounts and the database.

Do not put provider API keys or the encryption secret in GitHub, frontend code, or a committed `.env` file.

## Requirements

- Node.js 20 or newer (Node.js 22 recommended)
- npm
- A Supabase project
- An API key from a supported AI provider to test actual AI chats
- A Vercel account for public hosting

## 1. Put the project on GitHub

1. Download and extract this ZIP.
2. Open the extracted `llm-hub` folder in VS Code. The folder you upload to GitHub must contain `package.json` at its top level (not one folder deeper).
3. Create a new, empty repository on GitHub, for example `llm-hub`.
4. In the VS Code terminal, run these commands from inside the `llm-hub` folder. Replace the URL with your repository URL:

```powershell
git init
git add .
git commit -m "Initial LLM Hub project"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/llm-hub.git
git push -u origin main
```

You can also use GitHub Desktop to publish the extracted project folder.

## 2. Create the Supabase project and database

1. Create a project in Supabase.
2. Open the project's **SQL Editor**.
3. Open `supabase/schema.sql` from this repository, copy the complete contents, paste them into the SQL Editor, and run the script.
4. Open **Project Settings → API** and copy the Project URL and publishable key (or legacy anon key).
5. In **Authentication → URL Configuration**, add your local and deployed website URLs to the Site URL / Redirect URLs as appropriate. For local development, use `http://localhost:3000/**`. After deploying, add your Vercel domain, such as `https://your-project.vercel.app/**`.
6. Configure email confirmation and password recovery in Supabase Auth before inviting other users.

Keep Row Level Security enabled. The SQL file creates the tables, indexes, and ownership policies used by this app.

## 3. Deploy the GitHub repository with Vercel

1. Sign in to Vercel.
2. Choose **Add New → Project** and import your `llm-hub` GitHub repository.
3. Keep the detected framework as **Next.js** and the project root as `.` (the folder containing `package.json`).
4. Before deploying, add the environment variables below in the Vercel project settings. Add them for the Production environment (and Preview if you want preview deployments to work).

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase publishable key (or legacy anon key) |
| `LLM_KEY_ENCRYPTION_SECRET` | A newly generated base64-encoded 32-byte secret |

Generate the encryption secret on your own computer with PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Copy the output directly into Vercel's `LLM_KEY_ENCRYPTION_SECRET` environment variable. **Do not commit this value to GitHub and do not share it in chat.** Keep a secure backup: if you lose it, stored provider keys cannot be decrypted.

5. Click **Deploy**. Once deployment finishes, copy the Vercel URL and add it to Supabase Auth's allowed redirect URLs as described above.
6. Open the deployed URL, create an account, and sign in.

Vercel automatically builds a new deployment whenever you push changes to the connected GitHub branch.

## 4. Run locally in VS Code (optional)

From the project folder:

```powershell
npm install
Copy-Item .env.example .env.local
```

Edit `.env.local` and fill in the same Supabase values and a locally generated encryption secret:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
LLM_KEY_ENCRYPTION_SECRET=YOUR_BASE64_32_BYTE_SECRET
```

Then start the development server:

```powershell
npm run dev
```

Open `http://localhost:3000`.

## 5. Connect an AI provider

1. Sign in to LLM Hub.
2. Click **Add connection** / **LLM connections**.
3. Give the connection a name, choose OpenAI, Anthropic, or OpenRouter, and paste your provider API key.
4. Click **Test & save connection**. The server checks the key against the provider's models endpoint before storing it.
5. Select the saved connection and an available model above the message composer.
6. Start chatting. Conversations are saved to your Supabase database.

A single provider connection can be used with different models. Users pay their chosen AI provider directly for usage; LLM Hub does not include provider credits.

## Supported provider adapters

- **OpenAI:** model list and Chat Completions endpoint
- **Anthropic:** model list and Messages endpoint
- **OpenRouter:** model list and OpenAI-compatible Chat Completions endpoint

Model availability depends on the provider account and can change. The app retrieves model IDs from the provider instead of maintaining a fixed catalogue.

## Project structure

```text
llm-hub/
├── src/
│   ├── app/
│   │   ├── api/             # Authenticated server routes for chats and providers
│   │   ├── app/             # Signed-in workspace route
│   │   ├── login/           # Sign-in page
│   │   ├── register/        # Registration page
│   │   ├── app-shell.tsx    # Main chat interface
│   │   └── globals.css      # Application styling
│   └── lib/
│       ├── encryption.ts    # AES-256-GCM encryption for provider API keys
│       ├── providers.ts     # OpenAI, Anthropic, and OpenRouter adapters
│       └── supabase/        # Browser and server Supabase clients
├── supabase/
│   └── schema.sql           # Database tables and Row Level Security policies
├── .env.example
├── package.json
└── README.md
```

## Security and launch checklist

This is an early MVP starter, not a security-audited production service. Before opening registration to the public:

- Add rate limits and abuse prevention to authentication and provider routes.
- Add request timeouts, stricter provider error handling, and per-user usage limits.
- Set up password recovery, email confirmation, and stronger account protection.
- Review the API routes, Supabase RLS policies, and key management with a security-minded developer.
- Back up `LLM_KEY_ENCRYPTION_SECRET` securely and test a recovery procedure.
- Use HTTPS only and ensure deployment logs never record request bodies or API keys.
- Add Terms of Service, Privacy Policy, and clear provider-billing disclosures.
- Consider a managed KMS/secret vault for production key management.

Never commit `.env.local`, provider API keys, Supabase service-role keys, or the encryption secret.
