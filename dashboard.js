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
let userData = null;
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

// Auth State
auth.onAuthStateChanged(async (user) => {
    console.log('🔍 Auth state:', user ? user.email : 'NOT LOGGED IN');
    if (!user) {
        console.log('⚠️ Redirecting to login...');
        window.location.href = 'index.html';
        return;
    }
    currentUser = user;
    try {
        console.log('📥 Loading user data...');
        await loadUserData(user.uid);
        console.log('✅ User data loaded');
        await loadActiveInvestments(user.uid);
        await loadTransactionHistory(user.uid, 'all');
        await loadBonusHistory(user.uid);
        await loadReferrals(user.uid);
        renderAllUI();
        startCountdownTimers();
        console.log('🚀 Dashboard initialized successfully');    } catch (err) {
        console.error('❌ Init error:', err);
        alert('Error loading dashboard: ' + err.message);
    }
});

async function loadUserData(uid) {
    try {
        const snapshot = await get(ref(db, `users/${uid}`));
        if (snapshot.exists()) {
            userData = snapshot.val();
            userData.balance = userData.balance ?? 0;
            userData.welcomeBonusClaimed = userData.welcomeBonusClaimed ?? false;
            userData.dailyCheckinHistory = userData.dailyCheckinHistory ?? {};
            userData.referralCode = userData.referralCode || generateRefCode();
            userData.hasDeposited = userData.hasDeposited ?? false;
            
            // Create welcome bonus if not exists
            if (!userData.welcomeBonusClaimed) {
                await push(ref(db, 'bonuses'), {
                    userId: uid,
                    type: 'welcome_bonus',
                    amount: 300,
                    description: 'Welcome bonus',
                    date: new Date().toISOString()
                });
                await push(ref(db, 'transactions'), {
                    userId: uid,
                    type: 'bonus',
                    amount: 300,
                    description: 'Welcome bonus',
                    status: 'completed',
                    timestamp: serverTimestamp()
                });
                await update(ref(db, `users/${uid}`), { welcomeBonusClaimed: true, balance: increment(300) });
                userData.welcomeBonusClaimed = true;
                userData.balance = (userData.balance || 0) + 300;
            }
        } else {
            // New user
            const newUserData = {
                email: currentUser.email,
                name: currentUser.displayName || 'Investor',
                balance: 300,
                welcomeBonusClaimed: true,
                dailyCheckinHistory: {},
                referralCode: generateRefCode(),
                hasDeposited: false,
                createdAt: serverTimestamp()
            };            await update(ref(db, `users/${uid}`), newUserData);
            userData = newUserData;
            
            await push(ref(db, 'bonuses'), {
                userId: uid, type: 'welcome_bonus', amount: 300,
                description: 'Welcome bonus', date: new Date().toISOString()
            });
        }
        console.log('✅ User data:', userData);
    } catch (err) {
        console.error('❌ loadUserData:', err);
        throw err;
    }
}

function generateRefCode() {
    return 'REF-' + Math.random().toString(36).substr(2,8).toUpperCase();
}

async function loadActiveInvestments(uid) {
    const snapshot = await get(ref(db, 'investments'));
    activeInvestments = [];
    if (snapshot.exists()) {
        activeInvestments = Object.values(snapshot.val())
            .filter(inv => inv.userId === uid && inv.status === 'active')
            .sort((a,b) => new Date(b.startDate) - new Date(a.startDate));
    }
    console.log('📊 Active investments:', activeInvestments.length);
}

async function loadTransactionHistory(uid, filterType = 'all') {
    const snapshot = await get(ref(db, 'transactions'));
    allTransactions = [];
    if (snapshot.exists()) {
        allTransactions = Object.values(snapshot.val())
            .filter(tx => tx.userId === uid)
            .sort((a,b) => new Date(b.timestamp || b.date) - new Date(a.timestamp || a.date));
    }
    renderTransactionHistory(filterType);
}

async function loadBonusHistory(uid) {
    const snapshot = await get(ref(db, 'bonuses'));
    allBonuses = [];
    if (snapshot.exists()) {
        allBonuses = Object.values(snapshot.val())
            .filter(b => b.userId === uid)
            .sort((a,b) => new Date(b.date) - new Date(a.date));
    }
    renderBonusHistory();    updateBonusStats();
}

async function loadReferrals(uid) {
    const snapshot = await get(ref(db, 'users'));
    referralsList = [];
    if (snapshot.exists() && userData?.referralCode) {
        referralsList = Object.values(snapshot.val())
            .filter(u => u.referredBy === userData.referralCode);
    }
    renderReferrals();
}

function renderAllUI() {
    if (!userData) return;
    renderUserInfo();
    updateBalanceCard();
    renderProducts();
    renderActiveInvestments();
    updateReferralCode();
    document.getElementById('activeSection').style.display = activeInvestments.length > 0 ? 'block' : 'none';
    document.getElementById('depositAlert').style.display = userData?.hasDeposited ? 'none' : 'block';
}

function renderUserInfo() {
    if (!userData) return;
    document.getElementById('userName').textContent = userData.name || 'Investor';
    document.getElementById('userEmail').textContent = currentUser?.email || '';
    document.getElementById('userAvatar').textContent = (userData.name || 'U').charAt(0).toUpperCase();
}

function updateBalanceCard() {
    if (!userData) return;
    document.getElementById('balance').textContent = '₦' + (userData.balance || 0).toLocaleString();
    const welcomeAmt = userData.welcomeBonusClaimed ? 300 : 0;
    document.getElementById('welcomeBonusInfo').textContent = `🎁 Welcome: ₦${welcomeAmt}`;
    
    const today = new Date().toDateString();
    const canCheckIn = !userData.dailyCheckinHistory?.[today];
    const checkinBtn = document.getElementById('checkinBtn');
    checkinBtn.disabled = !canCheckIn;
    checkinBtn.textContent = canCheckIn ? '🎁 Claim Daily ₦20' : '✅ Claimed Today';
    
    const totalEarned = allBonuses.reduce((sum, b) => sum + (b.amount || 0), 0);
    document.getElementById('totalEarned').textContent = `📈 Earned: ₦${Math.max(totalEarned, 0).toLocaleString()}`;
}

function renderProducts() {
    const quick = document.getElementById('quickProducts');
    const all = document.getElementById('allProducts');    if (!quick || !all) return;
    
    const html = PRODUCTS.map(p => createProductCard(p)).join('');
    quick.innerHTML = PRODUCTS.slice(0,3).map(p => createProductCard(p,true)).join('');
    all.innerHTML = html;
    
    document.querySelectorAll('.invest-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.preventDefault();
            openInvestModal(btn.dataset.productId);
        };
    });
}

function createProductCard(p, isQuick=false) {
    const pct = Math.round((p.dailyReturn/p.price)*100);
    const can = (userData?.balance||0) >= p.price && userData?.hasDeposited;
    return `
        <div class="product-card">
            <img src="${p.image}" alt="${p.name}" class="product-img" onerror="this.style.display='none'">
            <div class="product-body">
                <div class="product-name">${p.name}</div>
                <div class="product-desc">${p.description}</div>
                <div class="product-price">₦${p.price.toLocaleString()}</div>
                <div class="product-return">⬆️ ₦${p.dailyReturn.toLocaleString()} daily </div>
                <button class="invest-btn" data-product-id="${p.id}" ${!can?'disabled':''}>
                    ${!userData?.hasDeposited?'Deposit First':!can?'Insufficient Balance':'Invest Now'}
                </button>
            </div>
        </div>`;
}

function renderActiveInvestments() {
    const container = document.getElementById('activeList');
    if (!container) return;
    if (activeInvestments.length === 0) {
        container.innerHTML = '<div class="empty"><span class="empty-icon">📭</span>No active investments</div>';
        return;
    }
    container.innerHTML = activeInvestments.map(inv => {
        const product = PRODUCTS.find(p => p.id === inv.productId) || {};
        const invId = inv.id || btoa(inv.startDate + inv.productId);
        return `
            <div class="investment-card">
                <div class="inv-header">
                    <span class="inv-name">${inv.productName||product.name}</span>
                    <span class="inv-amount">₦${inv.amount?.toLocaleString()}</span>
                </div>
                <div class="inv-details">
                    <span>📅 ${product.cycle||60}-day cycle</span>                    <span class="inv-return">+₦${inv.dailyReturn?.toLocaleString()}/day</span>
                    <span class="countdown" data-investment-id="${invId}" data-start-date="${inv.startDate}" data-daily-return="${inv.dailyReturn}">⏰ Loading...</span>
                </div>
            </div>`;
    }).join('');
    updateCountdowns();
}

function startCountdownTimers() {
    processDailyReturns();
    setInterval(processDailyReturns, 60000);
    setInterval(updateCountdowns, 1000);
}

async function processDailyReturns() {
    if (!activeInvestments.length || !currentUser || !userData) return;
    const now = new Date();
    const uid = currentUser.uid;
    
    for (const inv of activeInvestments) {
        try {
            const startDate = new Date(inv.startDate);
            const lastPayout = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : startDate;
            const hoursSinceLastPayout = (now - lastPayout) / (1000 * 60 * 60);
            
            if (hoursSinceLastPayout >= 24) {
                console.log('💰 Processing daily return:', inv.dailyReturn);
                
                await update(ref(db, `users/${uid}`), {
                    balance: increment(inv.dailyReturn)
                });
                
                const invRef = ref(db, 'investments');
                const snapshot = await get(invRef);
                if (snapshot.exists()) {
                    const investments = snapshot.val();
                    for (const [key, value] of Object.entries(investments)) {
                        if (value.userId === uid && value.startDate === inv.startDate) {
                            await update(ref(db, `investments/${key}`), {
                                lastPayoutDate: serverTimestamp()
                            });
                            break;
                        }
                    }
                }
                
                await push(ref(db, 'bonuses'), {
                    userId: uid,
                    type: 'daily_return',
                    amount: inv.dailyReturn,                    description: `Daily income from ${inv.productName}`,
                    date: new Date().toISOString()
                });
                
                await push(ref(db, 'transactions'), {
                    userId: uid,
                    type: 'return',
                    amount: inv.dailyReturn,
                    description: `Daily return from ${inv.productName}`,
                    status: 'completed',
                    timestamp: serverTimestamp()
                });
                
                userData.balance = (userData.balance || 0) + inv.dailyReturn;
                updateBalanceCard();
                loadBonusHistory(uid);
                loadTransactionHistory(uid, 'all');
            }
        } catch (err) {
            console.error('❌ processDailyReturns:', err);
        }
    }
}

function updateCountdowns() {
    activeInvestments.forEach(inv => {
        const el = document.querySelector(`[data-investment-id="${inv.id || btoa(inv.startDate + inv.productId)}"]`);
        if (!el) return;
        
        const lastPayout = inv.lastPayoutDate ? new Date(inv.lastPayoutDate) : new Date(inv.startDate);
        const now = new Date();
        const hoursSinceLast = (now - lastPayout) / (1000 * 60 * 60);
        
        if (hoursSinceLast >= 24) {
            el.textContent = '✅ Ready';
        } else {
            const nextPayout = new Date(lastPayout.getTime() + 24 * 60 * 60 * 1000);
            const timeLeft = nextPayout - now;
            const h = Math.floor(timeLeft / (1000*60*60));
            const m = Math.floor((timeLeft % (1000*60*60)) / (1000*60));
            const s = Math.floor((timeLeft % (1000*60)) / 1000);
            el.textContent = `⏰ ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
        }
    });
}

function renderTransactionHistory(filterType = 'all') {
    const tbody = document.getElementById('historyBody');
    if (!tbody) return;
        let filtered = allTransactions;
    if (filterType !== 'all') {
        filtered = allTransactions.filter(tx => tx.type === filterType);
    }
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty"><span class="empty-icon">📭</span>No transactions</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.slice(0,50).map(tx => {
        const date = tx.timestamp || tx.date;
        const formatted = date ? new Date(date).toLocaleString() : 'N/A';
        const color = ['deposit','return','bonus'].includes(tx.type) ? '#10b981' : '#ef4444';
        return `
            <tr>
                <td><span class="tx-type tx-${tx.type}">${tx.type}</span></td>
                <td>${tx.description||'Transaction'}</td>
                <td style="color:${color};font-weight:600">₦${(tx.amount||0).toLocaleString()}</td>
                <td><span class="status ${tx.status||'pending'}">${tx.status||'pending'}</span></td>
                <td>${formatted}</td>
            </tr>`;
    }).join('');
}

function renderBonusHistory() {
    const container = document.getElementById('bonusHistoryList');
    if (!container) return;
    if (allBonuses.length === 0) {
        container.innerHTML = '<div class="empty"><span class="empty-icon">🎁</span>No bonuses yet</div>';
        return;
    }
    container.innerHTML = allBonuses.slice(0,20).map(b => `
        <div class="bonus-item">
            <div class="bonus-info">
                <div>${(b.type||'BONUS').toUpperCase().replace('_',' ')}</div>
                <div>${b.description||new Date(b.date).toLocaleDateString()}</div>
            </div>
            <div class="bonus-amount">+₦${(b.amount||0).toLocaleString()}</div>
        </div>`).join('');
}

function updateBonusStats() {
    if (!userData) return;
    const welcome = userData.welcomeBonusClaimed ? 300 : 0;
    const checkin = Object.keys(userData.dailyCheckinHistory||{}).length * 20;
    const refEarn = allBonuses.filter(b=>b.type==='referral').reduce((s,b)=>s+(b.amount||0),0);
    const retEarn = allBonuses.filter(b=>b.type==='return'||b.type==='daily_return').reduce((s,b)=>s+(b.amount||0),0);
    
    document.getElementById('welcomeBonusAmt').textContent = '₦' + welcome.toLocaleString();    document.getElementById('checkinTotal').textContent = '₦' + checkin.toLocaleString();
    document.getElementById('refBonusTotal').textContent = '₦' + Math.round(refEarn).toLocaleString();
    document.getElementById('returnTotal').textContent = '₦' + Math.round(retEarn).toLocaleString();
}

function renderReferrals() {
    document.getElementById('totalRefs').textContent = referralsList.length;
    const earnings = referralsList.reduce((t,ref) => {
        const invs = activeInvestments.filter(i => i.userId === ref.uid);
        const invested = invs.reduce((s,i)=>s+(i.amount||0),0);
        return t + (invested * 0.04);
    },0);
    document.getElementById('refEarnings').textContent = '₦' + Math.round(earnings).toLocaleString();
    
    const tbody = document.getElementById('refsBody');
    if (!tbody) return;
    if (referralsList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty">No referrals yet</td></tr>';
        return;
    }
    tbody.innerHTML = referralsList.map(ref => {
        const invs = activeInvestments.filter(i => i.userId === ref.uid);
        const invested = invs.reduce((s,i)=>s+(i.amount||0),0);
        const earned = invested * 0.04;
        const joined = ref.createdAt ? new Date(ref.createdAt).toLocaleDateString() : 'Recently';
        return `<tr><td>${ref.name?.split(' ')[0]||'User'}</td><td>${joined}</td><td>₦${Math.round(invested).toLocaleString()}</td><td style="color:#10b981;font-weight:600">+₦${Math.round(earned).toLocaleString()}</td></tr>`;
    }).join('');
}

function updateReferralCode() {
    const el = document.getElementById('refCode');
    if (el && userData?.referralCode) el.textContent = userData.referralCode;
}

window.dailyCheckIn = async function() {
    if (!userData || !currentUser) { showAlert('User not loaded','error'); return; }
    const today = new Date().toDateString();
    if (userData.dailyCheckinHistory?.[today]) { showAlert('✅ Already claimed today!','success'); return; }
    
    try {
        const newBal = (userData.balance||0) + 20;
        const newHist = { ...(userData.dailyCheckinHistory||{}), [today]: { amount:20, claimedAt:new Date().toISOString() } };
        
        await update(ref(db, `users/${currentUser.uid}`), { balance: newBal, dailyCheckinHistory: newHist });
        await push(ref(db, 'bonuses'), { userId: currentUser.uid, type: 'daily_checkin', amount: 20, description: 'Daily check-in', date: new Date().toISOString() });
        await push(ref(db, 'transactions'), { userId: currentUser.uid, type: 'bonus', amount: 20, description: 'Daily check-in', status: 'completed', timestamp: serverTimestamp() });
        
        userData.balance = newBal;
        userData.dailyCheckinHistory = newHist;
        updateBalanceCard();        loadBonusHistory(currentUser.uid);
        loadTransactionHistory(currentUser.uid, 'all');
        showAlert('🎉 20 daily bonus claimed!','success');
    } catch (err) {
        console.error('❌ dailyCheckIn:',err);
        showAlert('Error: '+err.message,'error');
    }
};

window.openInvestModal = function(productId) {
    const p = PRODUCTS.find(x => x.id === productId);
    if (!p || !userData) { showAlert('Product not found','error'); return; }
    if (!userData.hasDeposited) { showAlert('⚠️ Please deposit first','error'); return; }
    
    const bal = userData.balance || 0;
    if (bal < p.price) { showAlert(`❌ Need ₦${p.price.toLocaleString()}, have ₦${bal.toLocaleString()}`,'error'); return; }
    
    const pct = Math.round((p.dailyReturn/p.price)*100);
    document.getElementById('modalBody').innerHTML = `
        <div style="text-align:center;margin-bottom:20px;">
            <img src="${p.image}" style="width:100%;max-width:280px;height:160px;object-fit:cover;border-radius:8px;margin-bottom:12px;" onerror="this.style.display='none'">
            <h3 style="color:var(--primary);margin:8px 0;">${p.name}</h3>
            <p style="color:var(--gray);font-size:0.9rem;">${p.description}</p>
        </div>
        <div style="background:var(--light);padding:15px;border-radius:8px;margin-bottom:20px;">
            <p style="margin:8px 0;"><strong>Amount:</strong> <span style="color:var(--primary);font-size:1.2rem">₦${p.price.toLocaleString()}</span></p>
            <p style="margin:8px 0;"><strong>Daily Return:</strong> <span style="color:var(--success)">₦${p.dailyReturn.toLocaleString()}</span></p>
            <p style="margin:8px 0;"><strong>60-Day Total:</strong> <span style="color:var(--success);font-weight:600">₦${p.totalReturn.toLocaleString()}</span> </p>
            <p style="margin:8px 0;"><strong>Balance After:</strong> ₦${(bal - p.price).toLocaleString()}</p>
        </div>
        <button class="claim-btn" style="background:var(--primary);color:white" onclick="confirmInvestment('${p.id}')">✅ Confirm</button>
        <button class="claim-btn" style="background:var(--gray);margin-top:10px" onclick="closeModal()">Cancel</button>`;
    document.getElementById('investModal').classList.add('show');
};

window.confirmInvestment = async function(productId) {
    const p = PRODUCTS.find(x => x.id === productId);
    if (!p || !currentUser || !userData) return;
    
    const bal = userData.balance || 0;
    if (bal < p.price) { showAlert('❌ Insufficient balance','error'); return; }
    
    try {
        const newBal = bal - p.price;
        const pct = Math.round((p.dailyReturn/p.price)*100);
        
        await push(ref(db, 'investments'), {
            userId: currentUser.uid,
            productId: p.id,
            productName: p.name,            amount: p.price,
            dailyReturn: p.dailyReturn,
            returnPercent: pct,
            cycle: p.cycle||60,
            totalReturn: p.totalReturn,
            status: 'active',
            startDate: new Date().toISOString(),
            lastPayoutDate: serverTimestamp()
        });
        
        await update(ref(db, `users/${currentUser.uid}`), {
            balance: newBal,
            hasInvested: true
        });
        
        await push(ref(db, 'transactions'), {
            userId: currentUser.uid,
            type: 'investment',
            amount: p.price,
            description: `Invested in ${p.name}`,
            status: 'completed',
            timestamp: serverTimestamp()
        });
        
        // Referral commission
        if (userData.referredBy) {
            try {
                const usersSnap = await get(ref(db, 'users'));
                if (usersSnap.exists()) {
                    const users = Object.entries(usersSnap.val());
                    const referrerEntry = users.find(([uid, data]) => data.referralCode === userData.referredBy);
                    
                    if (referrerEntry) {
                        const referrerUid = referrerEntry[0];
                        const commission = p.price * 0.04;
                        
                        await update(ref(db, `users/${referrerUid}`), { balance: increment(commission) });
                        await push(ref(db, 'bonuses'), {
                            userId: referrerUid,
                            type: 'referral',
                            amount: commission,
                            description: `4% from ${userData.name}'s investment`,
                            date: new Date().toISOString()
                        });
                        await push(ref(db, 'transactions'), {
                            userId: referrerUid,
                            type: 'bonus',
                            amount: commission,
                            description: `Referral commission`,
                            status: 'completed',                            timestamp: serverTimestamp()
                        });
                    }
                }
            } catch (refErr) {
                console.error('Referral error:', refErr);
            }
        }
        
        userData.balance = newBal;
        closeModal();
        await loadActiveInvestments(currentUser.uid);
        renderAllUI();
        showAlert(`✅ Invested ₦${p.price.toLocaleString()} in ${p.name}`,'success');
    } catch (err) {
        console.error('❌ confirmInvestment:',err);
        showAlert('Error: '+err.message,'error');
    }
};

window.copyCode = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        try {
            await navigator.clipboard.writeText(code);
            showAlert('✅ Code copied!','success');
        } catch {
            showAlert('❌ Failed to copy','error');
        }
    }
};

window.shareLink = async function() {
    const code = document.getElementById('refCode')?.textContent;
    if (code && code !== 'Loading...') {
        const url = `${window.location.origin}/?ref=${code}`;
        try {
            await navigator.clipboard.writeText(url);
            showAlert('✅ Link copied!','success');
        } catch {
            prompt('Copy link:', url);
        }
    }
};

window.filterHistory = function(type, btn) {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (currentUser) loadTransactionHistory(currentUser.uid, type);
};
window.showTab = function(tabName) {
    document.querySelectorAll('.tab-content').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.tab-button').forEach(b=>b.classList.remove('active'));
    document.getElementById(tabName).classList.add('active');
    document.querySelectorAll('.tab-button').forEach(btn => {
        if(btn.getAttribute('onclick')?.includes(tabName)) btn.classList.add('active');
    });
    
    if (currentUser) {
        if (tabName==='history') loadTransactionHistory(currentUser.uid, 'all');
        else if (tabName==='bonuses') loadBonusHistory(currentUser.uid);
        else if (tabName==='refer') loadReferrals(currentUser.uid);
    }
};

window.logout = async function() {
    if (confirm('Logout?')) {
        try {
            await auth.signOut();
            window.location.href='index.html';
        } catch(err) {
            console.error('Logout:',err);
            showAlert('Logout error','error');
        }
    }
};

console.log('✅ dashboard.js ready');