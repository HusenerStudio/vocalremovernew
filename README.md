# UVR5 Web Vocal Remover

A simple web interface to separate vocals and instrumentals:
- Fast local mode: center-cancellation (no ML, instant, lower quality).
- High-quality cloud mode: calls a UVR/Demucs-like model via Replicate API.

## Getting Started

1. Install dependencies:
   - `npm install`

2. Start the frontend dev server:
   - `npm run dev`

3. Optional: Configure cloud UVR5 backend
   - Copy `.env.example` to `.env` and set `REPLICATE_API_TOKEN`.
   - `npm run server`
   - The frontend proxies `/api` to `http://localhost:3001`.

Upload an audio file, try Fast Local, or use High-Quality UVR5 if the server is running.

## Notes

- Center cancellation works best on stereo mixes with centered vocals.
- Cloud separation quality depends on the selected model; the sample uses a Demucs variant. Swap the model slug in `server/index.js` to your preferred UVR5-compatible model.