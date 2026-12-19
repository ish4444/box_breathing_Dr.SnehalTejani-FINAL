// --- Google Sheets Sync Configuration ---
const syncDot = document.getElementById('sync-dot');
const syncStatus = document.getElementById('sync-status');

syncStatus.textContent = "Ready to Sync";
syncDot.className = "inline-block w-2.5 h-2.5 rounded-full bg-emerald-500";

window.logResearchSession = async function(sessionData) {
    if (typeof window.saveToLocalHistory === 'function') {
        window.saveToLocalHistory(sessionData);
    }

    const GOOGLE_SHEET_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwpboFF-yABVbi-p9-Y1N2tTJSciZCrxHjc9Tki1Fvn-uBkVVPph-CPerXf68Xv3GcDYw/exec";

    if (!GOOGLE_SHEET_WEB_APP_URL) {
        return { success: true, localOnly: true };
    }

    try {
        syncStatus.textContent = "Syncing...";
        syncDot.className = "inline-block w-2.5 h-2.5 rounded-full bg-orange-400 animate-pulse";

        const response = await fetch(GOOGLE_SHEET_WEB_APP_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' }, 
            body: JSON.stringify(sessionData)
        });
        
        const result = await response.json();
        
        if (result.result === "success") {
            syncStatus.textContent = "Synced with Sheets";
            syncDot.className = "inline-block w-2.5 h-2.5 rounded-full bg-emerald-500";
            return { success: true, localOnly: false };
        } else {
            throw new Error(result.error);
        }
    } catch (e) {
        syncStatus.textContent = "Offline local mode";
        syncDot.className = "inline-block w-2.5 h-2.5 rounded-full bg-amber-400";
        return { success: false, error: e.message };
    }
};

// --- Main Logic ---
const btnControl = document.getElementById('btn-control');
const breathingBox = document.getElementById('breathing-box');
const heartGuide = document.getElementById('heart-guide');
const glowCircle = document.getElementById('glow-circle');
const counterEl = document.getElementById('counter');
const stepLabelEl = document.getElementById('step-label');
const monologueText = document.getElementById('monologue-text');
const monologueSubtext = document.getElementById('monologue-subtext');
const steamContainer = document.getElementById('steam-container');

// Timer & Border Controls
const remainingTimerEl = document.getElementById('remaining-timer');
const timerProgressBorder = document.getElementById('timer-progress-border');
const TOTAL_SESSION_SECONDS = 900; // Complete outline reached at 900 seconds (15 mins)
const STROKE_LENGTH = 645; // Perimeter length of inner rounded container stroke

// Combined Audio controls UI
const toggleAudioBtn = document.getElementById('toggle-audio-combined');
const audioIcon = document.getElementById('audio-icon');
const audioLabel = document.getElementById('audio-label');

// Clinical controls UI
const preTensionInput = document.getElementById('pre-tension');
const postTensionInput = document.getElementById('post-tension');
const preValLabel = document.getElementById('pre-val');
const postValLabel = document.getElementById('post-val');
const participantNameInput = document.getElementById('participant-name');
const sessionStatusDiv = document.getElementById('session-status');
const postSessionContainer = document.getElementById('post-session-container');
const btnSubmitLog = document.getElementById('btn-submit-log');
const submissionMsg = document.getElementById('submission-msg');
const logsTbody = document.getElementById('logs-tbody');

// AI Feedback UI
const aiFeedbackContainer = document.getElementById('ai-feedback-container');
const aiFeedbackText = document.getElementById('ai-feedback-text');

// Audio State
let isAudioEnabled = false;
let audioCtx = null;

// Edge labels
const labels = {
    inhale: document.getElementById('label-inhale'),
    hold1: document.getElementById('label-hold-1'),
    exhale: document.getElementById('label-exhale'),
    hold2: document.getElementById('label-hold-2'),
};

// Application State
let isRunning = false;
let timer = null;
let step = 0; // 0: Inhale, 1: Hold 1, 2: Exhale, 3: Hold 2
let secondsLeft = 4;
let startTime = null;
let elapsedTotalSeconds = 0;
let completedCycles = 0;

const monologueSteps = [
    {
        title: "Inhale",
        monologue: "Breathing in... Cool, fresh air fills me up. Feels like morning dew. (◍•ᴗ•◍) ♡",
        subtext: "Expand yourself gently...",
        color: "#E5ECE7",
        glowScale: "scale-[1.2]",
        heartScale: "scale-[1.4]",
        borderClass: "border-[#A4B5A6]",
        chimeFreq: 392.00,
        audioPrompt: "Inhale slowly. Breathe in the cool, gentle air."
    },
    {
        title: "Hold",
        monologue: "Holding it gently... Just sitting with this quiet stillness. I am safe here. (〃'▽'〃)",
        subtext: "Floating in the stillness...",
        color: "#F6EFEA",
        glowScale: "scale-[1.2]",
        heartScale: "scale-[1.4] rotate-6",
        borderClass: "border-[#DBC2B4]",
        chimeFreq: 440.00,
        audioPrompt: "Hold your breath. Gently. In the silence."
    },
    {
        title: "Exhale",
        monologue: "Sighing it out... Letting the heavy thoughts drift away like warm steam. ☕✨",
        subtext: "Let it all go, piece by piece...",
        color: "#EFEBF0",
        glowScale: "scale-[0.85]",
        heartScale: "scale-100",
        borderClass: "border-[#CDBCD2]",
        chimeFreq: 349.23,
        audioPrompt: "Exhale gently. Let everything float away."
    },
    {
        title: "Rest",
        monologue: "Resting in the empty space... Quiet, soft, and ready to begin again. (✿◡‿◡)",
        subtext: "Nothing to do right now but be.",
        color: "#FAF6F0",
        glowScale: "scale-[0.85]",
        heartScale: "scale-100",
        borderClass: "border-[#CFC0B7]",
        chimeFreq: 261.63,
        audioPrompt: "Rest and feel the peace around you."
    }
];

function getLocalStorageItem(key, fallback = "") {
    try {
        return localStorage.getItem(key) || fallback;
    } catch (e) {
        return fallback;
    }
}

function setLocalStorageItem(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (e) {}
}

const savedPartName = getLocalStorageItem('mpt_participant_name');
if (savedPartName) {
    participantNameInput.value = savedPartName;
}

participantNameInput.addEventListener('input', (e) => {
    setLocalStorageItem('mpt_participant_name', e.target.value.trim());
    window.updateFormValidity();
});

preTensionInput.addEventListener('input', (e) => {
    preValLabel.textContent = `${e.target.value} / 10`;
});

postTensionInput.addEventListener('input', (e) => {
    postValLabel.textContent = `${e.target.value} / 10`;
});

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function triggerChime(frequency) {
    if (!isAudioEnabled) return;
    initAudio();

    try {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, now);

        const osc2 = audioCtx.createOscillator();
        const gain2 = audioCtx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(frequency * 1.5, now);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);

        gain2.gain.setValueAtTime(0, now);
        gain2.gain.linearRampToValueAtTime(0.02, now + 0.05);
        gain2.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);

        osc.start(now);
        osc2.start(now);
        osc.stop(now + 2.0);
        osc2.stop(now + 1.2);
    } catch (e) {}
}

function speakPrompt(text) {
    if (!isAudioEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.8; 
    utterance.pitch = 1.15; 

    const voices = window.speechSynthesis.getVoices();
    const softVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Zira') || v.name.includes('Google')));
    if (softVoice) utterance.voice = softVoice;

    window.speechSynthesis.speak(utterance);
}

// Combined Audio Toggle Button
toggleAudioBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    isAudioEnabled = !isAudioEnabled;
    initAudio();

    if (isAudioEnabled) {
        audioIcon.textContent = '🔔';
        audioLabel.textContent = 'Unmuted';
        toggleAudioBtn.classList.add('bg-[#EAF2EC]', 'border-[#A4B5A6]');
        audioLabel.classList.remove('text-stone-500');
        audioLabel.classList.add('text-[#5E7062]');
        if (isRunning) {
            triggerChime(monologueSteps[step].chimeFreq);
            speakPrompt(monologueSteps[step].audioPrompt);
        }
    } else {
        audioIcon.textContent = '🔇';
        audioLabel.textContent = 'Muted';
        toggleAudioBtn.classList.remove('bg-[#EAF2EC]', 'border-[#A4B5A6]');
        audioLabel.classList.add('text-stone-500');
        audioLabel.classList.remove('text-[#5E7062]');
        window.speechSynthesis.cancel();
    }
});

function resetLabels() {
    Object.values(labels).forEach(label => {
        label.classList.remove('bg-[#5E7062]', 'text-white', 'scale-105', 'border-transparent');
        label.classList.add('bg-white/60', 'text-[#5C5552]', 'scale-100', 'border-stone-200/50');
    });
}

function highlightLabel(key) {
    resetLabels();
    const activeLabel = labels[key];
    activeLabel.classList.remove('bg-white/60', 'text-[#5C5552]', 'scale-100', 'border-stone-200/50');
    activeLabel.classList.add('bg-[#5E7062]', 'text-white', 'scale-105', 'border-transparent');
}

function updateStep() {
    const current = monologueSteps[step];
    
    if (step === 0) highlightLabel('inhale');
    else if (step === 1) highlightLabel('hold1');
    else if (step === 2) highlightLabel('exhale');
    else if (step === 3) highlightLabel('hold2');

    glowCircle.className = `absolute w-64 h-64 rounded-full opacity-20 blur-2xl transition-all duration-[4000ms] ease-in-out ${current.glowScale}`;
    glowCircle.style.backgroundColor = current.color;
    
    breathingBox.className = `relative w-48 h-48 rounded-[2rem] border-2 flex flex-col items-center justify-center bg-white/40 backdrop-blur-sm shadow-sm cursor-pointer transition-colors duration-[4000ms] ease-in-out z-20 ${current.borderClass}`;
    heartGuide.className = `text-3xl text-[#D9A19B]/80 transition-all duration-[4000ms] ease-in-out transform ${current.heartScale}`;

    if (step === 2) {
        steamContainer.classList.remove('opacity-0');
    } else {
        steamContainer.classList.add('opacity-0');
    }

    triggerChime(current.chimeFreq);
    speakPrompt(current.audioPrompt);

    monologueText.style.opacity = '0';
    monologueSubtext.style.opacity = '0';
    stepLabelEl.textContent = current.title;

    setTimeout(() => {
        monologueText.textContent = current.monologue;
        monologueSubtext.textContent = current.subtext;
        monologueText.style.opacity = '1';
        monologueSubtext.style.opacity = '1';
    }, 300);

    secondsLeft = 4;
    counterEl.textContent = `${secondsLeft}s`;
}

window.updateFormValidity = function() {
    const partName = participantNameInput.value.trim();
    const sessionActive = elapsedTotalSeconds > 10;
    
    if (partName && sessionActive && !isRunning) {
        btnSubmitLog.removeAttribute('disabled');
        btnSubmitLog.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
        btnSubmitLog.setAttribute('disabled', 'true');
        btnSubmitLog.classList.add('opacity-50', 'cursor-not-allowed');
    }
};

function formatMMSS(totalSecs) {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function update15MinProgress() {
    const remainingSecs = Math.max(0, TOTAL_SESSION_SECONDS - elapsedTotalSeconds);
    remainingTimerEl.textContent = `${formatMMSS(remainingSecs)} remaining`;

    const progressRatio = Math.min(1, elapsedTotalSeconds / TOTAL_SESSION_SECONDS);
    const offset = STROKE_LENGTH * (1 - progressRatio);
    timerProgressBorder.setAttribute('stroke-dashoffset', offset);

    if (elapsedTotalSeconds >= TOTAL_SESSION_SECONDS) {
        stopBreathing();
    }
}

function startTimer() {
    timer = setInterval(() => {
        secondsLeft--;
        elapsedTotalSeconds = Math.round((new Date() - startTime) / 1000);
        
        update15MinProgress();
        sessionStatusDiv.textContent = `Active session: ${elapsedTotalSeconds}s / 900s (${completedCycles} cycles completed)`;

        if (secondsLeft > 0) {
            counterEl.textContent = `${secondsLeft}s`;
        } else {
            step = (step + 1) % 4;
            if (step === 0) {
                completedCycles++;
            }
            updateStep();
        }
    }, 1000);
}

function stopBreathing() {
    clearInterval(timer);
    isRunning = false;
    btnControl.textContent = "Start breathing";
    btnControl.classList.remove('bg-[#E8D7CE]', 'text-[#8C6D5C]');
    btnControl.classList.add('bg-[#F9587F]', 'text-[#FFFFFF]');
    
    window.speechSynthesis.cancel();

    resetLabels();
    counterEl.textContent = "Ready?";
    stepLabelEl.textContent = "Tap to start";
    monologueText.textContent = "Sometimes, things get a little noisy inside. Let's just trace a simple box with our breath. Four steps, completely at your own speed... Tap the circle above to begin.";
    monologueSubtext.textContent = "You're doing wonderfully. ♡";
    
    breathingBox.className = "relative w-48 h-48 rounded-[2rem] border-2 border-[#CFC0B7] flex flex-col items-center justify-center transition-all duration-500 bg-white/40 backdrop-blur-sm shadow-sm z-20";
    heartGuide.className = "text-3xl text-[#D9A19B]/80 transform scale-100 float-soft";
    glowCircle.className = "absolute w-64 h-64 rounded-full bg-[#E5ECE7] opacity-20 blur-2xl transition-all duration-500 scale-100";
    steamContainer.classList.add('opacity-0');

    if (elapsedTotalSeconds > 10) {
        sessionStatusDiv.className = "w-full px-3 py-1.5 text-xs rounded-xl bg-emerald-50 text-emerald-800 font-medium";
        sessionStatusDiv.textContent = `Finished: ${elapsedTotalSeconds}s tracked (${completedCycles} cycles)`;
        
        postSessionContainer.classList.remove('opacity-50');
        postTensionInput.removeAttribute('disabled');
        postTensionInput.classList.remove('cursor-not-allowed');
    } else {
        sessionStatusDiv.className = "w-full px-3 py-1.5 text-xs rounded-xl bg-stone-100 text-[#7C716C] italic font-light";
        sessionStatusDiv.textContent = "Session completed (under 10s logged; not tracked).";
    }
    window.updateFormValidity();
}

function startBreathing() {
    initAudio();
    isRunning = true;
    step = 0;
    completedCycles = 0;
    elapsedTotalSeconds = 0;
    startTime = new Date();
    
    submissionMsg.classList.add('hidden');
    postSessionContainer.classList.add('opacity-50');
    postTensionInput.setAttribute('disabled', 'true');
    postTensionInput.classList.add('cursor-not-allowed');
    
    sessionStatusDiv.className = "w-full px-3 py-1.5 text-xs rounded-xl bg-amber-50 text-amber-800 animate-pulse font-medium";
    sessionStatusDiv.textContent = "Session started. Let's practice box breathing...";

    updateStep();
    update15MinProgress();
    startTimer();
    
    btnControl.textContent = "Pause and rest";
    btnControl.classList.remove('bg-[#F9587F]', 'text-[#FFFFFF]');
    btnControl.classList.add('bg-[#E8D7CE]', 'text-[#8C6D5C]');
    window.updateFormValidity();
}

window.saveToLocalHistory = function(log) {
    let history = [];
    try {
        history = JSON.parse(getLocalStorageItem('mpt_breathing_history', '[]')) || [];
    } catch(e){}
    history.unshift(log);
    setLocalStorageItem('mpt_breathing_history', JSON.stringify(history));
    renderLocalLogs();
};

function renderLocalLogs() {
    let history = [];
    try {
        history = JSON.parse(getLocalStorageItem('mpt_breathing_history', '[]')) || [];
    } catch(e){}

    if (history.length === 0) {
        logsTbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-3 text-center text-stone-400 italic">No physiotherapy breathing sessions logged yet.</td>
            </tr>
        `;
        return;
    }

    logsTbody.innerHTML = history.map(log => {
        const dateStr = new Date(log.timestamp).toLocaleDateString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit'});
        return `
            <tr class="border-b border-stone-50 hover:bg-stone-50/50">
                <td class="p-2 font-medium text-[#7C716C]">${dateStr}</td>
                <td class="p-2 font-medium text-stone-600">${log.participantName || "Anonymous"}</td>
                <td class="p-2">${log.durationSeconds}s (${log.completedCycles} cycles)</td>
                <td class="p-2 font-semibold text-stone-700">${log.preStress} → ${log.postStress}</td>
                <td class="p-2 text-right">
                    <span class="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-100 text-emerald-800">Synced</span>
                </td>
            </tr>
        `;
    }).join('');
}

btnSubmitLog.addEventListener('click', async () => {
    const pName = participantNameInput.value.trim();
    if (!pName) return;

    const preStress = parseInt(preTensionInput.value);
    const postStress = parseInt(postTensionInput.value);

    const sessionData = {
        participantName: pName,
        timestamp: new Date().toISOString(),
        durationSeconds: elapsedTotalSeconds,
        completedCycles: completedCycles,
        preStress: preStress,
        postStress: postStress
    };

    btnSubmitLog.setAttribute('disabled', 'true');
    btnSubmitLog.textContent = "Uploading record...";

    aiFeedbackContainer.classList.add('hidden');
    aiFeedbackContainer.classList.remove('opacity-100');

    const response = await window.logResearchSession(sessionData);

    btnSubmitLog.textContent = "SUBMIT";
    submissionMsg.classList.remove('hidden');

    if (response && response.success) {
        submissionMsg.className = "text-center text-[11px] font-semibold text-emerald-600";
        submissionMsg.textContent = response.localOnly 
            ? "✓ Session tracked locally. Connect online to sync with MPT research database."
            : "✓ Session successfully transmitted to the central researcher registry!";
        
        generateAIFeedback(pName, preStress, postStress, elapsedTotalSeconds, completedCycles);

        elapsedTotalSeconds = 0;
        completedCycles = 0;
        sessionStatusDiv.className = "w-full px-3 py-1.5 text-xs rounded-xl bg-stone-100 text-[#7C716C] italic font-light";
        sessionStatusDiv.textContent = "Awaiting another study session...";
        window.updateFormValidity();
    } else {
        submissionMsg.className = "text-center text-[11px] font-semibold text-rose-600";
        submissionMsg.textContent = "✓ Saved to local clinical history table (Secure Server Sync paused).";
    }
});

async function generateAIFeedback(name, preStress, postStress, duration, cycles) {
    aiFeedbackContainer.classList.remove('hidden');
    aiFeedbackText.textContent = "Analyzing your session for personalized feedback...";
    aiFeedbackContainer.classList.add('opacity-100');

    const systemPrompt = "You are a gentle, encouraging AI assistant for Dr. Snehal Tejani's physiotherapy research study on box breathing. Analyze the user's session data and provide a brief (1-2 sentences), personalized message of encouragement. Acknowledge their effort and comment on any improvement in their tension levels.";
    const userQuery = `Participant ${name} just completed a box breathing session lasting ${duration} seconds (${cycles} cycles). Their tension level before the session was ${preStress}/10, and after the session it is ${postStress}/10. Please provide a short, encouraging feedback message.`;

    const apiKey = "";
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] }
    };

    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            const result = await response.json();
            const aiText = result.candidates?.[0]?.content?.parts?.[0]?.text;
            if (aiText) {
                aiFeedbackText.innerHTML = `"${aiText}"`;
            } else {
                aiFeedbackText.textContent = "Thank you for practicing today. Every breath counts.";
            }
        } else {
            aiFeedbackText.textContent = "Great job completing your session today! We are so proud of your dedication.";
        }
    } catch (error) {
        aiFeedbackText.textContent = "Wonderful effort today. Keep up the consistent practice.";
    }
}

btnControl.addEventListener('click', () => {
    if (isRunning) {
        stopBreathing();
    } else {
        startBreathing();
    }
});

breathingBox.addEventListener('click', () => {
    if (isRunning) {
        stopBreathing();
    } else {
        startBreathing();
    }
});

renderLocalLogs();

if (typeof speechSynthesis !== 'undefined' && speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => {};
}