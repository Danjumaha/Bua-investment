// dashboard.js - WORKING VERSION WITH DEBUG MODE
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

// 🔧 DEBUG MODE - Set to true to see detailed logs in console
const DEBUG = true;

console.log('🚀 dashboard.js loading...');

// Global state
let currentUser = null;
let userData = { 
    balance: 0, 
    welcomeBonusClaimed: false, 
    dailyCheckinHistory: {}, 
    hasDeposited: false,
    name: 'Investor'
};
let allTransactions = [];
let allBonuses = [];
let activeInvestments = [];
let referralsList = [];
let dataLoaded = false;

// 📦 Investment Products
const PRODUCTS = [
    { id: 'gold', name: 'Gold', price: 3000, dailyReturn: 500, cycle: 60, totalReturn: 30000, image: 'https://i.postimg.cc/FzKytXhg/41e631e69f10e4ea8ff17206420fb094.jpg', description: 'Premium gold bullion (60-day cycle)' },
    { id: 'silver', name: 'Silver', price: 6000, dailyReturn: 1000, cycle: 60, totalReturn: 60000, image: 'https://i.postimg.cc/cLz5XTBy/e96d4cf7c9f675c63c003b8312c26a47.jpg', description: 'Silver coins portfolio (60-day cycle)' },
    { id: 'diamond', name: 'Diamond', price: 12000, dailyReturn: 2000, cycle: 60, totalReturn: 120000, image: 'https://i.postimg.cc/BvG2SKqN/283c27b3ac5d5872cb5757cc078e044f.jpg', description: 'Luxury diamonds (60-day cycle)' },
    { id: 'zinc', name: 'Zinc', price: 30000, dailyReturn: 5000, cycle: 60, totalReturn: 300000, image: 'https://i.postimg.cc/KcVkcMfh/639626b07bca906b32ac1c028c3a6801.jpg', description: 'Industrial zinc (60-day cycle)' },
    { id: 'coal', name: 'Coal', price: 60000, dailyReturn: 10000, cycle: 60, totalReturn: 600000, image: 'https://i.postimg.cc/W4bgqPk2/fe60e3ca82f9787f5850f9a30b8117ce.jpg', description: 'Energy coal (60-day cycle)' },
    { id: 'iron', name: 'Iron', price: 120000, dailyReturn: 20000, cycle: 60, totalReturn: 1200000, image: 'https://i.postimg.cc/fTc9Hb7k/6645f9ba7f16ba0b3282ef6e43c5b035.jpg', description: 'Steel & iron (60-day cycle)' },
    { id: 'Crude Oil', name: 'Crude Oil', price: 240000, dailyReturn: 40000, cycle: 60, totalReturn: 2400000, image: 'https://i.postimg.cc/6qsH1J6t/3d49fa0e4ff803649c8ef3869374e41c.jpg', description: 'Precious Crude Oil (60-day cycle)' }
];

// 🔐 AUTH STATE - Main entry point
auth.onAuthStateChanged(async (user) => {
    try {
        log('🔐 Auth state changed:', user ? 'LOGGED IN' : 'LOGGED OUT');
        
        if (!user) {
            log('⚠️ No user - redirecting to login');            window.location.href = 'index.html';
            return;
        }
        
        currentUser = user;
        
        // ✅ STEP 1: Render UI immediately (no loading screen)
        renderBasicUI(user);
        renderAllUI(); // Render with default/empty data
        
        // ✅ STEP 2: Load data in background
        await loadAllData(user.uid);
        
        // ✅ STEP 3: Re-render with real data + start timers
        renderAllUI();
        startCountdownTimers();
        dataLoaded = true;
        
        log('✅ Dashboard fully loaded!');
        
    } catch (error) {
        console.error('💥 Critical error in auth flow:', error);
        showAlert('Failed to load dashboard. Please refresh.', 'error');
        // Still show basic UI so page isn't blank
        renderBasicUI(user);
    }
});

// 🎨 Render Basic UI (runs immediately)
function renderBasicUI(user) {
    log('🎨 Rendering basic UI...');
    
    const userNameEl = document.getElementById('userName');
    const userEmailEl = document.getElementById('userEmail');
    const userAvatarEl = document.getElementById('userAvatar');
    const balanceEl = document.getElementById('balance');
    
    if (userNameEl) userNameEl.textContent = userData.name || user.displayName || 'Investor';
    if (userEmailEl) userEmailEl.textContent = user.email || '';
    if (userAvatarEl) userAvatarEl.textContent = (userData.name || user.displayName || 'U').charAt(0).toUpperCase();
    if (balanceEl) balanceEl.textContent = '₦' + (userData.balance || 0).toLocaleString();
    
    // Hide loading indicators if they exist
    const loaders = document.querySelectorAll('.loading, .loader');
    loaders.forEach(el => el.style.display = 'none');
}

// 📥 Load All Data
async function loadAllData(uid) {
    log('📥 Loading all data for user:', uid);    
    try {
        // Load everything in parallel, but don't fail if one fails
        await Promise.allSettled([
            loadUserData(uid),
            loadActiveInvestments(uid),
            loadTransactionHistory(uid, 'all'),
            loadBonusHistory(uid),
            loadReferrals(uid)
        ]);
        log('✅ All data loads attempted');
    } catch (error) {
        console.error('⚠️ Some data failed to load:', error);
    }
}

// 👤 Load User Data + Calculate Missed Returns
async function loadUserData(uid) {
    log('👤 Loading user data...');
    
    try {
        const snapshot = await get(ref(db, `users/${uid}`));
        
        if (snapshot.exists()) {
            // Existing user
            userData = { ...userData, ...snapshot.val() };
            log('📊 Loaded user data:', userData);
            
            // Ensure defaults
            userData.balance = userData.balance ?? 0;
            userData.welcomeBonusClaimed = userData.welcomeBonusClaimed ?? false;
            userData.dailyCheckinHistory = userData.dailyCheckinHistory ?? {};
            userData.referralCode = userData.referralCode || generateRefCode();
            userData.hasDeposited = userData.hasDeposited ?? false;
            userData.name = userData.name || currentUser.displayName || 'Investor';
            
            // ✅ Calculate missed returns (WORKS OFFLINE!)
            await calculateMissedReturns(uid);
            
            // Welcome bonus for new users who haven't claimed
            if (!userData.welcomeBonusClaimed) {
                await addWelcomeBonus(uid);
            }
        } else {
            // New user
            await createNewUser(uid);
        }
        
        log('✅ User data loaded successfully');
        return true;        
    } catch (error) {
        console.error('❌ Failed to load user data:', error);
        // Don't crash - use defaults
        userData.referralCode = userData.referralCode || generateRefCode();
        return false;
    }
}

// ✅ Add Welcome Bonus (₦300 one-time)
async function addWelcomeBonus(uid) {
    log('🎁 Adding welcome bonus...');
    
    try {
        const newBalance = (userData.balance || 0) + 300;
        
        await Promise.all([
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
                balance: newBalance,
                name: userData.name
            })
        ]);
        
        userData.welcomeBonusClaimed = true;
        userData.balance = newBalance;
        log('✅ Welcome bonus added: ₦300');
        
    } catch (error) {
        console.error('⚠️ Welcome bonus failed (non-critical):', error);
    }
}

// ✅ Create New User
async function createNewUser(uid) {    log('✨ Creating new user...');
    
    const refCode = generateRefCode();
    const newUser = {
        email: currentUser.email,
        name: currentUser.displayName || 'Investor',
        balance: 0,
        welcomeBonusClaimed: false,
        dailyCheckinHistory: {},
        referralCode: refCode,
        hasDeposited: false,
        createdAt: serverTimestamp()
    };
    
    await update(ref(db, `users/${uid}`), newUser);
    
    // Add welcome bonus immediately
    await addWelcomeBonus(uid);
    
    userData = { ...userData, ...newUser, balance: 300, welcomeBonusClaimed: true };
    log('✅ New user created with ₦300 bonus');
}

// ✅ Calculate Missed Returns (Offline Support)
async function calculateMissedReturns(uid) {
    log('🔄 Checking for missed returns...');
    
    try {
        const now = new Date();
        const investmentsSnapshot = await get(ref(db, 'investments'));
        
        if (!investmentsSnapshot.exists()) {
            log('📭 No investments found');
            return;
        }
        
        const userInvestments = Object.entries(investmentsSnapshot.val())
            .map(([key, val]) => ({ id: key, ...val }))
            .filter(inv => inv.userId === uid && inv.status === 'active');
        
        if (userInvestments.length === 0) {
            log('📭 No active investments for this user');
            return;
        }
        
        let totalMissed = 0;
        const updates = [];
        
        for (const inv of userInvestments) {
            const lastPayout = inv.lastPayoutDate                 ? new Date(inv.lastPayoutDate) 
                : new Date(inv.startDate);
            
            const hoursPassed = (now - lastPayout) / (1000 * 60 * 60);
            const daysPassed = Math.floor(hoursPassed / 24);
            
            if (daysPassed > 0 && inv.dailyReturn > 0) {
                const missedAmount = daysPassed * inv.dailyReturn;
                totalMissed += missedAmount;
                
                const newLastPayout = new Date(lastPayout.getTime() + (daysPassed * 24 * 60 * 60 * 1000));
                
                updates.push(
                    update(ref(db, `investments/${inv.id}`), { 
                        lastPayoutDate: newLastPayout.toISOString() 
                    }),
                    push(ref(db, 'bonuses'), { 
                        userId: uid, 
                        type: daysPassed > 1 ? 'missed_daily_return' : 'daily_return',
                        amount: missedAmount, 
                        description: `${daysPassed} day(s) return from ${inv.productName}`, 
                        date: now.toISOString() 
                    }),
                    push(ref(db, 'transactions'), { 
                        userId: uid, 
                        type: 'return', 
                        amount: missedAmount, 
                        description: daysPassed > 1 ? `Missed ${daysPassed} day(s) return` : 'Daily return', 
                        status: 'completed', 
                        timestamp: serverTimestamp() 
                    })
                );
                
                log(`📊 ${inv.productName}: +₦${missedAmount} for ${daysPassed} missed day(s)`);
            }
        }
        
        if (totalMissed > 0) {
            await Promise.allSettled(updates);
            await update(ref(db, `users/${uid}`), { 
                balance: increment(totalMissed) 
            });
            userData.balance = (userData.balance || 0) + totalMissed;
            log(`✅ Added ₦${totalMissed} missed returns`);
        }
        
    } catch (error) {
        console.error('⚠️ Missed returns calculation failed:', error);
    }
}
function generateRefCode() {
    return 'REF-' + Math.random().toString(36).substr(2, 8).toUpperCase();
}

// 📊 Load Active Investments
async function loadActiveInvestments(uid) {
    try {
        const snapshot = await get(ref(db, 'investments'));
        activeInvestments = [];
        
        if (snapshot.exists()) {
            activeInvestments = Object.entries(snapshot.val())
                .map(([key, val]) => ({ id: key, ...val }))
                .filter(inv => inv.userId === uid && inv.status === 'active')
                .sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
        }
        log(`💼 Loaded ${activeInvestments.length} active investments`);
    } catch (error) {
        console.error('⚠️ Failed to load investments:', error);
    }
}

// 📜 Load Transaction History
async function loadTransactionHistory(uid, filterType = 'all') {
    try {
        const snapshot = await get(ref(db, 'transactions'));
        allTransactions = [];
        
        if (snapshot.exists()) {
            allTransactions = Object.values(snapshot.val())
                .filter(tx => tx.userId === uid)
                .sort((a, b) => new Date(b.timestamp || b.date) - new Date(a.timestamp || a.date));
        }
        renderTransactionHistory(filterType);
        log(`📜 Loaded ${allTransactions.length} transactions`);
    } catch (error) {
        console.error('⚠️ Failed to load transactions:', error);
    }
}

// 🎁 Load Bonus History
async function loadBonusHistory(uid) {
    try {
        const snapshot = await get(ref(db, 'bonuses'));
        allBonuses = [];
        
        if (snapshot.exists()) {
            allBonuses = Object.values(snapshot.val())
                .filter(b => b.userId === uid)                .sort((a, b) => new Date(b.date) - new Date(a.date));
        }
        renderBonusHistory();
        updateBonusStats();
        log(`🎁 Loaded ${allBonuses.length} bonuses`);
    } catch (error) {
        console.error('⚠️ Failed to load bonuses:', error);
    }
}

// 👥 Load Referrals
async function loadReferrals(uid) {
    try {
        const snapshot = await get(ref(db, 'users'));
        referralsList = [];
        
        if (snapshot.exists() && userData?.referralCode) {
            referralsList = Object.values(snapshot.val())
                .filter(u => u.referredBy === userData.referralCode);
        }
        renderReferrals();
        log(`👥 Loaded ${referralsList.length} referrals`);
    } catch (error) {
        console.error('⚠️ Failed to load referrals:', error);
    }
}

// 🎨 Render All UI Components
function renderAllUI() {
    if (!dataLoaded && DEBUG) {
        log('⚠️ Rendering with default data (not fully loaded yet)');
    }
    
    renderUserInfo();
    updateBalanceCard();
    renderProducts();
    renderActiveInvestments();
    updateReferralCode();
    
    // Toggle sections based on data
    const sec = document.getElementById('activeSection');
    if (sec) sec.style.display = activeInvestments.length > 0 ? 'block' : 'none';
    
    const alert = document.getElementById('depositAlert');
    if (alert) alert.style.display = userData?.hasDeposited ? 'none' : 'block';
}

function renderUserInfo() {
    const els = [
        { id: 'userName', val: userData.name || 'Investor' },        { id: 'userEmail', val: currentUser?.email || '' },
        { id: 'userAvatar', val: (userData.name || 'U').charAt(0).toUpperCase() }
    ];
    
    els.forEach(({id, val}) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    });
}

function updateBalanceCard() {
    const balanceEl = document.getElementById('balance');
    if (balanceEl) {
        balanceEl.textContent = '₦' + (userData?.balance || 0).toLocaleString();
    }
    
    const welcomeEl = document.getElementById('welcomeBonusInfo');
    if (welcomeEl) {
        const amt = userData?.welcomeBonusClaimed ? 300 : 0;
        welcomeEl.textContent = `🎁 Welcome: ₦${amt.toLocaleString()}`;
    }
    
    const btn = document.getElementById('checkinBtn');
    if (btn) {
        const today = new Date().toDateString();
        const can = !userData.dailyCheckinHistory?.[today];
        btn.disabled = !can;
        btn.textContent = can ? '🎁 Claim Daily ₦20' : '✅ Claimed Today';
        btn.onclick = can ? dailyCheckIn : null;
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
    
    // Re-attach click handlers
    document.querySelectorAll('.invest-btn').forEach(btn => {        btn.onclick = (e) => { 
            e.preventDefault(); 
            openInvestModal(btn.dataset.productId); 
        };
    });
}

function createProductCard(p) {
    const can = (userData?.balance || 0) >= p.price && userData?.hasDeposited;
    const btnText = !userData?.hasDeposited ? 'Deposit First' : !can ? 'Insufficient Balance' : 'Invest Now';
    const disabled = !can ? 'disabled' : '';
    
    return `
        <div class="product-card">
            <img src="${p.image}" alt="${p.name}" class="product-img" onerror="this.style.display='none';this.parentElement.querySelector('.product-name').style.marginTop='20px'">
            <div class="product-body">
                <div class="product-name">${p.name}</div>
                <div class="product-desc">${p.description}</div>
                <div class="product-price">₦${p.price.toLocaleString()}</div>
                <div class="product-return">⬆️ ₦${p.dailyReturn.toLocaleString()} daily</div>
                <button class="invest-btn" data-product-id="${p.id}" ${disabled}>
                    ${btnText}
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
        container.innerHTML = `<div class="empty"><span class="empty-icon">📭</span><p>No active investments</p><small>Start investing to see returns here!</small></div>`;
        return;
    }
    
    container.innerHTML = activeInvestments.map(inv => {
        const product = PRODUCTS.find(p => p.id === inv.productId) || {};
        const invId = inv.id || btoa(inv.startDate + inv.productId).slice(0, 20);
        const date = new Date(inv.startDate).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
        
        return `
            <div class="investment-card">
                <div class="inv-header">
                    <span class="inv-name">${inv.productName || product.name || 'Investment'}</span>
                    <span class="inv-amount">₦${(inv.amount || 0).toLocaleString()}</span>                </div>
                <div class="inv-details">
                    <span>📅 Started: ${date}</span>
                    <span class="inv-return">+₦${(inv.dailyReturn || 0).toLocaleString()}/day</span>
                    <span class="countdown" data-inv-id="${invId}" data-start="${inv.startDate}" data-payout="${inv.lastPayoutDate || inv.startDate}">⏰ Calculating...</span>
                </div>
            </div>`;
    }).join('');
    
    updateCountdowns();
}

// ⏱️ Start Timers
function startCountdownTimers() {
    log('⏱️ Starting timers...');
    processDailyReturns(); // Check immediately
    setInterval(processDailyReturns, 60000); // Check every minute while online
    setInterval(updateCountdowns, 1000); // Update UI every second
}

// 💰 Process Daily Returns (Online)
async function processDailyReturns() {
    if (!activeInvestments.length || !currentUser || !userData) return;
    
    const now = new Date();
    const uid = currentUser.uid;
    let totalReturns = 0;
    
    for (const inv of activeInvestments) {
        try {
            const last = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : new Date(inv.startDate);
            const hours = (now - last) / (1000 * 60 * 60);
            
            if (hours >= 24) {
                const daysToProcess = Math.floor(hours / 24);
                const returnAmount = daysToProcess * inv.dailyReturn;
                totalReturns += returnAmount;
                
                const newLastPayout = new Date(last.getTime() + (daysToProcess * 24 * 60 * 60 * 1000));
                
                // Find and update the investment record
                const investmentsSnap = await get(ref(db, 'investments'));
                if (investmentsSnap.exists()) {
                    for (const [k, v] of Object.entries(investmentsSnap.val())) {
                        if (v.userId === uid && v.startDate === inv.startDate && v.status === 'active') {
                            await update(ref(db, `investments/${k}`), { 
                                lastPayoutDate: newLastPayout.toISOString() 
                            });
                            break;
                        }                    }
                }
                
                // Record for audit
                if (daysToProcess > 0) {
                    await Promise.allSettled([
                        push(ref(db, 'bonuses'), { 
                            userId: uid, 
                            type: daysToProcess > 1 ? 'missed_daily_return' : 'daily_return',
                            amount: returnAmount, 
                            description: `${daysToProcess} day(s) return from ${inv.productName}`, 
                            date: now.toISOString() 
                        }),
                        push(ref(db, 'transactions'), { 
                            userId: uid, 
                            type: 'return', 
                            amount: returnAmount, 
                            description: daysToProcess > 1 ? `Missed ${daysToProcess} days return` : 'Daily return', 
                            status: 'completed', 
                            timestamp: serverTimestamp() 
                        })
                    ]);
                }
            }
        } catch (e) { 
            if (DEBUG) console.error('Daily return error:', e);
        }
    }
    
    if (totalReturns > 0) {
        await update(ref(db, `users/${uid}`), { balance: increment(totalReturns) });
        userData.balance = (userData.balance || 0) + totalReturns;
        updateBalanceCard();
        log(`✅ Added ₦${totalReturns} returns while online`);
    }
}

// ⏰ Update Countdown UI
function updateCountdowns() {
    activeInvestments.forEach(inv => {
        const el = document.querySelector(`[data-inv-id="${inv.id}"]`);
        if (!el) return;
        
        const last = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : new Date(inv.startDate);
        const hours = (new Date() - last) / (1000 * 60 * 60);
        
        if (hours >= 24) {
            el.textContent = '✅ Ready';
            el.style.color = '#10b981';
            el.style.fontWeight = '600';        } else {
            const next = new Date(last.getTime() + 24 * 60 * 60 * 1000);
            const left = next - new Date();
            if (left > 0) {
                const h = Math.floor(left / 3600000);
                const m = Math.floor((left % 3600000) / 60000);
                const s = Math.floor((left % 60000) / 1000);
                el.textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
            } else {
                el.textContent = '✅ Ready';
            }
        }
    });
}

// 📋 Render Transaction History
function renderTransactionHistory(filterType = 'all') {
    const tbody = document.getElementById('historyBody');
    if (!tbody) return;
    
    let list = filterType === 'all' ? allTransactions : allTransactions.filter(t => t.type === filterType);
    
    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty">📭 No transactions yet</td></tr>';
        return;
    }
    
    tbody.innerHTML = list.slice(0, 50).map(tx => {
        const d = tx.timestamp || tx.date;
        const isCredit = ['deposit','return','bonus'].includes(tx.type);
        const color = isCredit ? '#10b981' : '#ef4444';
        const sign = isCredit ? '+' : '-';
        
        return `<tr>
            <td><span class="tx-type tx-${tx.type}">${tx.type}</span></td>
            <td>${tx.description || 'Transaction'}</td>
            <td style="color:${color};font-weight:600">${sign}₦${(tx.amount||0).toLocaleString()}</td>
            <td><span class="status ${tx.status||'pending'}">${tx.status||'pending'}</span></td>
            <td>${d ? new Date(d).toLocaleString('en-NG') : 'N/A'}</td>
        </tr>`;
    }).join('');
}

// 🎁 Render Bonus History
function renderBonusHistory() {
    const c = document.getElementById('bonusHistoryList');
    if (!c) return;
    
    if (allBonuses.length === 0) { 
        c.innerHTML = '<div class="empty">🎁 No bonuses yet</div>';         return; 
    }
    
    c.innerHTML = allBonuses.slice(0, 20).map(b => `
        <div class="bonus-item">
            <div class="bonus-info">
                <div><strong>${(b.type||'BONUS').toUpperCase().replace('_',' ')}</strong></div>
                <div style="font-size:0.85rem;color:var(--gray)">${b.description || new Date(b.date).toLocaleDateString('en-NG')}</div>
            </div>
            <div class="bonus-amount">+₦${(b.amount||0).toLocaleString()}</div>
        </div>`).join('');
}

function updateBonusStats() {
    const stats = {
        welcomeBonusAmt: userData?.welcomeBonusClaimed ? 300 : 0,
        checkinTotal: Object.keys(userData?.dailyCheckinHistory||{}).length * 20,
        refBonusTotal: Math.round(allBonuses.filter(b=>b.type==='referral').reduce((s,b)=>s+(b.amount||0),0)),
        returnTotal: Math.round(allBonuses.filter(b=>['return','daily_return','missed_daily_return'].includes(b.type)).reduce((s,b)=>s+(b.amount||0),0))
    };
    
    Object.entries(stats).forEach(([id,val]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = '₦' + val.toLocaleString();
    });
}

// 👥 Render Referrals
function renderReferrals() {
    const totalEl = document.getElementById('totalRefs');
    const earnEl = document.getElementById('refEarnings');
    
    if (totalEl) totalEl.textContent = referralsList.length;
    
    if (earnEl) {
        const earn = activeInvestments.reduce((total, inv) => {
            const referrer = referralsList.find(r => r.uid === inv.userId);
            return referrer ? total + (inv.amount * 0.04) : total;
        }, 0);
        earnEl.textContent = '₦' + Math.round(earn).toLocaleString();
    }
    
    const tbody = document.getElementById('refsBody');
    if (!tbody) return;
    
    if (referralsList.length === 0) { 
        tbody.innerHTML = '<tr><td colspan="4" class="empty">👥 No referrals yet</td></tr>'; 
        return; 
    }
        tbody.innerHTML = referralsList.map(r => {
        const userInvs = activeInvestments.filter(i => i.userId === r.uid);
        const invested = userInvs.reduce((s,i)=>s+(i.amount||0),0);
        const commission = Math.round(invested * 0.04);
        
        return `<tr>
            <td>${r.name?.split(' ')[0]||'User'}</td>
            <td>${r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-NG') : 'Recently'}</td>
            <td>₦${Math.round(invested).toLocaleString()}</td>
            <td style="color:#10b981;font-weight:600">+₦${commission.toLocaleString()}</td>
        </tr>`;
    }).join('');
}

function updateReferralCode() {
    const el = document.getElementById('refCode');
    if (el && userData?.referralCode) {
        el.textContent = userData.referralCode;
    }
}

// 🎁 Daily Check-in Function
window.dailyCheckIn = async function() {
    if (!userData || !currentUser) return showAlert('Please wait, loading...', 'error');
    
    const today = new Date().toDateString();
    if (userData.dailyCheckinHistory?.[today]) {
        return showAlert('✅ Already claimed today!', 'success');
    }
    
    try {
        const newBal = (userData.balance||0) + 20;
        const newHist = { 
            ...userData.dailyCheckinHistory, 
            [today]: { amount: 20, claimedAt: new Date().toISOString() } 
        };
        
        await Promise.all([
            update(ref(db, `users/${currentUser.uid}`), { 
                balance: newBal, 
                dailyCheckinHistory: newHist 
            }),
            push(ref(db, 'bonuses'), { 
                userId: currentUser.uid, 
                type: 'daily_checkin', 
                amount: 20, 
                description: 'Daily check-in reward', 
                date: new Date().toISOString() 
            }),
            push(ref(db, 'transactions'), {                 userId: currentUser.uid, 
                type: 'bonus', 
                amount: 20, 
                description: 'Daily check-in', 
                status: 'completed', 
                timestamp: serverTimestamp() 
            })
        ]);
        
        userData.balance = newBal; 
        userData.dailyCheckinHistory = newHist;
        
        updateBalanceCard(); 
        loadBonusHistory(currentUser.uid); 
        loadTransactionHistory(currentUser.uid, 'all');
        
        showAlert('🎉 ₦20 claimed successfully!', 'success');
        
    } catch(e) { 
        console.error('Check-in error:', e);
        showAlert('Error: ' + e.message, 'error'); 
    }
};

// 💼 Open Investment Modal
window.openInvestModal = function(pid) {
    const p = PRODUCTS.find(x => x.id === pid);
    if (!p || !userData) return showAlert('Product not found', 'error');
    if (!userData.hasDeposited) return showAlert('⚠️ Please make a deposit first', 'error');
    
    const bal = userData.balance || 0;
    if (bal < p.price) return showAlert(`❌ Insufficient balance. Need ₦${p.price.toLocaleString()}`, 'error');
    
    const body = document.getElementById('modalBody');
    if (body) {
        body.innerHTML = `
            <div style="text-align:center;margin-bottom:20px;">
                <img src="${p.image}" style="width:100%;max-width:280px;height:160px;object-fit:cover;border-radius:8px;margin-bottom:12px;" onerror="this.style.display='none'">
                <h3 style="color:var(--primary);margin:8px 0;">${p.name}</h3>
                <p style="color:var(--gray);font-size:0.9rem;">${p.description}</p>
            </div>
            <div style="background:var(--light);padding:15px;border-radius:8px;margin-bottom:20px;">
                <p style="margin:8px 0;"><strong>💰 Investment:</strong> <span style="color:var(--primary);font-size:1.2rem">₦${p.price.toLocaleString()}</span></p>
                <p style="margin:8px 0;"><strong>📈 Daily Return:</strong> <span style="color:var(--success)">₦${p.dailyReturn.toLocaleString()}</span></p>
                <p style="margin:8px 0;"><strong>🎯 60-Day Total:</strong> <span style="color:var(--success);font-weight:600">₦${p.totalReturn.toLocaleString()}</span></p>
                <p style="margin:8px 0;"><strong>💳 Balance After:</strong> ₦${(bal-p.price).toLocaleString()}</p>
                <p style="margin:8px 0;font-size:0.85rem;color:var(--gray);"><em>✅ Returns credited automatically every 24 hours</em></p>
            </div>
            <button class="claim-btn" style="background:var(--primary);color:white" onclick="confirmInvestment('${p.id}')">✅ Confirm Investment</button>
            <button class="claim-btn" style="background:var(--gray);margin-top:10px" onclick="closeModal()">Cancel</button>`;    }
    
    const modal = document.getElementById('investModal');
    if (modal) modal.classList.add('show');
};

// ✅ Confirm Investment
window.confirmInvestment = async function(pid) {
    const p = PRODUCTS.find(x => x.id === pid);
    if (!p || !currentUser || !userData) return;
    
    const bal = userData.balance || 0;
    if (bal < p.price) return showAlert('❌ Insufficient balance', 'error');
    
    try {
        const newBal = bal - p.price;
        
        await Promise.all([
            push(ref(db, 'investments'), { 
                userId: currentUser.uid, 
                productId: p.id, 
                productName: p.name, 
                amount: p.price, 
                dailyReturn: p.dailyReturn, 
                returnPercent: Math.round((p.dailyReturn/p.price)*100), 
                cycle: p.cycle || 60, 
                totalReturn: p.totalReturn, 
                status: 'active', 
                startDate: new Date().toISOString(), 
                lastPayoutDate: serverTimestamp() 
            }),
            update(ref(db, `users/${currentUser.uid}`), { 
                balance: newBal, 
                hasInvested: true 
            }),
            push(ref(db, 'transactions'), { 
                userId: currentUser.uid, 
                type: 'investment', 
                amount: p.price, 
                description: `Invested in ${p.name}`, 
                status: 'completed', 
                timestamp: serverTimestamp() 
            })
        ]);
        
        // 🔥 Referral commission (4%)
        if (userData.referredBy) {
            const usersSnap = await get(ref(db, 'users'));
            if (usersSnap.exists()) {
                const refUser = Object.entries(usersSnap.val()).find(([_,d]) => d.referralCode === userData.referredBy);                if (refUser) {
                    const [refUid, refData] = refUser;
                    const commission = p.price * 0.04;
                    
                    await Promise.allSettled([
                        update(ref(db, `users/${refUid}`), { balance: increment(commission) }),
                        push(ref(db, 'bonuses'), { 
                            userId: refUid, 
                            type: 'referral', 
                            amount: commission, 
                            description: `4% commission from ${userData.name}'s ${p.name} investment`, 
                            date: new Date().toISOString() 
                        }),
                        push(ref(db, 'transactions'), { 
                            userId: refUid, 
                            type: 'bonus', 
                            amount: commission, 
                            description: 'Referral commission', 
                            status: 'completed', 
                            timestamp: serverTimestamp() 
                        })
                    ]);
                    log(`🎁 Referral commission ₦${commission} sent to ${refData?.name}`);
                }
            }
        }
        
        userData.balance = newBal; 
        closeModal();
        await loadActiveInvestments(currentUser.uid); 
        renderAllUI();
        
        showAlert(`✅ Successfully invested ₦${p.price.toLocaleString()} in ${p.name}!`, 'success');
        
    } catch(e) { 
        console.error('Investment error:', e);
        showAlert('Error: ' + e.message, 'error'); 
    }
};

// 📋 Utility Functions (Global)
window.copyCode = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        try { 
            await navigator.clipboard.writeText(code); 
            showAlert('✅ Referral code copied!', 'success'); 
        } catch { 
            showAlert('❌ Failed to copy', 'error'); 
        }    }
};

window.shareLink = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        const url = `${window.location.origin}/?ref=${code}`;
        try { 
            await navigator.clipboard.writeText(url); 
            showAlert('✅ Referral link copied!', 'success'); 
        } catch { 
            prompt('Copy this link:', url); 
        }
    }
};

window.filterHistory = function(type, btn) {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (currentUser) loadTransactionHistory(currentUser.uid, type);
};

window.showTab = function(name) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
    
    const el = document.getElementById(name); 
    if (el) el.classList.add('active');
    
    document.querySelectorAll('.tab-button').forEach(btn => { 
        if (btn.getAttribute('onclick')?.includes(name)) btn.classList.add('active'); 
    });
    
    if (currentUser) { 
        if (name === 'history') loadTransactionHistory(currentUser.uid, 'all'); 
        else if (name === 'bonuses') loadBonusHistory(currentUser.uid); 
        else if (name === 'refer') loadReferrals(currentUser.uid); 
    }
};

window.logout = async function() { 
    if (confirm('Are you sure you want to logout?')) { 
        try { 
            await auth.signOut(); 
            window.location.href = 'index.html'; 
        } catch(e) { 
            showAlert('Logout error: ' + e.message, 'error'); 
        } 
    } 
};
window.showAlert = function(msg, type = 'success') {
    const alerts = { 
        success: document.getElementById('successAlert'), 
        error: document.getElementById('errorAlert') 
    };
    const msgs = { 
        success: document.getElementById('successMsg'), 
        error: document.getElementById('errorMsg') 
    };
    
    Object.values(alerts).forEach(a => a?.classList.remove('show'));
    
    if (alerts[type] && msgs[type]) { 
        msgs[type].textContent = msg; 
        alerts[type].classList.add('show'); 
        setTimeout(() => alerts[type]?.classList.remove('show'), 5000); 
    } else {
        alert(`${type.toUpperCase()}: ${msg}`);
    }
};

window.closeModal = function() { 
    const m = document.getElementById('investModal'); 
    if (m) m.classList.remove('show'); 
};

// 🔧 Debug Helper
function log(...args) {
    if (DEBUG) {
        console.log('[DASHBOARD]', ...args);
    }
}

// 🎉 Final Ready Log
console.log('✅ dashboard.js FULLY LOADED - Offline returns enabled 🚀');