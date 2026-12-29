# Project Migration Hub

/skill:migrate-external-project Source: code archive. Migrate the attached project into Lovable.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://project-migration-hub-21.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7b6775d4-2a86-4ba4-8d40-7e4be592b6ba).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Deploy to Vercel

This project is a TanStack Start application with server routes. Vercel is configured through `vite.config.ts` using Nitro's `vercel` preset.

1. Push the project to a GitHub, GitLab, or Bitbucket repository.
2. Import the repository in Vercel:
   - Framework preset: **Other**
   - Build command: `npm run build`
   - Install command: `npm install`
   - Output directory: leave blank
3. Add these environment variables in Vercel Project Settings:

   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`

   Use the same Supabase project URL and publishable key for both pairs.
4. Redeploy the project after adding the variables.

For features that call Lovable/Hostinger server integrations, also add the service variables managed for that environment, such as `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `UDC_HOSTINGER_MAIL_API_KEY`, and `LOVABLE_CRON_SECRET` where applicable. Never add a service-role or API key to a `VITE_` variable.

Before pushing, verify the production build:

```sh
npm run build
npx vercel deploy --prebuilt
```
