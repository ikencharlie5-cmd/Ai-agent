# Content Agent

An AI agent that makes low-poly 3D story Shorts by itself: writes the story, voices it (ElevenLabs),
builds the scenes (Mini3D models + three.js), renders the video with captions, posts it to YouTube Shorts
(Composio), checks how it did, and learns from it.

Open this repo in **Claude Code** and say **"make the next video"** (or `/next-video`).
Watch it work on the dashboard: `https://<your-github-name>.github.io/Ai-agent/`

## One-time setup
1. **Dashboard:** GitHub → this repo → Settings → Pages → Source: *Deploy from a branch* → `main` / `/docs` → Save.
2. **ElevenLabs:** get an API key (Profile → API keys) and pick a voice id (Voices → ⋯ → Copy voice ID).
   In Claude Code on the web, add them as environment variables `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`
   in the environment settings. Make sure network access allows `api.elevenlabs.io`.
   Locally, you can put them in `.env` (see `.env.example`) instead.
3. **Composio (posting + stats):** in Composio, connect your YouTube channel, then add Composio's MCP server
   to Claude Code (Composio shows the exact command/URL). Keep that URL private. It's a key.
4. Run `npm install`.

## Commands
```
node pipeline/make.mjs videos/<slug>             # voice + render
node pipeline/render.mjs videos/<slug> --stills  # one picture per scene (fast check)
node pipeline/render.mjs videos/<slug> --silent  # render without voice (testing)
node pipeline/dashboard.mjs                      # rebuild dashboard data
```
