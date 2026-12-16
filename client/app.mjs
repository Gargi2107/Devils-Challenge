import { ROUNDS, ACHIEVEMENTS, newGame, completeRound, skipRound, buyHint, transact, actionCost, isEliminated, patternPuzzle, numberPuzzle, saveGame, loadGame, gameSaveKey } from "./engine.mjs?v=54";

const app = document.querySelector("#app");
const toastEl = document.querySelector("#toast");
const modalRoot = document.querySelector("#modal-root");
let state = null;
let view = "landing";
let username = null;
let authMode = "login";
let authBusy = false;
let active = null, startTime = 0, mistakes = 0, hints = 0;
let challengeHistoryActive = false;
const icons = { piece: "◈", lock: "⌾", check: "✓", eye: "◉", time: "◷" };
const persist = () => { if (state && username) saveGame(localStorage, state, username); saveAttempt(); };
const attemptKey = () => "devils-challenge-active-round:" + username.toLowerCase();

function saveAttempt() {
  if (!username) return;
  try {
    if (!active || isEliminated(state)) sessionStorage.removeItem(attemptKey());
    else sessionStorage.setItem(attemptKey(), JSON.stringify({
      username, campaign: state.startedAt, active, startTime, mistakes, hints
    }));
  } catch {}
}

function loadAttempt() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(attemptKey()));
    if (saved?.username === username && saved.campaign === state?.startedAt && saved.active && !isEliminated(state)) return saved;
  } catch {}
  return null;
}
let toastTimer;
const toast = (msg,type="info",title="") => { clearTimeout(toastTimer);toastEl.className="";toastEl.innerHTML=`<span class="toast-icon">${type==="danger"?"!":"◇"}</span><span class="toast-copy">${title?`<b>${title}</b>`:""}<small>${msg}</small></span>`;toastEl.classList.add("show",type);toastTimer=setTimeout(() => toastEl.classList.remove("show"),type==="danger"?3600:2400); };
const esc = s => String(s).replace(/[&<>\"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

const volumeKey = "devils-challenge-volume";
function loadVolume() {
  try {
    const stored = localStorage.getItem(volumeKey);
    if (stored !== null && Number.isFinite(Number(stored))) return Math.max(0, Math.min(1, Number(stored)));
  } catch {}
  return 1;
}

const audioEngine={
  volume: loadVolume(),
  mediaLevels: new Map(),
  currentEffect: null,
  applyMediaLevel(media, level) {
    const duck = media === this.currentTrack && this.currentEffect ? .18 : 1;
    media.volume = level * this.volume * duck;
  },
  setMediaLevel(media, level) {
    this.mediaLevels.set(media, level);
    this.applyMediaLevel(media, level);
  },
  releaseMedia(media) {
    media.pause();
    media.currentTime = 0;
    this.mediaLevels.delete(media);
  },
  setVolume(volume) {
    this.volume = volume;
    if (this.master) this.master.gain.value = .09 * volume;
    for (const [media, level] of this.mediaLevels) this.applyMediaLevel(media, level);
  },
  context:null,master:null,enabled:state?.settings?.sound??true,currentTrack:null,currentScene:null,
  tracks:{entry:"./audio_effects/before_dashboard.mp3",campaign:"./audio_effects/dashboard.mp3",round:"./audio_effects/playing_arena.mp3",finale:"./audio_effects/Epic_final-round_rea_%231-1795210359973.mp3"},
  effects:{stageClear:"./audio_effects/stage_correct_answer.mp3",correct:"./audio_effects/correct_answer.mp3",elimination:"./audio_effects/elimination.mp3"},
  start(){if(!this.enabled)return;if(!this.context){const AudioContext=window.AudioContext||window.webkitAudioContext;if(AudioContext){this.context=new AudioContext();this.master=this.context.createGain();this.master.gain.value=.09*this.volume;this.master.connect(this.context.destination);}}this.context?.resume();},
  setScene(scene) {
    const source = this.tracks[scene];
    this.currentScene = scene;
    if (!source) {
      if (this.currentTrack) this.releaseMedia(this.currentTrack);
      this.currentTrack = null;
      return;
    }
    if (!this.enabled) return;
    this.start();
    if (this.currentTrack?.dataset.scene !== scene) {
      if (this.currentTrack) this.releaseMedia(this.currentTrack);
      const music = new Audio(source);
      music.dataset.scene = scene;
      music.loop = true;
      music.preload = "auto";
      this.currentTrack = music;
      this.setMediaLevel(music, .42);
    }
    this.currentTrack.play().catch(() => {});
  },
  clearEffect() {
    const effect = this.currentEffect;
    if (!effect) return;
    this.currentEffect = null;
    this.releaseMedia(effect);
    if (this.currentTrack) this.applyMediaLevel(this.currentTrack, .42);
  },
  stop() {
    this.clearEffect();
    if (this.currentTrack) this.releaseMedia(this.currentTrack);
    this.currentTrack = null;
    this.context?.close();
    this.context = null;
    this.master = null;
  },
  playFileEffect(name) {
    if (!this.enabled || !this.effects[name]) return;
    this.clearEffect();
    const effect = new Audio(this.effects[name]);
    this.currentEffect = effect;
    this.setMediaLevel(effect, .82);
    if (this.currentTrack) this.applyMediaLevel(this.currentTrack, .42);
    const done = () => {
      if (this.currentEffect === effect) this.clearEffect();
    };
    effect.addEventListener("ended", done, { once: true });
    effect.play().catch(done);
  },
  cue(type="select"){if(!this.enabled)return;this.start();if(!this.context||!this.master)return;const now=this.context.currentTime,osc=this.context.createOscillator(),gain=this.context.createGain(),settings={select:[220,330,.08],wrong:[150,70,.32],danger:[90,45,.65],victory:[392,784,1.1]}[type]||[220,330,.08];osc.type=type==="wrong"||type==="danger"?"sawtooth":"sine";osc.frequency.setValueAtTime(settings[0],now);osc.frequency.exponentialRampToValueAtTime(settings[1],now+settings[2]);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.22,now+.02);gain.gain.exponentialRampToValueAtTime(.0001,now+settings[2]);osc.connect(gain).connect(this.master);osc.start(now);osc.stop(now+settings[2]+.02);}
};

function showModal({eyebrow="DECISION REQUIRED",title,message,confirmText="Confirm",cancelText="Cancel",danger=false,input=false,help=false}){
  return new Promise(resolve=>{modalRoot.innerHTML=`<div class="modal-backdrop"><section class="decision-modal${help?" help-modal":""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">${help?"":`<div class="eyebrow">${eyebrow}</div><div class="modal-sigil">${danger?"!":"◇"}</div>`}<h2 id="modal-title">${title}</h2><div class="modal-message">${message}</div>${input?`<label for="modal-input">Player name</label><input id="modal-input" maxlength="24" autocomplete="nickname" placeholder="Enter your name">`:""}<div class="modal-actions ${cancelText?"":"single"}">${cancelText?`<button class="secondary" data-modal-cancel>${cancelText}</button>`:""}<button class="primary ${danger?"danger-action":""}" data-modal-confirm>${confirmText}</button></div></section></div>`;const inputEl=modalRoot.querySelector("#modal-input");inputEl?.focus();const finish=value=>{modalRoot.innerHTML="";resolve(value)};const cancel=modalRoot.querySelector("[data-modal-cancel]");if(cancel)cancel.onclick=()=>finish(null);modalRoot.querySelector("[data-modal-confirm]").onclick=()=>finish(input?(inputEl.value.trim()||"Player"):true);inputEl?.addEventListener("keydown",e=>{if(e.key==="Enter")finish(inputEl.value.trim()||"Player")});});
}
const confirmSpend=(title,message,cost)=>showModal({title,message:`${message} This decision costs ${cost} PIECE${cost===1?"":"S"}.`,confirmText:`Spend ${cost} PIECE${cost===1?"":"S"}`,danger:true});

function playOpening(name) {
  const script = [
    ["scene", "A voicemail from your own number led you to the service stairs beneath the last train stop. It was dated tomorrow."],
    ["scene", "The door locks behind you. A red light comes on above the stairs."],
    ["player", "Who sent the message?"],
    ["host", `You did, ${name}. We record that part at the end.`],
    ["player", "Open the door."],
    ["host", "Get through eight chambers and I will open it. Check your hand. That one PIECE is your life."],
    ["host", "Mistakes, hints, and retreat can cost you. At zero PIECES, you die."]
  ];
  const speakers = { scene: "", player: name, host: "The Host" };
  return new Promise(resolve => {
    document.body.classList.add("opening-active");
    app.innerHTML = `<main class="opening-scene" aria-label="Opening scene">
      <div class="opening-art" role="img" aria-label="The player faces a masked host inside a dark underground station."></div>
      <div class="opening-dialogue">
        <div class="opening-subtitle" aria-live="polite"></div>
        <div class="opening-actions">
          <button type="button" class="text-btn" data-opening-skip>Skip intro</button>
          <button type="button" class="primary" data-opening-next>Continue</button>
        </div>
      </div>
    </main>`;
    const scene = app.querySelector(".opening-scene");
    const subtitle = scene.querySelector(".opening-subtitle");
    const next = scene.querySelector("[data-opening-next]");
    let index = 0;
    function showLine() {
      const [speaker, message] = script[index];
      scene.dataset.speaker = speaker;
      const line = document.createElement("div");
      line.className = "opening-line";
      if (speakers[speaker]) {
        const label = document.createElement("p");
        label.className = "opening-speaker";
        label.textContent = speakers[speaker];
        line.append(label);
      }
      const text = document.createElement("p");
      text.textContent = message;
      line.append(text);
      subtitle.replaceChildren(line);
      next.textContent = index === script.length - 1 ? "Face the challenge" : "Continue";
    }
    function finishOpening() {
      document.body.classList.remove("opening-active");
      resolve();
    }
    next.onclick = () => {
      if (index === script.length - 1) finishOpening();
      else { index++; showLine(); }
    };
    scene.querySelector("[data-opening-skip]").onclick = finishOpening;
    showLine();
    next.focus({ preventScroll: true });
  });
}

async function authRequest(action, data) {
  const response = await fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The sign-in server is unavailable. Check that the updated game server is running.");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.username;
}

function showAuth(name = "", error = "") {
  const registering = authMode === "register";
  const title = registering ? "Create account" : "Sign in";
  app.innerHTML = shell(`<section class="auth-panel" aria-labelledby="auth-title">
    <h1 id="auth-title">${title}</h1>
    <form id="auth-form">
      <label for="auth-username">Username</label>
      <input id="auth-username" name="username" autocomplete="username" value="${esc(name)}" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" spellcheck="false">
      <label for="auth-password">Password</label>
      <input id="auth-password" name="password" type="password" autocomplete="${registering ? "new-password" : "current-password"}" required minlength="8" maxlength="128">
      ${registering ? '<small>Use 3–24 letters, numbers, or underscores for your username and at least 8 characters for your password. Accounts last until the server restarts.</small>' : ""}
      <p class="auth-error" role="alert">${esc(error)}</p>
      <button class="primary" type="submit">${title}</button>
    </form>
    <button class="text-btn" type="button" data-auth-switch>${registering ? "Already have an account? Sign in" : "Create an account"}</button>
  </section>`, true);
}

function enterAccount(name) {
  username = name;
  state = loadGame(localStorage, username);
  audioEngine.enabled = state?.settings?.sound ?? true;
  view = state ? "dashboard" : "landing";
  const saved = loadAttempt();
  if (saved) resumeAttempt(saved);
  else render();
}

async function resumeAttempt(saved) {
  ({ active, startTime, mistakes, hints } = saved);
  active.finalRevealPending = false;
  app.innerHTML = shell("", true);
  const cost = actionCost(isFreePractice(), 1);
  const resume = await showModal({
    eyebrow: "CHAMBER INTERRUPTED",
    title: "Continue this round?",
    message: `<p>Your attempt in <strong>${ROUNDS[active.id - 1].title}</strong> is still active.</p><p>${cost ? "Leaving costs 1 PIECE." + (state.pieces === 1 ? " Spending your last PIECE will eliminate you." : "") : "You can leave practice for free."}</p>`,
    confirmText: "Continue round",
    cancelText: cost ? "Leave · 1 PIECE" : "Leave practice"
  });
  challengeHistoryActive = Boolean(history.state?.challengeGuard);
  if (!resume) { await leaveChallenge(false, true); return; }
  enterChallenge();
}

async function checkSession() {
  app.innerHTML = shell('<p class="auth-panel" role="status">Checking sign-in…</p>', true);
  try {
    const name = await authRequest("session");
    if (name) enterAccount(name);
    else showAuth();
  } catch (error) {
    showAuth("", error.message);
  }
}

function shell(content, compact=false) {
  return `<div class="noise"></div><div class="vignette"></div><header class="topbar"><button class="brand" data-go="dashboard"><span class="sigil">Δ</span><span>THE DEVIL'S <b>CHALLENGE</b></span></button><div class="top-actions">${state ? `<div class="balance"><span>${icons.piece}</span><strong>${state.pieces}</strong> PIECES</div>` : ""}${username ? `${active ? "" : '<button class="text-btn sign-out" data-logout>Sign out</button>'}` : ""}</div></header><main class="${compact ? "game-main" : "main"}">${content}</main>${username ? `<div class="music-controls" role="group" aria-label="Music controls"><input class="volume-slider" data-volume type="range" min="0" max="100" step="1" value="${Math.round(audioEngine.volume*100)}" aria-label="Sound volume" title="Sound volume"><button class="sound-toggle" data-sound aria-label="Toggle sound">${audioEngine.enabled?"♪":"♩"}</button></div>` : ""}`;
}

function landing() {
  audioEngine.setScene("entry");
  app.innerHTML = shell(`<section class="hero"><div class="eyebrow">AN ORIGINAL SURVIVAL GAME</div><div class="hero-mark">Δ</div><h1>THE DEVIL'S<br><em>CHALLENGE</em></h1><p class="tagline">Think Smart. Play Bold. Survive the Game.</p><p class="lede">Eight chambers. One piece. One mind between victory and elimination.</p><div class="hero-actions"><button class="primary" id="new-game">Start new game</button>${state ? `<button class="secondary" data-go="dashboard">Continue challenge</button>` : ""}<button class="text-btn" id="how">How to play</button></div></section>`, true);
}

function dashboard() {
  audioEngine.setScene("campaign");
  const pct = state.completed.length / 8 * 100;
  app.innerHTML = shell(`<section class="dashboard-head"><div><div class="eyebrow">THE CHALLENGE</div><h2>Welcome, ${esc(state.name)}.</h2><p>Every solved chamber brings you closer to the final game.</p></div><button class="primary" data-round="${state.currentRound}">${state.completed.length ? "Continue challenge" : "Enter Round 1"}</button></section><section class="stats economy-stats"><article><span>Challenge progress</span><strong>${state.completed.length}<small>/8 rounds</small></strong><div class="progress"><i style="width:${pct}%"></i></div></article><article><span>Piece balance</span><strong class="gold">${icons.piece} ${state.pieces}</strong><small>The only currency that matters</small></article></section><section><div class="section-title"><div><div class="eyebrow">THE CHAMBERS</div><h3>Eight battles of the mind</h3></div><button class="text-btn" id="reset">Reset progress</button></div><div class="round-grid">${ROUNDS.map(roundCard).join("")}</div></section>${achievementPanel()}`);
}

function elimination() {
  saveAttempt();
  clearInterval(timerHandle);
  audioEngine.setScene("elimination");
  document.body.className="elimination-state";audioEngine.playFileEffect("elimination");audioEngine.cue("danger");
  app.innerHTML = shell(`<section class="results eliminated ending-screen"><div class="elimination-rings"><div class="result-mark">×</div></div><div class="eyebrow">SURVIVAL PROTOCOL FAILED</div><h1>You Are Eliminated</h1><p>You have been eliminated from The Devil's Challenge. Every PIECE is gone, and the chamber has closed.</p><div class="verdict">THE GAME REMEMBERS EVERY DECISION</div><button class="primary danger-action" id="elimination-home">Return to homepage</button></section>`,true);
}

function victory(){
  document.body.className="victory-state";audioEngine.setScene("finale");audioEngine.cue("victory");
  app.innerHTML=shell(`<section class="results victory ending-screen"><div class="victory-crown">✦</div><div class="eyebrow">THE FINAL CHAMBER HAS FALLEN</div><h1>Challenge Conquered</h1><p>${esc(state.name)}, the doors have opened. You survived what was designed to destroy you.</p><div class="victory-declaration"><span>YOU HAVE COMPLETED</span><b>THE DEVIL'S CHALLENGE</b></div><div class="hero-actions"><button class="primary" data-go="landing">Replay</button></div></section>`,true);
}

function roundCard(r) {
  const done = state.completed.includes(r.id), skipped = (state.skipped??[]).includes(r.id), open = r.id <= state.currentRound;
  return `<article class="round-card ${!open?"locked":""} ${done?"done":""} ${skipped?"skipped":""}"><div class="round-number">0${r.id}</div><div class="round-status">${done ? icons.check+" COMPLETE" : skipped ? "SKIPPED" : open ? "UNLOCKED" : icons.lock+" LOCKED"}</div><h4>${r.title}</h4><p>${r.brief}</p><div class="meta"><span>${r.difficulty}</span>${r.reward ? `<span>+${r.reward} ${icons.piece}</span>` : ""}</div>${open ? `<button class="card-action" data-round="${r.id}">${done ? "Review chamber" : skipped ? "Retry challenge" : "View challenge"}</button>` : ""}</article>`;
}

function achievementPanel() {
  return `<section class="achievements"><div class="section-title"><div><div class="eyebrow">RECORD OF SURVIVAL</div><h3>Achievements</h3></div></div><div class="badge-row">${Object.entries(ACHIEVEMENTS).map(([id,a])=>`<div class="badge ${state.achievements.includes(id)?"earned":""}" title="${a[1]}"><b>${state.achievements.includes(id)?"✦":"◇"}</b><span>${a[0]}</span></div>`).join("")}</div></section>`;
}

function intro(id) {
  const r = ROUNDS[id-1]; if (id > state.currentRound) return;
  audioEngine.setScene("campaign");
  app.innerHTML = shell(`<section class="intro"><div class="round-orbit"><span>ROUND</span><b>0${r.id}</b></div><div class="eyebrow">${r.difficulty.toUpperCase()} CHAMBER</div><h1>${r.title}</h1><p>${r.brief}</p><div class="rule-panel"><h3>Rules of engagement</h3><ul>${rulesFor(r.type).map(x=>`<li>${x}</li>`).join("")}</ul>${r.reward ? `<div class="reward"><span>Completion reward</span><b>+${r.reward} ${icons.piece} pieces</b></div>` : ""}</div><div class="hero-actions"><button class="primary" id="begin" data-id="${r.id}">${state.completed.includes(id)?"Replay practice":"Begin challenge"}</button><button class="secondary" data-go="dashboard">Return to dashboard</button></div></section>`, true);
}

const finalRevealCost = 2;

function rulesFor(type) { return ({ pattern:["Stage 1 is easy, Stage 2 is moderate, and Stage 3 is hard.","Enter the missing value in each evolving sequence.","Skipping a stage costs 1 piece; abandoning the challenge costs 3 pieces."], number:["Open three numerical locks: easy, moderate, then hard.","Standard order of operations applies.","Skipping a stage costs 1 piece; abandoning the challenge costs 3 pieces."], memory:["A set of numbers appears briefly, then disappears.","Choose the number that was not present from four closely matched options.","Stage 1 uses one-digit numbers, Stage 2 uses two-digit numbers, and Stage 3 uses three-digit numbers."], deduction:["Exactly one suspect tells the truth.","Study all three statements.","Name the keeper of the key."], territory:["Select exactly five cells in the 5 × 5 matrix.","Choose exactly one cell from every row and every column.","The five selected values must total the target shown."], resource:["Distribute exactly 9 temporary energy units across three systems.","Each system converts energy differently; over-investing can reduce efficiency.","Generate at least 15 intelligence to clear the challenge. You keep your PIECES."], room:["Inspect four objects in any order.","Their clues form a four-digit code.","Hints cost one piece and stay visible once purchased."], final:["Memorize every number and its position before the matrix flips.","After the flip, cards are labeled alphabetically from A onward.","Select exactly two letters whose hidden numbers add to the displayed target.","Start with a free 6-card practice grid. Then play three scored stages with 8, 9, and 12 cards.",`In a scored stage, spend ${finalRevealCost} PIECES to reveal the cards again for five seconds.`] })[type]; }

function begin(id) {
  const totals={1:3,2:3,3:3,4:1,5:1,6:1,7:1,8:4};
  active = { id, stage: 0, correct: 0, total: totals[id], revealedHints: {}, skippedStages: 0, isReplay: state.completed.includes(id) };
  startTime = Date.now();
  mistakes = hints = 0;
  enterChallenge();
}

function enterChallenge() {
  document.body.className = "in-challenge";
  audioEngine.clearEffect();
  audioEngine.setScene("round");
  if (!challengeHistoryActive) {
    history.pushState({ challengeGuard: true }, "", location.href);
    challengeHistoryActive = true;
  }
  renderGame();
}
const isFinalPractice = () => active?.id === 8 && active.stage === 0;
const isFreePractice = () => active.isReplay || isFinalPractice();
const stageNumber = () => active.id === 8 ? active.stage : active.stage + 1;

function stageTier() { return ["Easy", "Moderate", "Hard", "Final"][Math.min(active.stage, 3)]; }
function gameFrame(title, body, aside="") {
  const visibleHint = active.revealedHints?.[active.stage];
  const price=(label,cost)=>isFreePractice()?label:`${label} · ${cost} ${icons.piece}`;
  const skipStageControl=isFinalPractice()?'<button class="text-btn" id="skip-final-practice">Skip practice</button>':active.total>1&&active.id!==8?`<button class="skip-btn" id="skip-stage">${price("Skip unanswered stage",1)}</button>`:"";
  const skipChallengeControl=active.id!==8?`<button class="skip-challenge-btn" id="skip-challenge">${price("Skip challenge",3)}</button>`:"";
  const practiceNote=isFreePractice()?`<div class="practice-note">Practice actions are free</div>`:"";
  app.innerHTML = shell(`<section class="game-head"><div><div class="eyebrow">ROUND 0${active.id} · ${isFinalPractice() ? "PRACTICE STAGE" : `STAGE ${stageNumber()} · ${stageTier().toUpperCase()}${active.isReplay?" · PRACTICE":""}`}</div><h2>${title}</h2></div><div class="game-stats"><span>${icons.time} <b id="timer">00:00</b></span><span>${icons.piece} ${state.pieces}</span></div></section><section class="play-grid"><div class="play-card">${body}</div><aside><div class="tier">${isFreePractice()?"Practice":stageTier()+" stage"}</div><h4>Mission</h4><p>${ROUNDS[active.id-1].brief}</p>${aside}${visibleHint ? `<div class="visible-hint"><b>Unlocked hint</b><span>${visibleHint}</span></div>` : `<button class="hint-btn" id="hint">${price("Reveal hint",1)}</button>`}${skipStageControl}${skipChallengeControl}<button class="text-btn" data-leave>${price("Leave challenge",1)}</button>${practiceNote}</aside></section>`, true); tick();
}
let timerHandle; function tick(){ clearInterval(timerHandle); const draw=()=>{const e=Math.floor((Date.now()-startTime)/1000), el=document.querySelector("#timer");if(el)el.textContent=`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`};draw();timerHandle=setInterval(draw,1000); }

function renderGame() {
  saveAttempt();
  const id=active.id;
  if(id===1||id===2) return renderQuestion();
  if(id===8) return renderFinalGrid();
  if(id===3) return renderMemory(); if(id===4) return renderDeduction(); if(id===5) return renderTerritory(); if(id===6) return renderResource(); if(id===7) return renderRoom();
}

function renderQuestion() {
  let p;
  if(active.id===1) p=[patternPuzzle(100),{prompt:"3 · 6 · 5 · 10 · 9 · 18 · ?",answer:17,hint:"The rule alternates: multiply by two, then subtract one."},{prompt:"2 · 6 · 15 · 31 · 56 · ?",answer:92,hint:"Add consecutive squares: +4, +9, +16, +25, then +36."}][active.stage];
  else if(active.id===2) p=[numberPuzzle(200),{prompt:"If 4 → 20, 6 → 42 and 8 → 72, then 11 → ?",answer:132,hint:"Each number is multiplied by the number immediately after it."},{prompt:"Find x: (x ÷ 3) + (x ÷ 4) = 14",answer:24,hint:"Use 12 as the common denominator."}][active.stage];
  active.puzzle=p;
  gameFrame(ROUNDS[active.id-1].title, `<div class="puzzle-label">DECODE THE SIGNAL</div><div class="sequence">${p.prompt}</div><form id="answer-form" autocomplete="off"><label for="answer">Your answer</label><div class="answer-row"><input id="answer" inputmode="numeric" autocomplete="off" required autofocus><button class="primary">Lock answer</button></div></form><div class="feedback" id="feedback"></div>`);
}

function renderMemory(){
  const sets=[
    {shown:[2,4,6,8,9],answer:"5",options:[4,5,6,8],seconds:7,hint:"The missing option sat numerically between 4 and 6."},
    {shown:[12,27,34,48,63,75],answer:"38",options:[34,38,48,63],seconds:6,hint:"Three of the options were visible: 34, 48 and 63."},
    {shown:[117,243,386,524,681,795,842],answer:"368",options:[386,368,681,842],seconds:5,hint:"Watch the order of the middle digits: 386 was shown, not 368."}
  ];
  const set=sets[active.stage]; active.puzzle={answer:set.answer,hint:set.hint};
  const attempt = active;
  const stage = active.stage;
  active.previewUntil ??= Date.now() + set.seconds * 1000;
  gameFrame("Memory Vault",`<div class="puzzle-label">MEMORIZE THESE ${active.stage+1}-DIGIT NUMBERS · ${set.seconds} SECONDS</div><div class="memory-strip number-memory">${set.shown.map(x=>`<span>${x}</span>`).join("")}</div><div id="memory-input" class="hidden"><p class="center">Which number was <strong>not</strong> shown?</p><div class="memory-choices">${set.options.map(value=>`<button class="choice" data-answer="${value}">${value}</button>`).join("")}</div></div>`);
  const hideNumbers = () => {
    if (active !== attempt || active.stage !== stage) return;
    document.querySelector(".memory-strip").innerHTML = set.shown.map(() => "<span>?</span>").join("");
    document.querySelector("#memory-input").classList.remove("hidden");
  };
  const remaining = active.previewUntil - Date.now();
  if (remaining > 0) setTimeout(hideNumbers, remaining);
  else hideNumbers();
  saveAttempt();
}

function renderFinalGrid(){
  const stages=[
    {values:[4,7,8,2,6,9],target:17,answer:["C","F"],seconds:9,columns:3,hint:"Look for the two largest digits."},
    {values:[6,7,3,2,4,1,9,5],target:16,answer:["B","G"],seconds:8,columns:4,hint:"The required cards occupy different rows."},
    {values:[4,7,6,5,1,3,4,9,2],target:15,answer:["C","H"],seconds:7,columns:3,hint:"The smaller hidden value is in the first row."},
    {values:[6,3,4,5,1,2,4,6,3,9,4,1],target:14,answer:["D","J"],seconds:6,columns:4,hint:"One card is in the first row; the other is in the last row."}
  ];
  const puzzle=stages[active.stage];
  active.finalPuzzle=puzzle; active.finalSelected ??= [];
  active.puzzle={answer:puzzle.answer.join(""),hint:puzzle.hint};
  const revealPrice = isFreePractice() ? "" : ` · ${finalRevealCost} ${icons.piece}`;
  gameFrame("The Final Game",`<div class="final-status"><div><span>MEMORIZATION WINDOW</span><b>${puzzle.seconds} seconds</b></div><div id="final-target" class="concealed"><span>TARGET SUM</span><b>Hidden until flip</b></div></div><div class="final-grid" style="--final-columns:${puzzle.columns}">${puzzle.values.map((_,index)=>`<button data-final-card="${index}" disabled></button>`).join("")}</div><div id="final-prompt" class="final-prompt" role="status"></div><div class="hero-actions"><button class="secondary" id="reveal-final-cards" disabled>Reveal cards for 5 seconds${revealPrice}</button><button class="primary" id="submit-final-pair" disabled>Lock selected pair</button></div>`);
  showFinalCards(puzzle, puzzle.seconds);
}

function showFinalCards(puzzle, seconds, isReveal = false) {
  if (isReveal || active.previewUntil == null) active.previewUntil = Date.now() + seconds * 1000;
  if (isReveal) active.paidPreview = true;
  const revealTarget = () => {
    const target = document.querySelector("#final-target");
    target.classList.remove("concealed");
    target.innerHTML = `<span>TARGET SUM</span><b>${puzzle.target}</b>`;
  };
  const updateCards = visible => {
    active.finalShowing = visible;
    document.querySelectorAll("[data-final-card]").forEach((card, index) => {
      const letter = String.fromCharCode(65 + index);
      card.disabled = visible;
      card.classList.toggle("flipped", !visible);
      card.classList.toggle("selected", !visible && active.finalSelected.includes(index));
      card.innerHTML = visible
        ? `<span>${puzzle.values[index]}</span><small>Position ${letter}</small>`
        : `<span>${letter}</span><small>Hidden value</small>`;
    });
    document.querySelector("#reveal-final-cards").disabled = visible;
    document.querySelector("#submit-final-pair").disabled = visible;
    document.querySelector("#final-prompt").textContent = visible
      ? (active.paidPreview ? "The cards are visible again briefly." : "Memorize the values and their positions.")
      : "Select the two cards whose hidden numbers add to the target.";
  };
  const hideCards = () => {
    if (active?.finalPuzzle !== puzzle) return;
    updateCards(false);
    revealTarget();
  };
  const remaining = active.previewUntil - Date.now();
  if (remaining > 0) {
    updateCards(true);
    if (active.paidPreview) revealTarget();
    setTimeout(hideCards, remaining);
  } else hideCards();
  saveAttempt();
}

async function revealFinalCards() {
  if (active?.id !== 8 || active.finalShowing || active.finalRevealPending) return;
  const puzzle = active.finalPuzzle;
  const cost = actionCost(isFreePractice(), finalRevealCost);
  if (state.pieces < cost) { toast("You do not have enough PIECES."); return; }
  if (cost) {
    active.finalRevealPending = true;
    const message = state.pieces === cost
      ? "Spending your remaining PIECES will eliminate you."
      : "The same cards will be visible again for 5 seconds.";
    const approved = await confirmSpend("Reveal these cards?", message, cost);
    if (active?.finalPuzzle !== puzzle) return;
    active.finalRevealPending = false;
    if (!approved) return;
    state = transact(state, -cost, `Revealed cards in Round 8, Stage ${stageNumber()}`);
    hints++;
    persist();
    if (isEliminated(state)) {
      releaseChallengeHistory();
      active = null;
      elimination();
      return;
    }
    const balance = document.querySelector(".balance strong");
    if (balance) balance.textContent = state.pieces;
    const gameBalance = document.querySelector(".game-stats span:last-child");
    if (gameBalance) gameBalance.textContent = `${icons.piece} ${state.pieces}`;
  }
  showFinalCards(puzzle, 5, true);
}

function renderDeduction(){ active.puzzle={answer:"mara",hint:"Assume each statement in turn; only one scenario leaves exactly one truth."}; gameFrame("The Missing Piece",`<div class="puzzle-label">ONE STATEMENT IS TRUE</div><div class="testimony"><button data-suspect="orin"><b>ORIN</b><span>“Mara holds the key.”</span></button><button data-suspect="mara"><b>MARA</b><span>“I do not hold the key.”</span></button><button data-suspect="sable"><b>SABLE</b><span>“Orin is lying.”</span></button></div><p class="center">Who holds the key?</p><div class="choice-row"><button class="choice" data-answer="orin">Orin</button><button class="choice" data-answer="mara">Mara</button><button class="choice" data-answer="sable">Sable</button></div>`); }

function renderTerritory(){
  active.selected=active.selected||[];
  active.matrix=[7,2,9,4,6, 5,8,1,7,3, 6,4,9,2,8, 3,7,5,8,1, 9,1,6,3,7];
  active.puzzle={answer:"39",hint:"A valid diagonal selection is 7, 8, 9, 8 and 7."};
  gameFrame("Territory Matrix",`<div class="puzzle-label">ONE CELL PER ROW · ONE PER COLUMN · TARGET 39</div><div class="matrix-grid">${active.matrix.map((value,i)=>`<button data-cell="${i}" class="${active.selected.includes(i)?"selected":""}"><span>${value}</span><small>R${Math.floor(i/5)+1} C${i%5+1}</small></button>`).join("")}</div><div class="matrix-total"><span>Selected <b id="matrix-count">${active.selected.length}</b>/5</span><span>Total <b id="matrix-sum">${active.selected.reduce((sum,i)=>sum+active.matrix[i],0)}</b>/39</span></div><button class="primary matrix-submit" id="check-matrix">Lock territory</button>`);
}

function renderResource(){
  active.allocation=active.allocation||[0,0,0];
  active.puzzle={answer:"allocation",hint:"The strongest allocation is Archive 2, Cipher 3 and Shield 4."};
  const systems=[
    {name:"Archive",rule:"Exactly 2 energy yields 5 intel. Any surplus destabilizes it and yields only 2."},
    {name:"Cipher",rule:"Each unit yields 2 intel up to a maximum investment of 3."},
    {name:"Shield",rule:"Below 2 energy loses 4 intel. From 2 onward it yields energy + 1 intel."}
  ];
  const used=active.allocation.reduce((a,b)=>a+b,0);
  gameFrame("Resource Gambit",`<div class="puzzle-label">ALLOCATE EXACTLY 9 ENERGY · TARGET 15 INTELLIGENCE</div><div class="resource-board">${systems.map((system,i)=>`<article><h3>${system.name}</h3><p>${system.rule}</p><div class="allocator"><button data-alloc="${i}" data-change="-1" ${active.allocation[i]===0?"disabled":""}>−</button><b id="allocation-${i}">${active.allocation[i]}</b><button data-alloc="${i}" data-change="1" ${used===9?"disabled":""}>+</button></div></article>`).join("")}</div><div class="resource-meter"><span>Energy assigned <b id="energy-used">${used}</b>/9</span><span>Projected intelligence <b id="intel-score">${resourceScore(active.allocation)}</b>/15</span></div><button class="primary matrix-submit" id="lock-allocation">Commit allocation</button>`);
}

function renderRoom(){ active.found=active.found||[]; active.puzzle={answer:"1437",hint:"Start at the clock and move clockwise: globe, lamp, book, mirror."}; const objects=[['mirror','7','A scratched seven hides behind the silver frame.'],['book','3','Page three is marked with a black triangle.'],['globe','1','Only one country is plated in gold.'],['lamp','4','Four clicks make the lamp flash red.']]; gameFrame("The Secret Room",`<div class="room"><div class="room-wall"><button class="object mirror" data-object="mirror">◫<span>Mirror</span></button><button class="object clock" disabled>◷<span>12:00</span></button><button class="object globe" data-object="globe">◉<span>Globe</span></button><button class="object book" data-object="book">▤<span>Ledger</span></button><button class="object lamp" data-object="lamp">♢<span>Lamp</span></button></div></div><div class="clue-log">${active.found.map(x=>`<p><b>${x[0]}</b> ${x[2]}</p>`).join("")||"<p>Inspect the room. Evidence will appear here.</p>"}</div>${active.found.length===4?`<form id="answer-form" autocomplete="off"><label for="exit-code">Enter the four-digit exit code</label><p>Start at the clock and read the object clues clockwise.</p><div class="answer-row"><input id="exit-code" inputmode="numeric" maxlength="4" autocomplete="off" required><button class="primary">Unlock door</button></div></form>`:""}`); active.objects=objects; }

function submitAnswer(value) { const ok=String(value).trim().toLowerCase()===String(active.puzzle.answer).toLowerCase(); if(ok){active.correct++;advance();}else if(registerWrongAnswer("Incorrect. Reconsider the evidence.")){document.querySelector("#answer-form input")?.select();} }
function advance(correct = true) {
  delete active.previewUntil;
  delete active.paidPreview;
  delete active.finalSelected;
  if (isFinalPractice()) {
    active.stage++;
    active.correct = 0;
    startTime = Date.now();
    mistakes = hints = 0;
    if (correct) audioEngine.playFileEffect("stageClear");
    toast("Practice finished. Stage 1 begins.");
    renderGame();
    return;
  }
  active.stage++;
  const gameCleared = active.stage >= active.total;
  if (correct) audioEngine.playFileEffect(gameCleared ? "correct" : "stageClear");
  if (gameCleared) return finish();
  if (correct) toast("Stage cleared.");
  renderGame();
}
function finish(){clearInterval(timerHandle);const roundId=active.id,round=ROUNDS[roundId-1],seconds=Math.floor((Date.now()-startTime)/1000),stats={correct:active.correct,total:active.id===8?active.total-1:active.total,seconds,hints,mistakes,skippedStages:active.skippedStages};const replay=state.completed.includes(roundId);if(!replay){state=completeRound(state,roundId,stats);persist();}const rewardLabel=replay?"—":state.lastReward > 0 ? "+"+state.lastReward+" "+icons.piece : "0";releaseChallengeHistory();active=null;saveAttempt();document.body.className="";if(roundId===8&&!replay){victory();return;}audioEngine.setScene("campaign");app.innerHTML=shell(`<section class="results"><div class="result-mark">${icons.check}</div><div class="eyebrow">CHAMBER CLEARED</div><h1>${round.title}</h1><p>${stats.skippedStages ? (stats.correct > 0 ? "Some stages were skipped. The round earns half the usual reward, rounded down." : "Every stage was skipped. No PIECES were awarded.") : "Your decisions held under pressure."}</p><div class="result-grid${round.reward ? " piece-results" : " final-results"}"><div><span>Time</span><b>${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}</b></div><div><span>Mistakes</span><b>${mistakes}</b></div>${round.reward ? `<div><span>Pieces earned</span><b class="gold">${rewardLabel}</b></div>` : ""}</div><button class="primary" data-go="${roundId===8?"landing":"dashboard"}">${roundId===8?"Replay":"Return to dashboard"}</button></section>`,true); }

app.addEventListener("input", event => {
  if (!event.target.matches("[data-volume]")) return;
  const volume = event.target.valueAsNumber / 100;
  audioEngine.setVolume(volume);
  try { localStorage.setItem(volumeKey, String(volume)); } catch {}
});

app.addEventListener("click",async e=>{
  if (authBusy) return;
  if (!username) {
    if (e.target.closest("[data-auth-switch]")) {
      const name = app.querySelector("#auth-username").value;
      authMode = authMode === "login" ? "register" : "login";
      showAuth(name);
      app.querySelector("#auth-username").focus();
    }
    return;
  }
  if (e.target.closest("[data-logout]")) {
    authBusy = true;
    try {
      await authRequest("logout");
      username = state = null;
      audioEngine.stop();
      document.body.className = "";
      clearTimeout(toastTimer);
      toastEl.className = "";
      authMode = "login";
      showAuth();
    } catch {
      toast("Sign-out failed. Please try again.", "danger");
    } finally {
      authBusy = false;
    }
    return;
  }
  const go=e.target.closest("[data-go]"); if(go){if(active&&go.dataset.go==="dashboard"){await leaveChallenge();return;}view=state?go.dataset.go:"landing";render();return;}
  const round=e.target.closest("[data-round]"); if(round){intro(+round.dataset.round);return;}
  if (e.target.closest("#new-game")) {
    audioEngine.setScene("entry");
    const name = await showModal({
      eyebrow: "IDENTITY REGISTRATION",
      title: "Enter the chamber",
      message: "<p>Choose the name that will be recorded throughout the challenge.</p>",
      confirmText: "Enter the game",
      input: true
    });
    if (!name) return;
    state = newGame(name);
    state.settings.sound = audioEngine.enabled;
    persist();
    audioEngine.cue("select");
    await playOpening(name);
    view = "dashboard";
    render();
    return;
  }
  if (e.target.closest("#how")) {
    await showModal({
      help: true,
      title: "How to survive",
      message: `<ul class="survival-rules">
        <li>Clear eight chambers. Successful rounds earn <strong>PIECES</strong>.</li>
        <li>Wrong answers, hints, and leaving a round can cost PIECES.</li>
        <li>Reach <strong>zero PIECES</strong> and you?re eliminated.</li>
      </ul>
      <p class="survival-save">Your progress saves automatically in this browser.</p>`,
      confirmText: "Got it",
      cancelText: null
    });
    return;
  }
  if(e.target.closest("#reset")){const approved=await showModal({title:"Reset your progress?",message:"All progression, PIECES and achievements will be permanently reset.",confirmText:"Reset progress",danger:true});if(approved){localStorage.removeItem(gameSaveKey(username));state=null;active=null;view="landing";render();}}
  if (e.target.closest("#elimination-home")) {
    localStorage.removeItem(gameSaveKey(username));
    state = active = null;
    view = "landing";
    audioEngine.clearEffect();
    render();
    return;
  }
  if(e.target.closest("[data-sound]")){audioEngine.enabled=!audioEngine.enabled;if(audioEngine.enabled){audioEngine.start();audioEngine.setScene(audioEngine.currentScene ?? "entry");audioEngine.cue("select");}else audioEngine.stop();if(state){state.settings={...state.settings,sound:audioEngine.enabled};persist();}e.target.closest("[data-sound]").textContent=audioEngine.enabled?"♪":"♩";}
  const beginBtn=e.target.closest("#begin"); if(beginBtn)begin(+beginBtn.dataset.id);
  const choice=e.target.closest("[data-answer]"); if(choice)submitAnswer(choice.dataset.answer);
  const cell=e.target.closest("[data-cell]"); if(cell)claimCell(+cell.dataset.cell);
  if(e.target.closest("#check-matrix"))checkMatrix();
  const allocation=e.target.closest("[data-alloc]"); if(allocation)changeAllocation(+allocation.dataset.alloc,+allocation.dataset.change);
  if(e.target.closest("#lock-allocation"))lockAllocation();
  const obj=e.target.closest("[data-object]"); if(obj)inspectObject(obj.dataset.object);
  const finalCard=e.target.closest("[data-final-card]"); if(finalCard)selectFinalCard(+finalCard.dataset.finalCard);
  if(e.target.closest("#reveal-final-cards"))revealFinalCards();
  if(e.target.closest("#submit-final-pair"))submitFinalPair();
  if(e.target.closest("#hint"))useHint();
  if(e.target.closest("#skip-stage"))skipStage();
  if(e.target.closest("#skip-final-practice") && isFinalPractice())advance(false);
  if(e.target.closest("#skip-challenge"))skipChallenge();
  if(e.target.closest("[data-leave]"))leaveChallenge();
});
app.addEventListener("submit", async e => {
  if (e.target.id === "auth-form") {
    e.preventDefault();
    if (authBusy) return;
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    authBusy = true;
    form.querySelector("button").disabled = true;
    try {
      enterAccount(await authRequest(authMode, data));
    } catch (error) {
      showAuth(data.username, error.message);
      app.querySelector("#auth-password").focus();
    } finally {
      authBusy = false;
    }
  } else if (e.target.id === "answer-form" && username && active) {
    e.preventDefault();
    submitAnswer(e.target.querySelector("input").value);
  }
});

function claimCell(i){
  const index=active.selected.indexOf(i);
  if(index>=0)active.selected.splice(index,1);
  else if(active.selected.length<5)active.selected.push(i);
  else{toast("Only five territories may be selected.");return;}
  const button=document.querySelector(`[data-cell="${i}"]`); button?.classList.toggle("selected",index<0);
  document.querySelector("#matrix-count").textContent=active.selected.length;
  document.querySelector("#matrix-sum").textContent=active.selected.reduce((sum,cell)=>sum+active.matrix[cell],0);
}
function checkMatrix(){
  const rows=new Set(active.selected.map(i=>Math.floor(i/5))),columns=new Set(active.selected.map(i=>i%5));
  const total=active.selected.reduce((sum,i)=>sum+active.matrix[i],0);
  if(active.selected.length===5&&rows.size===5&&columns.size===5&&total===39){active.correct=1;advance();return;}
  registerWrongAnswer("Invalid matrix: use every row and column once, totaling 39.");
}
function resourceScore(allocation){
  const [archive,cipher,shield]=allocation;
  const archiveIntel=archive===2?5:archive>2?2:0;
  const cipherIntel=Math.min(cipher,3)*2;
  const shieldIntel=shield<2?-4:shield+1;
  return archiveIntel+cipherIntel+shieldIntel;
}
function changeAllocation(index,change){
  const used=active.allocation.reduce((a,b)=>a+b,0);
  if(change>0&&used>=9)return;
  if(change<0&&active.allocation[index]===0)return;
  active.allocation[index]+=change; renderResource();
}
function lockAllocation(){
  const used=active.allocation.reduce((a,b)=>a+b,0),intel=resourceScore(active.allocation);
  if(used!==9){toast("All 9 energy units must be allocated.");return;}
  if(intel<15){registerWrongAnswer(`Only ${intel} intelligence generated. Rebalance the systems.`);return;}
  active.correct=1; advance();
}
function inspectObject(name){const clue=active.objects.find(x=>x[0]===name);if(!active.found.some(x=>x[0]===name)){active.found.push(clue);toast("Evidence recorded.");renderRoom();}}
function selectFinalCard(index){
  if (active?.id !== 8 || active.finalShowing || active.finalRevealPending) return;
  const selected=active.finalSelected,position=selected.indexOf(index);
  if(position>=0)selected.splice(position,1);
  else if(selected.length<2)selected.push(index);
  else{toast("Only two cards may be selected.");return;}
  document.querySelector(`[data-final-card="${index}"]`)?.classList.toggle("selected",position<0);
}
function submitFinalPair(){
  if (active?.id !== 8 || active.finalShowing || active.finalRevealPending) return;
  if(active.finalSelected.length!==2){toast("Select exactly two lettered cards.");return;}
  const chosen=active.finalSelected.map(index=>String.fromCharCode(65+index)).sort();
  const answer=[...active.finalPuzzle.answer].sort();
  if(chosen[0]===answer[0]&&chosen[1]===answer[1]){active.correct++;advance();return;}
  if(!registerWrongAnswer("That pair does not produce the target sum."))return;
  active.finalSelected=[];
  document.querySelectorAll("[data-final-card].selected").forEach(card=>card.classList.remove("selected"));
}
function registerWrongAnswer(message){
  mistakes++;
  const cost=actionCost(isFreePractice(),1);
  if(cost){
    state=transact(state,-cost,`Incorrect answer in Round ${active.id}, Stage ${stageNumber()}`);
    persist();
    if(isEliminated(state)){releaseChallengeHistory();active=null;elimination();return false;}
    const headerBalance=document.querySelector(".balance strong");if(headerBalance)headerBalance.textContent=state.pieces;
    const gameBalance=document.querySelector(".game-stats span:last-child");if(gameBalance)gameBalance.textContent=`${icons.piece} ${state.pieces}`;
  }
  audioEngine.cue("wrong");document.body.classList.add("mistake-flash");setTimeout(()=>document.body.classList.remove("mistake-flash"),650);toast(isFreePractice()?`${message} Practice attempt — no PIECE was lost.`:`${message} Your balance has been reduced by 1 PIECE.`,"danger","Incorrect answer");
  return true;
}
async function useHint(){
  if(active.revealedHints?.[active.stage])return;
  const cost=actionCost(isFreePractice(),1);
  if(state.pieces<cost){toast("You do not have enough pieces.");return;}
  if(cost&&!await confirmSpend("Reveal this hint?","The chamber will expose one controlled fragment of information.",cost))return;
  try{
    if(cost){state=buyHint(state,active.id,cost);hints++;persist();if(isEliminated(state)){releaseChallengeHistory();active=null;elimination();return;}}
    active.revealedHints[active.stage]=active.puzzle.hint;
    const hintButton=document.querySelector("#hint");
    if(hintButton)hintButton.outerHTML=`<div class="visible-hint"><b>Unlocked hint</b><span>${active.puzzle.hint}</span></div>`;
    const headerBalance=document.querySelector(".balance strong");
    if(headerBalance)headerBalance.textContent=state.pieces;
    const gameBalance=document.querySelector(".game-stats span:last-child");
    if(gameBalance)gameBalance.textContent=`${icons.piece} ${state.pieces}`;
  }catch(err){toast(err.message);}
}
async function skipStage(){
  const cost=actionCost(active.isReplay,1);
  if(state.pieces<cost){toast("Skipping requires 1 piece.");return;}
  if(cost&&!await confirmSpend("Skip this stage?","Clear at least one stage to earn half the round reward, rounded down. Skipping every stage earns zero.",cost))return;
  if(cost){state=transact(state,-cost,`Skipped unanswered stage ${active.stage+1} in Round ${active.id}`);persist();if(isEliminated(state)){releaseChallengeHistory();active=null;elimination();return;}}
  mistakes++; active.skippedStages++; toast(active.isReplay?"Practice stage skipped.":"Stage skipped."); advance(false);
}
function releaseChallengeHistory(){
  if(!challengeHistoryActive)return;
  challengeHistoryActive=false;
  history.back();
}
async function leaveChallenge(fromBrowserBack=false, confirmed=false){
  if(fromBrowserBack)challengeHistoryActive=false;
  const cost=actionCost(isFreePractice(),1);
  if(state.pieces<cost){toast("Leaving the challenge requires 1 piece.");return;}
  if(cost&&!confirmed&&!await confirmSpend("Leave this challenge?","Your current attempt will end and no stage progress will be saved.",cost)){if(fromBrowserBack){history.pushState({challengeGuard:true},"",location.href);challengeHistoryActive=true;}return;}
  if(cost){state=transact(state,-cost,`Left Round ${active.id} during Stage ${stageNumber()}`);persist();if(isEliminated(state)){if(!fromBrowserBack)releaseChallengeHistory();active=null;elimination();return;}}
  if(!fromBrowserBack)releaseChallengeHistory();
  active=null; view="dashboard"; render();
}
async function skipChallenge(){
  const cost=actionCost(active.isReplay,3),roundId=active.id;
  if(state.pieces<cost){toast("Skipping the challenge requires 3 pieces.");return;}
  if(cost&&!await confirmSpend("Skip this challenge?","The next chamber will unlock, but this challenge grants no reward or achievement.",cost))return;
  if(cost){
    state=transact(state,-cost,`Skipped Round ${roundId}`);
    state=skipRound(state,roundId);
    persist();
    if(isEliminated(state)){releaseChallengeHistory();active=null;elimination();return;}
  }
  releaseChallengeHistory();
  active=null; view="dashboard"; render();
}
function render(){saveAttempt();clearInterval(timerHandle);if(isEliminated(state)){elimination();return;}document.body.className=active?"in-challenge":"";if(view==="landing")landing();else dashboard();}
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js");
window.addEventListener("popstate",()=>{
  if(challengeHistoryActive&&active)leaveChallenge(true);
});
window.addEventListener("pagehide", saveAttempt);
checkSession();
