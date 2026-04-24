import { 
    auth, 
    db, 
    ref, 
    get, 
    update, 
    push, 
    serverTimestamp,
    increment 
} from "./firebase-config.js";

console.log('✅ dashboard.js loaded');

let currentUser = null;
let userData = { balance: 0, welcomeBonusClaimed: false, dailyCheckinHistory: {}, hasDeposited: false };
let allTransactions = [];
let allBonuses = [];
let activeInvestments = [];
let referralsList = [];

const PRODUCTS = [
    { id: 'gold', name: 'Gold', price: 3000, dailyReturn: 500, cycle: 60, totalReturn: 30000, image: 'https://i.postimg.cc/FzKytXhg/41e631e69f10e4ea8ff17206420fb094.jpg', description: 'Premium gold bullion (60-day cycle)' },
    { id: 'silver', name: 'Silver', price: 6000, dailyReturn: 1000, cycle: 60, totalReturn: 60000, image: 'https://i.postimg.cc/cLz5XTBy/e96d4cf7c9f675c63c003b8312c26a47.jpg', description: 'Silver coins portfolio (60-day cycle)' },
    { id: 'diamond', name: 'Diamond', price: 12000, dailyReturn: 2000, cycle: 60, totalReturn: 120000, image: 'https://i.postimg.cc/BvG2SKqN/283c27b3ac5d5872cb5757cc078e044f.jpg', description: 'Luxury diamonds (60-day cycle)' },
    { id: 'zinc', name: 'Zinc', price: 30000, dailyReturn: 5000, cycle: 60, totalReturn: 300000, image: 'https://i.postimg.cc/KcVkcMfh/639626b07bca906b32ac1c028c3a6801.jpg', description: 'Industrial zinc (60-day cycle)' },
    { id: 'coal', name: 'Coal', price: 60000, dailyReturn: 10000, cycle: 60, totalReturn: 600000, image: 'https://i.postimg.cc/W4bgqPk2/fe60e3ca82f9787f5850f9a30b8117ce.jpg', description: 'Energy coal (60-day cycle)' },
    { id: 'iron', name: 'Iron', price: 120000, dailyReturn: 20000, cycle: 60, totalReturn: 1200000, image: 'https://i.postimg.cc/fTc9Hb7k/6645f9ba7f16ba0b3282ef6e43c5b035.jpg', description: 'Steel & iron (60-day cycle)' },
    { id: 'Crude Oil', name: 'Crude Oil', price: 240000, dailyReturn: 40000, cycle: 60, totalReturn: 2400000, image: 'https://i.postimg.cc/6qsH1J6t/3d49fa0e4ff803649c8ef3869374e41c.jpg', description: 'Precious Crude Oil (60-day cycle)' }
];

// 🔐 Auth - NON-BLOCKING with immediate UI render
auth.onAuthStateChanged((user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    
    currentUser = user;
    
    // ✅ Render UI IMMEDIATELY so it never shows "Loading..."
    renderBasicUI(user);
    renderAllUI(); // Render with default data
    
    // ✅ Load Firebase data in background (non-blocking)
    loadAllData(user.uid).then(() => {
        renderAllUI(); // Re-render with real data
        startCountdownTimers();
        console.log('🚀 Dashboard updated');
    }).catch(err => console.error('⚠️ Data load issue:', err));
});

// 🎨 Render Basic UI Immediately
function renderBasicUI(user) {    const els = {
        userName: user.displayName || 'Investor',
        userEmail: user.email || '',
        userAvatar: (user.displayName || 'U').charAt(0).toUpperCase(),
        balance: '₦0.00'
    };
    Object.entries(els).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    });
}

// 📥 Load All Data (Parallel + Timeout Protected)
async function loadAllData(uid) {
    const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms));
    
    const tasks = [
        loadUserData(uid).catch(e => console.warn('User load failed:', e)),
        loadActiveInvestments(uid).catch(e => console.warn('Investments load failed:', e)),
        loadTransactionHistory(uid, 'all').catch(e => console.warn('History load failed:', e)),
        loadBonusHistory(uid).catch(e => console.warn('Bonuses load failed:', e)),
        loadReferrals(uid).catch(e => console.warn('Referrals load failed:', e))
    ];
    
    // Race with 15 second timeout
    return Promise.race([
        Promise.allSettled(tasks),
        timeout(15000)
    ]);
}

// 👤 Load User Data - FIXED: Welcome bonus is ONLY ₦300 and added ONCE
async function loadUserData(uid) {
    const snapshot = await get(ref(db, `users/${uid}`));
    
    if (snapshot.exists()) {
        // Existing user - load their data
        userData = snapshot.val();
        
        // Ensure defaults
        userData.balance = userData.balance ?? 0;
        userData.welcomeBonusClaimed = userData.welcomeBonusClaimed ?? false;
        userData.dailyCheckinHistory = userData.dailyCheckinHistory ?? {};
        userData.referralCode = userData.referralCode || generateRefCode();
        userData.hasDeposited = userData.hasDeposited ?? false;
        
        // ✅ ONLY add welcome bonus if NOT already claimed
        if (!userData.welcomeBonusClaimed) {
            const newBalance = (userData.balance || 0) + 300;
                        await Promise.allSettled([
                push(ref(db, 'bonuses'), { 
                    userId: uid, 
                    type: 'welcome_bonus', 
                    amount: 300, 
                    description: 'Welcome bonus', 
                    date: new Date().toISOString() 
                }),
                push(ref(db, 'transactions'), { 
                    userId: uid, 
                    type: 'bonus', 
                    amount: 300, 
                    description: 'Welcome bonus', 
                    status: 'completed', 
                    timestamp: serverTimestamp() 
                }),
                update(ref(db, `users/${uid}`), { 
                    welcomeBonusClaimed: true, 
                    balance: newBalance 
                })
            ]);
            
            userData.welcomeBonusClaimed = true;
            userData.balance = newBalance;
        }
    } else {
        // ✅ NEW user - Start with ₦0 balance, then add ₦300 welcome bonus
        const refCode = generateRefCode();
        
        // First create user with ₦0
        const newUser = {
            email: currentUser.email,
            name: currentUser.displayName || 'Investor',
            balance: 0,  // Start with ZERO
            welcomeBonusClaimed: false,  // Not claimed yet
            dailyCheckinHistory: {},
            referralCode: refCode,
            hasDeposited: false,
            createdAt: serverTimestamp()
        };
        
        await update(ref(db, `users/${uid}`), newUser);
        
        // Now add the ₦300 welcome bonus ONCE
        await Promise.allSettled([
            push(ref(db, 'bonuses'), { 
                userId: uid, 
                type: 'welcome_bonus', 
                amount: 300, 
                description: 'Welcome bonus',                 date: new Date().toISOString() 
            }),
            push(ref(db, 'transactions'), { 
                userId: uid, 
                type: 'bonus', 
                amount: 300, 
                description: 'Welcome bonus', 
                status: 'completed', 
                timestamp: serverTimestamp() 
            }),
            update(ref(db, `users/${uid}`), { 
                welcomeBonusClaimed: true, 
                balance: 300  // Set to exactly ₦300
            })
        ]);
        
        // Update local data
        userData = {
            ...newUser,
            balance: 300,
            welcomeBonusClaimed: true
        };
    }
}

function generateRefCode() {
    return 'REF-' + Math.random().toString(36).substr(2,8).toUpperCase();
}

// 📊 Load Active Investments
async function loadActiveInvestments(uid) {
    const snapshot = await get(ref(db, 'investments'));
    activeInvestments = [];
    if (snapshot.exists()) {
        activeInvestments = Object.entries(snapshot.val())
            .map(([key, val]) => ({ id: key, ...val }))
            .filter(inv => inv.userId === uid && inv.status === 'active')
            .sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
    }
}

// 📜 Load Transaction History
async function loadTransactionHistory(uid, filterType = 'all') {
    const snapshot = await get(ref(db, 'transactions'));
    allTransactions = [];
    if (snapshot.exists()) {
        allTransactions = Object.values(snapshot.val())
            .filter(tx => tx.userId === uid)
            .sort((a, b) => new Date(b.timestamp || b.date) - new Date(a.timestamp || a.date));
    }    renderTransactionHistory(filterType);
}

// 🎁 Load Bonus History
async function loadBonusHistory(uid) {
    const snapshot = await get(ref(db, 'bonuses'));
    allBonuses = [];
    if (snapshot.exists()) {
        allBonuses = Object.values(snapshot.val())
            .filter(b => b.userId === uid)
            .sort((a, b) => new Date(b.date) - new Date(a.date));
    }
    renderBonusHistory();
    updateBonusStats();
}

// 👥 Load Referrals
async function loadReferrals(uid) {
    const snapshot = await get(ref(db, 'users'));
    referralsList = [];
    if (snapshot.exists() && userData?.referralCode) {
        referralsList = Object.values(snapshot.val()).filter(u => u.referredBy === userData.referralCode);
    }
    renderReferrals();
}

// 🎨 Render All UI
function renderAllUI() {
    renderUserInfo();
    updateBalanceCard();
    renderProducts();
    renderActiveInvestments();
    updateReferralCode();
    
    const sec = document.getElementById('activeSection');
    if (sec) sec.style.display = activeInvestments.length > 0 ? 'block' : 'none';
    
    const alert = document.getElementById('depositAlert');
    if (alert) alert.style.display = userData?.hasDeposited ? 'none' : 'block';
}

function renderUserInfo() {
    ['userName', 'userEmail', 'userAvatar'].forEach(id => {
        const el = document.getElementById(id);
        if (el && userData) {
            if (id === 'userName') el.textContent = userData.name || 'Investor';
            if (id === 'userEmail') el.textContent = currentUser?.email || '';
            if (id === 'userAvatar') el.textContent = (userData.name || 'U').charAt(0).toUpperCase();
        }
    });}

function updateBalanceCard() {
    const balanceEl = document.getElementById('balance');
    if (balanceEl) balanceEl.textContent = '₦' + (userData?.balance || 0).toLocaleString();
    
    const welcomeEl = document.getElementById('welcomeBonusInfo');
    if (welcomeEl) {
        const amt = userData?.welcomeBonusClaimed ? 300 : 0;
        welcomeEl.textContent = `🎁 Welcome: ${amt}`;
    }
    
    const btn = document.getElementById('checkinBtn');
    if (btn && userData) {
        const today = new Date().toDateString();
        const can = !userData.dailyCheckinHistory?.[today];
        btn.disabled = !can;
        btn.textContent = can ? '🎁 Claim Daily ₦20' : '✅ Claimed Today';
    }
    
    const earnedEl = document.getElementById('totalEarned');
    if (earnedEl) {
        const total = allBonuses.reduce((s, b) => s + (b.amount || 0), 0);
        earnedEl.textContent = `📈 Earned: ₦${Math.max(total, 0).toLocaleString()}`;
    }
}

// 📦 Render Products
function renderProducts() {
    const quick = document.getElementById('quickProducts');
    const all = document.getElementById('allProducts');
    if (!quick || !all) return;
    
    const html = PRODUCTS.map(p => createProductCard(p)).join('');
    quick.innerHTML = PRODUCTS.slice(0, 3).map(p => createProductCard(p)).join('');
    all.innerHTML = html;
    
    document.querySelectorAll('.invest-btn').forEach(btn => {
        btn.onclick = (e) => { e.preventDefault(); openInvestModal(btn.dataset.productId); };
    });
}

function createProductCard(p) {
    const can = (userData?.balance || 0) >= p.price && userData?.hasDeposited;
    return `
        <div class="product-card">
            <img src="${p.image}" alt="${p.name}" class="product-img" onerror="this.style.display='none'">
            <div class="product-body">
                <div class="product-name">${p.name}</div>
                <div class="product-desc">${p.description}</div>                <div class="product-price">₦${p.price.toLocaleString()}</div>
                <div class="product-return">⬆️ ${p.dailyReturn.toLocaleString()} daily</div>
                <button class="invest-btn" data-product-id="${p.id}" ${!can ? 'disabled' : ''}>
                    ${!userData?.hasDeposited ? 'Deposit First' : !can ? 'Insufficient Balance' : 'Invest Now'}
                </button>
            </div>
        </div>`;
}

// 💼 Render Active Investments
function renderActiveInvestments() {
    const container = document.getElementById('activeList');
    const section = document.getElementById('activeSection');
    if (!container) return;
    if (section) section.style.display = activeInvestments.length > 0 ? 'block' : 'none';
    
    if (activeInvestments.length === 0) {
        container.innerHTML = `<div class="empty"><span class="empty-icon">📭</span><p>No active investments</p></div>`;
        return;
    }
    
    container.innerHTML = activeInvestments.map(inv => {
        const product = PRODUCTS.find(p => p.id === inv.productId) || {};
        const invId = inv.id || btoa(inv.startDate + inv.productId);
        const date = new Date(inv.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return `
            <div class="investment-card">
                <div class="inv-header">
                    <span class="inv-name">${inv.productName || product.name || 'Investment'}</span>
                    <span class="inv-amount">₦${(inv.amount || 0).toLocaleString()}</span>
                </div>
                <div class="inv-details">
                    <span>📅 ${date}</span>
                    <span class="inv-return">+₦${(inv.dailyReturn || 0).toLocaleString()}/day</span>
                    <span class="countdown" data-inv-id="${invId}" data-start="${inv.startDate}" data-payout="${inv.lastPayoutDate || inv.startDate}">⏰ Loading...</span>
                </div>
            </div>`;
    }).join('');
    updateCountdowns();
}

// ⏱️ Timers
function startCountdownTimers() {
    processDailyReturns();
    setInterval(processDailyReturns, 60000);
    setInterval(updateCountdowns, 1000);
}

// 💰 Daily Returns
async function processDailyReturns() {    if (!activeInvestments.length || !currentUser || !userData) return;
    
    const now = new Date(), uid = currentUser.uid;
    
    for (const inv of activeInvestments) {
        try {
            const last = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : new Date(inv.startDate);
            const hours = (now - last) / (1000 * 60 * 60);
            if (hours >= 24) {
                await update(ref(db, `users/${uid}`), { balance: increment(inv.dailyReturn) });
                // Update investment last payout
                const snap = await get(ref(db, 'investments'));
                if (snap.exists()) {
                    for (const [k, v] of Object.entries(snap.val())) {
                        if (v.userId === uid && v.startDate === inv.startDate) {
                            await update(ref(db, `investments/${k}`), { lastPayoutDate: serverTimestamp() });
                            break;
                        }
                    }
                }
                await Promise.allSettled([
                    push(ref(db, 'bonuses'), { userId: uid, type: 'daily_return', amount: inv.dailyReturn, description: `Daily from ${inv.productName}`, date: new Date().toISOString() }),
                    push(ref(db, 'transactions'), { userId: uid, type: 'return', amount: inv.dailyReturn, description: `Daily return`, status: 'completed', timestamp: serverTimestamp() })
                ]);
                userData.balance = (userData.balance || 0) + inv.dailyReturn;
                updateBalanceCard();
            }
        } catch (e) { console.error('Daily return error:', e); }
    }
}

// ⏰ Countdowns
function updateCountdowns() {
    activeInvestments.forEach(inv => {
        const el = document.querySelector(`[data-inv-id="${inv.id}"]`);
        if (!el) return;
        const last = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : new Date(inv.startDate);
        const hours = (new Date() - last) / (1000 * 60 * 60);
        if (hours >= 24) {
            el.textContent = '✅ Ready';
            el.parentElement.style.background = '#10b981';
        } else {
            const next = new Date(last.getTime() + 24 * 60 * 60 * 1000);
            const left = next - new Date();
            if (left > 0) {
                const h = Math.floor(left / 3600000);
                const m = Math.floor((left % 3600000) / 60000);
                const s = Math.floor((left % 60000) / 1000);
                el.textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
            }        }
    });
}

// 📋 Transaction History
function renderTransactionHistory(filterType = 'all') {
    const tbody = document.getElementById('historyBody');
    if (!tbody) return;
    let list = filterType === 'all' ? allTransactions : allTransactions.filter(t => t.type === filterType);
    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty">📭 No transactions</td></tr>';
        return;
    }
    tbody.innerHTML = list.slice(0, 50).map(tx => {
        const d = tx.timestamp || tx.date;
        const color = ['deposit','return','bonus'].includes(tx.type) ? '#10b981' : '#ef4444';
        return `<tr>
            <td><span class="tx-type tx-${tx.type}">${tx.type}</span></td>
            <td>${tx.description||'Transaction'}</td>
            <td style="color:${color};font-weight:600">₦${(tx.amount||0).toLocaleString()}</td>
            <td><span class="status ${tx.status||'pending'}">${tx.status||'pending'}</span></td>
            <td>${d ? new Date(d).toLocaleString() : 'N/A'}</td>
        </tr>`;
    }).join('');
}

// 🎁 Bonus History
function renderBonusHistory() {
    const c = document.getElementById('bonusHistoryList');
    if (!c) return;
    if (allBonuses.length === 0) { c.innerHTML = '<div class="empty">🎁 No bonuses yet</div>'; return; }
    c.innerHTML = allBonuses.slice(0,20).map(b => `
        <div class="bonus-item">
            <div class="bonus-info">
                <div>${(b.type||'BONUS').toUpperCase().replace('_',' ')}</div>
                <div>${b.description||new Date(b.date).toLocaleDateString()}</div>
            </div>
            <div class="bonus-amount">+₦${(b.amount||0).toLocaleString()}</div>
        </div>`).join('');
}

function updateBonusStats() {
    const stats = {
        welcomeBonusAmt: userData?.welcomeBonusClaimed ? 300 : 0,
        checkinTotal: Object.keys(userData?.dailyCheckinHistory||{}).length * 20,
        refBonusTotal: Math.round(allBonuses.filter(b=>b.type==='referral').reduce((s,b)=>s+(b.amount||0),0)),
        returnTotal: Math.round(allBonuses.filter(b=>['return','daily_return'].includes(b.type)).reduce((s,b)=>s+(b.amount||0),0))
    };
    Object.entries(stats).forEach(([id,val]) => {
        const el = document.getElementById(id);        if (el) el.textContent = '₦' + val.toLocaleString();
    });
}

// 👥 Referrals
function renderReferrals() {
    const totalEl = document.getElementById('totalRefs');
    const earnEl = document.getElementById('refEarnings');
    if (totalEl) totalEl.textContent = referralsList.length;
    if (earnEl) {
        const earn = referralsList.reduce((t,r) => {
            const invs = activeInvestments.filter(i => i.userId === r.uid);
            return t + (invs.reduce((s,i)=>s+(i.amount||0),0) * 0.04);
        }, 0);
        earnEl.textContent = '₦' + Math.round(earn).toLocaleString();
    }
    const tbody = document.getElementById('refsBody');
    if (!tbody) return;
    if (referralsList.length === 0) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No referrals</td></tr>'; return; }
    tbody.innerHTML = referralsList.map(r => {
        const invs = activeInvestments.filter(i => i.userId === r.uid);
        const invested = invs.reduce((s,i)=>s+(i.amount||0),0);
        return `<tr><td>${r.name?.split(' ')[0]||'User'}</td><td>${r.createdAt?new Date(r.createdAt).toLocaleDateString():'Recently'}</td><td>₦${Math.round(invested).toLocaleString()}</td><td style="color:#10b981;font-weight:600">+₦${Math.round(invested*0.04).toLocaleString()}</td></tr>`;
    }).join('');
}

function updateReferralCode() {
    const el = document.getElementById('refCode');
    if (el && userData?.referralCode) el.textContent = userData.referralCode;
}

// 🎁 Daily Check-in
window.dailyCheckIn = async function() {
    if (!userData || !currentUser) return showAlert('User not loaded','error');
    const today = new Date().toDateString();
    if (userData.dailyCheckinHistory?.[today]) return showAlert('✅ Already claimed!','success');
    try {
        const newBal = (userData.balance||0) + 20;
        const newHist = { ...userData.dailyCheckinHistory, [today]: { amount:20, claimedAt:new Date().toISOString() } };
        await Promise.allSettled([
            update(ref(db, `users/${currentUser.uid}`), { balance: newBal, dailyCheckinHistory: newHist }),
            push(ref(db, 'bonuses'), { userId: currentUser.uid, type: 'daily_checkin', amount: 20, description: 'Daily check-in', date: new Date().toISOString() }),
            push(ref(db, 'transactions'), { userId: currentUser.uid, type: 'bonus', amount: 20, description: 'Daily check-in', status: 'completed', timestamp: serverTimestamp() })
        ]);
        userData.balance = newBal; userData.dailyCheckinHistory = newHist;
        updateBalanceCard(); loadBonusHistory(currentUser.uid); loadTransactionHistory(currentUser.uid,'all');
        showAlert('🎉 20 claimed!','success');
    } catch(e) { showAlert('Error: '+e.message,'error'); }
};
// 💼 Investment Modal
window.openInvestModal = function(pid) {
    const p = PRODUCTS.find(x=>x.id===pid);
    if (!p || !userData) return showAlert('Product not found','error');
    if (!userData.hasDeposited) return showAlert('⚠️ Deposit first','error');
    const bal = userData.balance||0;
    if (bal < p.price) return showAlert(`❌ Need ₦${p.price.toLocaleString()}`,'error');
    
    const body = document.getElementById('modalBody');
    if (body) body.innerHTML = `
        <div style="text-align:center;margin-bottom:20px;">
            <img src="${p.image}" style="width:100%;max-width:280px;height:160px;object-fit:cover;border-radius:8px;margin-bottom:12px;" onerror="this.style.display='none'">
            <h3 style="color:var(--primary);margin:8px 0;">${p.name}</h3>
            <p style="color:var(--gray);font-size:0.9rem;">${p.description}</p>
        </div>
        <div style="background:var(--light);padding:15px;border-radius:8px;margin-bottom:20px;">
            <p style="margin:8px 0;"><strong>Amount:</strong> <span style="color:var(--primary);font-size:1.2rem">₦${p.price.toLocaleString()}</span></p>
            <p style="margin:8px 0;"><strong>Daily Return:</strong> <span style="color:var(--success)">₦${p.dailyReturn.toLocaleString()}</span></p>
            <p style="margin:8px 0;"><strong>60-Day Total:</strong> <span style="color:var(--success);font-weight:600">₦${p.totalReturn.toLocaleString()}</span></p>
            <p style="margin:8px 0;"><strong>Balance After:</strong> ₦${(bal-p.price).toLocaleString()}</p>
        </div>
        <button class="claim-btn" style="background:var(--primary);color:white" onclick="confirmInvestment('${p.id}')">✅ Confirm</button>
        <button class="claim-btn" style="background:var(--gray);margin-top:10px" onclick="closeModal()">Cancel</button>`;
    const modal = document.getElementById('investModal');
    if (modal) modal.classList.add('show');
};

// ✅ Confirm Investment
window.confirmInvestment = async function(pid) {
    const p = PRODUCTS.find(x=>x.id===pid);
    if (!p || !currentUser || !userData) return;
    const bal = userData.balance||0;
    if (bal < p.price) return showAlert('❌ Insufficient balance','error');
    try {
        const newBal = bal - p.price;
        await Promise.allSettled([
            push(ref(db, 'investments'), { userId: currentUser.uid, productId: p.id, productName: p.name, amount: p.price, dailyReturn: p.dailyReturn, returnPercent: Math.round((p.dailyReturn/p.price)*100), cycle: p.cycle||60, totalReturn: p.totalReturn, status: 'active', startDate: new Date().toISOString(), lastPayoutDate: serverTimestamp() }),
            update(ref(db, `users/${currentUser.uid}`), { balance: newBal, hasInvested: true }),
            push(ref(db, 'transactions'), { userId: currentUser.uid, type: 'investment', amount: p.price, description: `Invested in ${p.name}`, status: 'completed', timestamp: serverTimestamp() })
        ]);
        // Referral commission
        if (userData.referredBy) {
            const snap = await get(ref(db, 'users'));
            if (snap.exists()) {
                const ref = Object.entries(snap.val()).find(([_,d]) => d.referralCode === userData.referredBy);
                if (ref) {
                    const comm = p.price * 0.04;
                    await Promise.allSettled([
                        update(ref(db, `users/${ref[0]}`), { balance: increment(comm) }),
                        push(ref(db, 'bonuses'), { userId: ref[0], type: 'referral', amount: comm, description: `4% from ${userData.name}'s investment`, date: new Date().toISOString() }),                        push(ref(db, 'transactions'), { userId: ref[0], type: 'bonus', amount: comm, description: 'Referral commission', status: 'completed', timestamp: serverTimestamp() })
                    ]);
                }
            }
        }
        userData.balance = newBal; closeModal();
        await loadActiveInvestments(currentUser.uid); renderAllUI();
        showAlert(`✅ Invested ₦${p.price.toLocaleString()}`,'success');
    } catch(e) { showAlert('Error: '+e.message,'error'); }
};

// 📋 Utilities
window.copyCode = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        try { await navigator.clipboard.writeText(code); showAlert('✅ Copied!','success'); }
        catch { showAlert('❌ Failed','error'); }
    }
};
window.shareLink = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        const url = `${window.location.origin}/?ref=${code}`;
        try { await navigator.clipboard.writeText(url); showAlert('✅ Link copied!','success'); }
        catch { prompt('Copy:', url); }
    }
};
window.filterHistory = function(type, btn) {
    document.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    if (currentUser) loadTransactionHistory(currentUser.uid, type);
};
window.showTab = function(name) {
    document.querySelectorAll('.tab-content').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.tab-button').forEach(b=>b.classList.remove('active'));
    const el = document.getElementById(name); if (el) el.classList.add('active');
    document.querySelectorAll('.tab-button').forEach(btn => { if (btn.getAttribute('onclick')?.includes(name)) btn.classList.add('active'); });
    if (currentUser) { if (name==='history') loadTransactionHistory(currentUser.uid,'all'); else if (name==='bonuses') loadBonusHistory(currentUser.uid); else if (name==='refer') loadReferrals(currentUser.uid); }
};
window.logout = async function() { if (confirm('Logout?')) { try { await auth.signOut(); window.location.href='index.html'; } catch(e) { showAlert('Logout error','error'); } } };
window.showAlert = function(msg, type='success') {
    const alerts = { success: document.getElementById('successAlert'), error: document.getElementById('errorAlert') };
    const msgs = { success: document.getElementById('successMsg'), error: document.getElementById('errorMsg') };
    Object.values(alerts).forEach(a=>a?.classList.remove('show'));
    if (alerts[type] && msgs[type]) { msgs[type].textContent = msg; alerts[type].classList.add('show'); setTimeout(()=>alerts[type]?.classList.remove('show'),5000); }
    else alert(msg);
};
window.closeModal = function() { const m = document.getElementById('investModal'); if (m) m.classList.remove('show'); };

console.log('✅ dashboard.js ready - UI loads immediately');