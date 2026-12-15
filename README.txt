EVERGREEN CHRISTMAS — EXPRESS VERSION (NO NETLIFY)

PROJECT FILES
- server.js: website backend, greeting creation, link loading, admin login and delete.
- public/index.html: Christmas website and recipient greeting experience.
- public/admin.html: private admin dashboard.
- public/uploads/: uploaded recipient pictures.
- data/greetings.json: locally stored greeting records (created automatically).

FIRST-TIME SETUP (WINDOWS / VS CODE)
1. Extract this ZIP to a normal folder, for example Desktop\EVERGREEN-CHRISTMAS.
2. Open that folder in VS Code.
3. Open Terminal > New Terminal.
4. Run: npm install
5. In the project folder, make a copy of .env.example and name the copy .env
6. Open .env and replace choose-a-private-password-here with a password you choose.
   Also replace the SESSION_SECRET with a long private random value.
7. Save .env.
8. Run: npm run dev
9. Open the website: http://localhost:3000
10. Open the admin dashboard: http://localhost:3000/admin.html
11. Sign in with the password you placed in .env.

IMPORTANT
- Do NOT use VS Code Live Server for this project. It must be started with npm run dev.
- Keep the terminal window running while testing the website.
- Do not share your .env file or admin password.
- This version stores greetings and photos on the computer running the server. It is suitable for local testing. When you are ready to publish, we must choose a host with persistent storage (or attach a persistent disk/database). Otherwise uploaded greetings may not be shared reliably across visitors or survive a host restart.
- There is no Netlify configuration and no Netlify functions folder in this project.
