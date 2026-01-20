document.addEventListener('DOMContentLoaded', () => {
    const tg = window.Telegram.WebApp;
    tg.ready();
    tg.expand();

    // --- GAME CONFIG ---
    let balance = 5000;
    let currentChip = 100;
    let bets = { '1':0, '2':0, '5':0, '10':0, 'COIN':0, 'HUNT':0, 'PACHINKO':0, 'CT':0 };
    let gameState = 'BETTING'; // BETTING, SPIN_SLOT, SPIN_WHEEL, RESULT
    
    // Top Slot Data
    const slotSymbols = ['1', '2', '5', '10', 'COIN', 'HUNT', 'PACHINKO', 'CT'];
    const slotMultipliers = [2, 3, 4, 5, 10, 15, 20, 25, 50];
    
    // Wheel Data (Standard Crazy Time layout: 54 segments)
    const segmentsConfig = [
        { id: '1', color: '#6a00ff', count: 21 },
        { id: '2', color: '#9d4edd', count: 13 },
        { id: '5', color: '#ff00de', count: 7 },
        { id: '10', color: '#00f0ff', count: 4 },
        { id: 'COIN', color: '#ffd700', count: 4 },
        { id: 'HUNT', color: '#4caf50', count: 2 },
        { id: 'PACHINKO', color: '#ff0055', count: 2 },
        { id: 'CT', color: '#ff0000', count: 1 }
    ];

    let wheelSegments = [];
    segmentsConfig.forEach(s => {
        for(let i=0; i<s.count; i++) wheelSegments.push({...s});
    });
    // Shuffle Wheel
    for (let i = wheelSegments.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [wheelSegments[i], wheelSegments[j]] = [wheelSegments[j], wheelSegments[i]];
    }

    // --- RENDER WHEEL GRAPHICS ---
    const wheelEl = document.getElementById('wheel');
    const segAngle = 360 / 54;
    let gradient = 'conic-gradient(';
    wheelSegments.forEach((seg, i) => {
        gradient += `${seg.color} ${i*segAngle}deg ${(i+1)*segAngle}deg, `;
    });
    wheelEl.style.background = gradient.slice(0, -2) + ')';

    // --- UI ELEMENTS ---
    const els = {
        balance: document.getElementById('balance'),
        status: document.getElementById('game-status'),
        spinBtn: document.getElementById('spin-btn'),
        overlay: document.getElementById('result-overlay'),
        resTitle: document.getElementById('res-title'),
        resAmount: document.getElementById('res-amount'),
        reel1: document.getElementById('reel-strip-1'),
        reel2: document.getElementById('reel-strip-2'),
        slotStatus: document.getElementById('slot-status')
    };

    // --- INTERACTION ---
    document.querySelectorAll('.chip').forEach(c => {
        c.addEventListener('click', () => {
            document.querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
            c.classList.add('active');
            currentChip = parseInt(c.dataset.val);
            tg.HapticFeedback.selectionChanged();
        });
    });

    document.querySelectorAll('.bet-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (gameState !== 'BETTING') return;
            const target = btn.dataset.target;
            if (balance >= currentChip) {
                balance -= currentChip;
                bets[target] += currentChip;
                updateBalance();
                updateBetChips(target);
                tg.HapticFeedback.impactOccurred('light');
            } else {
                tg.showAlert('Insufficient Funds');
            }
        });
    });

    els.spinBtn.addEventListener('click', startGame);

    function updateBalance() {
        els.balance.textContent = balance;
    }

    function updateBetChips(target) {
        const badge = document.getElementById(`bet-${target}`);
        const btn = document.querySelector(`.bet-btn[data-target="${target}"]`);
        if (bets[target] > 0) {
            badge.textContent = bets[target];
            badge.classList.add('active');
            btn.style.borderColor = '#fff';
        } else {
            badge.classList.remove('active');
            btn.style.borderColor = ''; // reset
        }
    }

    // --- MAIN GAME LOOP ---

    function startGame() {
        if (Object.values(bets).reduce((a,b)=>a+b,0) === 0) {
            tg.showAlert('Place a bet!');
            return;
        }
        
        gameState = 'SPIN_SLOT';
        els.spinBtn.disabled = true;
        els.status.textContent = "TOP SLOT SPINNING...";
        els.slotStatus.classList.remove('active');
        
        // 1. Run Top Slot
        runTopSlot().then((slotResult) => {
            
            // 2. Run Wheel
            gameState = 'SPIN_WHEEL';
            els.status.textContent = "WHEEL SPINNING...";
            runWheel(slotResult).then((wheelResult) => {
                
                // 3. Resolve
                gameState = 'RESULT';
                resolveGame(wheelResult, slotResult);
            });
        });
    }

    // --- TOP SLOT LOGIC ---
    function runTopSlot() {
        return new Promise((resolve) => {
            // Determine result BEFORE animation
            // 70% chance of NO match, 30% match
            const isMatch = Math.random() < 0.3;
            
            const targetSymbol = slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
            const targetMult = slotMultipliers[Math.floor(Math.random() * slotMultipliers.length)];
            
            // If match, both align. If not, offset the multiplier slightly visually or just logic?
            // Let's make visual offset for lose.
            
            // Generate strips
            const stripLength = 20; 
            const finalSymbolIndex = stripLength - 2; // Stop near end
            
            let html1 = '';
            let html2 = '';
            
            for(let i=0; i<stripLength; i++) {
                const s = (i === finalSymbolIndex) ? targetSymbol : slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
                const m = (i === finalSymbolIndex) ? targetMult + 'x' : slotMultipliers[Math.floor(Math.random() * slotMultipliers.length)] + 'x';
                
                html1 += `<div class="slot-symbol blur">${s}</div>`;
                html2 += `<div class="slot-symbol blur">${m}</div>`;
            }
            
            els.reel1.innerHTML = html1;
            els.reel2.innerHTML = html2;
            
            // Reset position
            els.reel1.style.transition = 'none';
            els.reel2.style.transition = 'none';
            els.reel1.style.transform = 'translateY(0)';
            els.reel2.style.transform = 'translateY(0)';
            
            // Trigger Animation
            setTimeout(() => {
                const symbolHeight = 60;
                // If Match: perfect alignment. If not match: offset reel 2 by half height
                const offset2 = isMatch ? 0 : (Math.random() > 0.5 ? 30 : -30);
                
                els.reel1.style.transition = 'transform 2.5s cubic-bezier(0.25, 1, 0.5, 1)';
                els.reel2.style.transition = 'transform 2.5s cubic-bezier(0.25, 1, 0.5, 1)';
                
                els.reel1.style.transform = `translateY(-${finalSymbolIndex * symbolHeight}px)`;
                els.reel2.style.transform = `translateY(-${(finalSymbolIndex * symbolHeight) + offset2}px)`;
                
                // Remove blur at end
                setTimeout(() => {
                    document.querySelectorAll('.slot-symbol').forEach(el => el.classList.remove('blur'));
                    
                    if(isMatch) {
                        els.slotStatus.classList.add('active');
                        tg.HapticFeedback.notificationOccurred('success');
                        resolve({ active: true, target: targetSymbol, mult: targetMult });
                    } else {
                        resolve({ active: false });
                    }
                }, 2500);
            }, 50);
        });
    }

    // --- WHEEL LOGIC ---
    let currentRotation = 0;

    function runWheel(slotResult) {
        return new Promise((resolve) => {
            // Pick Winner
            const winIndex = Math.floor(Math.random() * 54);
            const winSeg = wheelSegments[winIndex];
            
            // Calculate Rotation
            // Correction: Index 0 is at 0deg (12 o'clock). 
            // To bring Index X to 12 o'clock, we need to rotate negative X * angle.
            // Also add random jitter within the segment for realism.
            
            const spins = 5;
            const segCenter = (winIndex * segAngle) + (segAngle / 2);
            const jitter = (Math.random() * segAngle * 0.8) - (segAngle * 0.4); // +/- 40% of width
            
            const targetRot = (360 * spins) - segCenter + jitter;
            const totalRot = currentRotation + targetRot + (360 - (currentRotation % 360));
            
            wheelEl.style.transition = 'transform 4s cubic-bezier(0.1, 0.05, 0.1, 1)'; // Heavy wheel physics
            wheelEl.style.transform = `rotate(${totalRot}deg)`;
            currentRotation = totalRot;
            
            setTimeout(() => {
                resolve(winSeg);
            }, 4000);
        });
    }

    // --- RESOLUTION ---
    function resolveGame(wheelSeg, slotResult) {
        const baseResult = wheelSeg.id; // "1", "10", "CT" etc
        let payoutMult = 0;
        let isWin = false;
        let totalWin = 0;

        // Determine effective multiplier
        let effectiveMult = 1; // Default
        
        // Logic: Is it a Number or Bonus?
        const isNumber = ['1','2','5','10'].includes(baseResult);
        
        // Check Top Slot Match
        if (slotResult.active && slotResult.target === baseResult) {
            effectiveMult = slotResult.mult;
        }

        if (isNumber) {
            // Standard Payout: Bet * Number (plus bet returned)
            // If Top Slot applies: e.g. Bet on 10, Slot says 10 -> 50x. Payout = Bet * 50.
            
            const numVal = parseInt(baseResult);
            
            if (bets[baseResult] > 0) {
                isWin = true;
                let finalMult = numVal;
                
                if (slotResult.active && slotResult.target === baseResult) {
                    finalMult = effectiveMult; // Top slot replaces the standard number multiplier
                }
                
                totalWin = bets[baseResult] * finalMult + bets[baseResult];
            }
        } else {
            // BONUS GAME (Simulated)
            if (bets[baseResult] > 0) {
                isWin = true;
                // Simulate bonus round result
                let bonusMult = Math.floor(Math.random() * 50) + 10; // Random 10x - 60x
                
                if (slotResult.active && slotResult.target === baseResult) {
                    bonusMult = bonusMult * effectiveMult; // Multiply the bonus result!
                }
                
                totalWin = bets[baseResult] * bonusMult;
                els.resTitle.textContent = `${baseResult} BONUS!`;
            }
        }

        // Show Result
        if (isWin) {
            balance += totalWin;
            updateBalance();
            if(!els.resTitle.textContent.includes('BONUS')) {
                els.resTitle.textContent = "YOU WON!";
            }
            els.resAmount.textContent = totalWin;
            els.overlay.classList.remove('hidden');
            tg.HapticFeedback.notificationOccurred('success');
        } else {
            els.resTitle.textContent = baseResult;
            els.resAmount.textContent = "No Win";
            els.overlay.classList.remove('hidden');
            tg.HapticFeedback.notificationOccurred('error');
        }

        // Add to history
        const histRow = document.getElementById('history-row');
        const item = document.createElement('div');
        item.className = `hist-item ${!isNumber ? 'bonus' : ''} ${isWin ? 'win' : ''}`;
        item.textContent = baseResult;
        if(histRow.firstChild) histRow.insertBefore(item, histRow.firstChild);
        else histRow.appendChild(item);
        if(histRow.children.length > 8) histRow.lastChild.remove();

        // Reset
        setTimeout(() => {
            els.overlay.classList.add('hidden');
            gameState = 'BETTING';
            els.spinBtn.disabled = false;
            els.status.textContent = "PLACE YOUR BETS";
            
            // Clear bets
            for(let k in bets) bets[k] = 0;
            document.querySelectorAll('.chip-stack').forEach(e => {
                e.classList.remove('active'); e.textContent = '';
            });
            document.querySelectorAll('.bet-btn').forEach(b => b.style.borderColor = '');
            
        }, 3000);
    }
});