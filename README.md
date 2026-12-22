# Nexus Experts Studio

Create private AI experts, connect them to a shared knowledge base, and get answers in text, mind maps, tables, graphs, or worked examples. Expert instructions and recent feedback guide each answer. Retrieved passages provide context from the sources assigned to that expert.

## Run locally

Use Node.js 22, npm, a Supabase project, and a Gemini Developer API key.

1. Run `npm ci --cache ./.npm-cache` from this directory.
2. Apply [supabase/schema.sql](supabase/schema.sql) once in the Supabase SQL Editor for a fresh project. The schema requires pgvector with `halfvec` support (0.7 or newer).
3. Copy `.env.example` to `.env.local` and fill in the four values. The URL and anon key are public client configuration. Keep the service role and Gemini keys on the server.
4. In Supabase Auth URL Configuration, set the Site URL to `http://localhost:3005` for local development and add `http://localhost:3005/auth/confirm` to the redirect allow list.
5. Run `npm run dev` and open [localhost:3005](http://localhost:3005).

If email confirmation is enabled, open the default signup link in the browser that started signup. To support confirmation from another browser, use this URL in the Supabase **Confirm signup** email template, keeping the template’s existing link text.

```text
{{ .RedirectTo }}?token_hash={{ .TokenHash }}
```

## Use the studio

- Create an expert and describe how it should answer.
- Add a knowledge source and select its experts. Update access from the source list without reprocessing the file.
- Open an expert chat and select a response format before sending. Drag mind map nodes, pan the canvas, and zoom with a mouse or touch gesture. Charts and mind maps also include a text or data view.
- Use **True**, **False**, **Ignore**, or **Remarque** to evaluate a reply. Recent **False** ratings and **Remarque** notes are added to later requests for the same expert.

## Storage and model behavior

- The app stores extracted text, half-precision embeddings, source metadata, and chat history in Postgres. Shared sources are indexed once. Uploaded files and compressed images are processed in memory. Images are sent to Gemini for OCR and a description, then only the resulting text is saved.
- Documents can be up to 4 MB and 240,000 extracted characters. PDFs must have selectable text and may contain up to 150 pages. For a scanned page, upload it as an image. Notes can be up to 40,000 characters. Chat and knowledge images are converted to JPEG in the browser, with a maximum dimension of 1600 px and a maximum file size of 850 KB. HEIC and HEIF require browser decoding support.
- Each account can retain 100 knowledge sources, 2,500 chunks, and 1,000 stored messages. It can submit up to 60 AI requests per UTC day. Monitor aggregate database size and Gemini usage when opening signup to more users. One request can use multiple Gemini operations.
- Chat and image extraction use `gemini-3.5-flash-lite` with `gemini-3.8-flash` as a fallback for model or request compatibility errors. Ingestion and retrieval both use `gemini-embedding-2` at 768 dimensions. Chat can continue without knowledge citations if retrieval is unavailable. See the [Gemini model catalog](https://ai.google.dev/gemini-api/docs/models) and [embedding compatibility](https://ai.google.dev/gemini-api/docs/embeddings#migration).

## Deploy on Vercel

1. Push the project and lockfile to GitHub. The example environment file has blank values. Keep populated `.env.local` files local.
2. Import the repo in Vercel using the Next.js preset and Node.js 22. Add the same four environment variables in the project settings for each deployed environment.
3. In Supabase Auth, set the production Site URL and allow the production `/auth/confirm` URL. Keep the local callback in the allow list if you also develop locally.
4. Run `npm run typecheck` and `npm run build` before deploying. Verify signup, source ingestion, chat, and feedback in the deployed environment.
