# Shift Change

A teacher-paced career skills game for grades 9–10. The teacher shares a browser on the TV. Each student joins from an iPad with a six-digit code and receives a crew name. Solo study works at the same address, anytime the service is running.

## Put the game on GitHub and Render

1. Unzip the download. Create an empty repository in your GitHub account, for example `shift-change`.
2. In that repository, use the **uploading an existing file** link or **Add file → Upload files**. Drag in the **contents** of the extracted game folder, including the `public` and `test` folders. Commit the upload. When you open the repository, you should see `render.yaml`, `package.json`, and `server.js` at the top level.
3. In the Render dashboard, choose **New → Blueprint**. Connect GitHub, select the game repository and its branch, and choose **Deploy Blueprint**. The included blueprint configures one free Node web service. The game needs no database, API keys, or secrets.
4. Open the web service's HTTPS address from its Render dashboard. Bookmark it on the teacher computer and iPads. A successful deployment shows the **Clock in. Game on.** screen.

On a free instance, open the site before class to give it time to wake. The game keeps live rooms in memory. Use one running instance. A server restart, redeploy, or spin-down ends its rooms. A browser refresh in the same tab restores a player's pass and answers while the room exists.

Render references: [Blueprint setup](https://render.com/docs/infrastructure-as-code) and [free instance behavior](https://render.com/docs/free).

## Host your first shift

1. On the teacher computer, choose **Set up a game**. Pick 6, 12, or all 30 clues. The shorter shifts sample every topic. Open the room and mirror that browser window to the TV.
2. On each iPad, scan the QR code on the TV and tap **Join**, or open the same site in Safari and type the room code. The host can also copy a link that fills in the code. Students can recognize their assigned crew names in the lobby.
3. Once the class has joined, select **Start the shift**. Each clue includes a workplace photo, a short piece of workplace text, and three choices. Students may tap **Listen** on browsers with speech synthesis. Headphones let each student replay a clue privately. At the TV, the teacher can also read it aloud.
4. The host sees the number of locked-in answers. Choose **Reveal answer** when ready, discuss the one-sentence explanation, then advance. The class can take as long as it needs.
5. At the end, show the crew timecard and leaderboard. Each iPad shows its player's place and terms to review.

Each correct answer earns **100 points**. Once per game, a player can arm **Power Punch** before tapping an answer. A correct punched answer earns **200 points**. A missed punch earns zero and uses the punch. If at least half the class answers correctly, everyone earns a crew stamp together. Equal scores share the same place. Answer speed has no effect on points.

## Study for the S1 final

Choose **Start studying** from the home screen. Select one topic for a four- to six-question set, or mix all 30 terms. After each choice, the game shows the answer and explains it. At the end, **Practice missed terms** repeats just those clues with shuffled choices. Solo practice starts fresh when its tab reloads.

| Topic | Terms |
| --- | --- |
| Find your fit | Interest inventory, strengths, career, job search, networking |
| Read the listing | Job posting, job description, qualifications, duties, benefits |
| Build your application | Application, resume, contact information, reference, experience |
| Meet the manager | Interview, mock interview, body language, eye contact, first impression, thank-you note |
| Work with a crew | Teamwork, communication, soft skill, hard skill, dependable |
| Plan your shifts | Availability, wage, part-time, full-time |

## Run locally

Use Node.js 22 or 24. From the repository folder run:

```sh
npm ci
npm test
npm start
```

Open `http://localhost:3000` in the teacher's browser. For a networked trial, iPads on the same Wi-Fi can open `http://YOUR-COMPUTERS-LAN-IP:3000` if the school network allows device-to-device access. On Render, all devices use the site's HTTPS address. To simulate a student on one computer, open the site in a separate private browser window.

## Classroom details

- Use the same browser tab after a refresh or Wi-Fi interruption. Each tab holds its own private room pass in session storage. Reloading the host tab resumes control. New players can join while the lobby is open.
- The game requests no student accounts or real names. Up to 100 generated crew names are available per room. Starting another room makes a separate class game.
- Leave all 30 question IDs unique when editing `bank.json`. Each entry has a scene, prompt, correct term, two distractors, and teaching note. The IDs match the original bingo clue numbers. `public/groups.json` defines the six topic names and image descriptions.
- The six AI-generated workplace photos are bundled in `public/photos`. The app serves its own images, styles, and scripts. Room QR codes are generated locally with the bundled QRCode library by Kazuhiko Arase (`vendor/qr`).
- The separate teacher key and student exam are classroom handouts. The deployable game archive contains only game content.
