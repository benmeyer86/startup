# Solitaire Daily

[My Notes](notes.md)

A brief description of the application here.

### Elevator pitch

A daily solitaire puzzle where everyone gets the same deal. You have one attempt, that's all until tomorrow. Zero potential for endless time-wasting. Compare your time and move count to others around the world.

### Design

```mermaid
sequenceDiagram
    actor Player 1
    actor Player 2
    actor Player 3
    Player 1->>Server: Game completed: 86 moves, 10:05
    Server -->>Player 2: Player 1 - 4th place 86 moves, 11th place 10:05
    Server -->>Player 3: Player 1 - 4th place 86 moves, 11th place 10:05
```

### Key features

- One attempt per day per user
- Every player plays the same random deal
- Compare your time and move count with other players, updated in real-time

### Technologies

I am going to use the required technologies in the following ways.

- **HTML** - Framework for main page and login page
- **CSS** - Design and decoration (cards, UI style, card movement/flip animation, etc.)
- **React** - Login, game-state handling, user interaction with cards, game display changes, 
- **Service** - Backend endpoints for:
      Account creation/login/logout
      Submitting your time and move count on game completion
      Get scores and move counts for after game statistics
      Check if the user has played today's game yet
      Daily quotes from https://zenquotes.io/
- **DB/Login** - Stores account info, completion times, move counts, game completion for today and past days
- **WebSocket** - Live leaderboard and statistics

## 🚀 Specification Deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Git commit requirement)
- [x] Proper use of Markdown
- [x] A concise and compelling elevator pitch
- [x] Description of key features
- [x] Description of how you will use each technology including your 3rd party API and use of WebSocket
- [x] One or more rough sketches of your application. Images must be embedded in this file using Markdown image references.

## 🚀 AWS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Rented EC2 server**
- [x] **Leased domain name**
- [x] **Server accessible** from my domain: [https://solitairedaily.click](https://solitairedaily.click)

## 🚀 HTML deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **HTML pages** - Created Main (index.html), Login, and Stats pages
- [x] **Proper HTML element usage** - Proper use of head, header, nav, main, body, p, a, h1-2, img, footer, and more
- [x] **Links** - Temporary links, will be replaced by a dropdown menu in JS
- [x] **Text**
- [x] **3rd party API placeholder** - Placeholder for zenquotes on login.html
- [x] **Images** - Placeholder solitaire game image + default account image
- [x] **Login placeholder** - Placeholder form/input fields
- [x] **DB data placeholder** - on stats.html
- [x] **WebSocket placeholder** - on index.html and stats.html

## 🚀 CSS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Visually appealing colors and layout. No overflowing elements.** - Created a color palette with figma and used AI to apply it. 
- [x] **Use of a CSS framework** - Bootstrap container class (& others) used extensively
- [x] **All visual elements styled using CSS**
- [x] **Responsive to window resizing using flexbox and/or grid display** Flexbox, Grid, Bootstrap containers used for display sizing/layout.
- [x] **Use of a imported font** - Nunito font imported from Google Fonts
- [x] **Use of different types of selectors including element, class, ID, and pseudo selectors** All 4 types used at least once. Most are plain element selectors (after removing redundant classes added by AI)

## 🚀 React part 1: Routing deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Bundled using Vite**
- [x] **Components** - Login, Play, Stats components
- [x] **Router**

## 🚀 React part 2: Reactivity deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **All functionality implemented or mocked out**
- [x] **Hooks** 

## 🚀 Service deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Node.js/Express HTTP service** 
- [x] **Static middleware for frontend** 
- [x] **Calls to third party endpoints** 
- [x] **Backend service endpoints** 
- [x] **Frontend calls service endpoints** 
- [x] **Supports registration, login, logout, and restricted endpoint** 
- [x] **Uses BCrypt to hash passwords** .

## 🚀 DB deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Stores data in MongoDB**
- [x] **Stores credentials in MongoDB**

## 🚀 WebSocket deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Backend listens for WebSocket connection** - The service accepts leaderboard requests at `/ws/leaderboard`.
- [x] **Frontend makes WebSocket connection** - The stats page opens separate connections for fewest-moves and fastest-time leaderboards.
- [x] **Data sent over WebSocket connection** - The service sends today's top five and the logged-in player's placement when outside the top five.
- [x] **WebSocket data displayed** - Both leaderboards are rendered on the stats page and update when a new game score is submitted.
- [ ] **Application is fully functional** - I did not complete this part of the deliverable.
