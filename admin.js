import { auth, db, ref, get, child, update, push, serverTimestamp, onValue, increment } from "./firebase-config.js";
import { signOut } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";

const ADMIN_EMAIL = 'admin@platform.com';
let allUsers = {};
let allTransactions = [];
let allInvestments = [];

function formatDate(ts) {
    if (!ts) return 'N/A';
    if (ts.toDate) return ts.toDate().toLocaleString();
    if (typeof ts === 'string') { const d = new Date(ts); return isNaN(d.getTime()) ? 'N/A' : d.toLocaleString(); }
    if (typeof ts === 'number') return new Date(ts).toLocaleString();
    if (ts.seconds) return new Date(ts.seconds * 1000).toLocaleString();
    return 'N/A';
}

auth.onAuthStateChanged(async (user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    if (user.email !== ADMIN_EMAIL) { alert('Admin access only!'); await signOut(auth); window.location.href = 'index.html'; return; }
    document.getElementById('adminEmail').textContent = user.email;
    await loadAllData();
    setupRealTimeListeners();
});

async function loadAllData() {
    try {
        console.log('📥 Loading admin data...');
        const usersSnap = await get(child(ref(db), 'users'));
        allUsers = usersSnap.exists() ? usersSnap.val() : {};
        
        const txSnap = await get(child(ref(db), 'transactions'));
        allTransactions = txSnap.exists() ? Object.entries(txSnap.val()).map(([k,v]) => ({...v, id:k})) : [];
        
        const invSnap = await get(child(ref(db), 'investments'));
        allInvestments = invSnap.exists() ? Object.entries(invSnap.val()).map(([k,v]) => ({...v, id:k})) : [];
        
        renderUsers(); renderDeposits(); renderWithdrawals(); renderInvestments(); updateStats();
        console.log('🎨 UI rendered');
    } catch (err) {
        console.error('❌ loadAllData:', err);
        showAlert('Error: ' + err.message, 'danger');
    }
}

function setupRealTimeListeners() {
    onValue(ref(db, 'users'), snap => { allUsers = snap.exists() ? snap.val() : {}; renderUsers(); updateStats(); });
    onValue(ref(db, 'transactions'), snap => {
        allTransactions = snap.exists() ? Object.entries(snap.val()).map(([k,v]) => ({...v, id:k})) : [];
        renderDeposits(); renderWithdrawals(); updateStats();    });
    onValue(ref(db, 'investments'), snap => {
        allInvestments = snap.exists() ? Object.entries(snap.val()).map(([k,v]) => ({...v, id:k})) : [];
        renderInvestments(); updateStats();
    });
}

function renderUsers() {
    const tbody = document.getElementById('usersTable');
    if (!tbody) return;
    const users = Object.entries(allUsers);
    if (users.length === 0) { tbody.innerHTML = '<tr><td colspan="8" class="empty">No users</td></tr>'; return; }
    tbody.innerHTML = users.map(([uid,u]) => `
        <tr>
            <td><strong>${u.name||'N/A'}</strong></td><td>${u.email||'N/A'}</td>
            <td style="color:#28a745;font-weight:600">₦${(u.balance||0).toLocaleString()}</td>
            <td>₦${(u.totalDeposited||0).toLocaleString()}</td>
            <td><span class="badge">${u.referralCode||'N/A'}</span></td>
            <td><span class="status ${u.accountStatus||'active'}">${u.accountStatus||'active'}</span></td>
            <td>${formatDate(u.createdAt||u.joinedAt)}</td>
            <td>
                <button class="btn btn-info" onclick="viewUserDetails('${uid}')">👁️</button>
                <button class="btn btn-primary" onclick="editUserBalance('${uid}')">💰</button>
                <button class="btn ${u.accountStatus==='active'?'btn-warning':'btn-success'}" onclick="toggleUserStatus('${uid}','${u.accountStatus||'active'}')">${u.accountStatus==='active'?'⏸':'✅'}</button>
            </td>
        </tr>`).join('');
}

function renderDeposits() {
    const tbody = document.getElementById('depositsTable');
    if (!tbody) return;
    const deposits = allTransactions.filter(tx => tx.type === 'deposit');
    if (deposits.length === 0) { tbody.innerHTML = '<tr><td colspan="7" class="empty">No deposits</td></tr>'; return; }
    tbody.innerHTML = deposits.map(tx => {
        const user = allUsers[tx.userId] || {};
        const txDate = tx.date || tx.createdAt || tx.timestamp;
        return `
            <tr>
    <td><strong>${user.name?.split(' ')[0]||'User'}</strong><br><small style="color:#666">${user.email?.split('@')[0]||''}</small></td>
                <td style="color:#28a745;font-weight:600">₦${(tx.amount||0).toLocaleString()}</td>
                <td><span class="badge">${tx.method||tx.paymentMethod||tx.bank||'Bank Transfer'}</span></td>
                <td><small>${tx.reference||tx.ref||tx.transactionRef||'N/A'}</small></td>
                <td><span class="status ${tx.status||'pending'}">${tx.status||'pending'}</span></td>
                <td><small>${formatDate(txDate)}</small></td>
                <td style="white-space:nowrap">
                    ${tx.status==='pending' ? `<button class="btn btn-success" onclick="approveDeposit('${tx.id}','${tx.userId}',${tx.amount})" title="Approve">✅</button><button class="btn btn-danger" onclick="rejectDeposit('${tx.id}','${tx.userId}',${tx.amount})" title="Reject">❌</button>` : tx.status==='approved'?'<span style="color:#28a745;font-weight:600">✓</span>':'<span style="color:#dc3545">✗</span>'}
                </td>


<td>
    <span class="status ${tx.status||'pending'}">
        ${tx.status||'pending'} ${tx.autoApproved ? '🤖' : ''}
    </span>
</td>





            </tr>`;
    }).join('');
}
function renderWithdrawals() {
    const tbody = document.getElementById('withdrawalsTable');
    if (!tbody) return;
    const withdrawals = allTransactions.filter(tx => tx.type === 'withdrawal');
    if (withdrawals.length === 0) { tbody.innerHTML = '<tr><td colspan="8" class="empty">No withdrawals</td></tr>'; return; }
    tbody.innerHTML = withdrawals.map(tx => {
        const user = allUsers[tx.userId] || {};
        const receive = (tx.amount||0) - (tx.platformCharge||0);
        const bankDetails = `<div style="font-size:0.85rem;line-height:1.4"><strong>🏦 ${tx.bank||tx.bankName||'N/A'}</strong><br><span>🔢 ${tx.accountNumber||'N/A'}</span><br><span>👤 ${tx.accountName||tx.name||'N/A'}</span></div>`;
        const txDate = tx.date || tx.createdAt || tx.timestamp;
        return `
            <tr>
                <td><strong>${user.name?.split(' ')[0]||'User'}</strong></td>
                <td>₦${(tx.amount||0).toLocaleString()}</td>
                <td style="color:#28a745;font-weight:600">₦${receive.toLocaleString()}</td>
                <td>${bankDetails}</td>
                <td><span class="status ${tx.status||'pending'}">${tx.status||'pending'}</span></td>
                <td><small>${formatDate(txDate)}</small></td>
                <td style="white-space:nowrap">
                    ${tx.status==='pending' ? `<button class="btn btn-success" onclick="approveWithdrawal('${tx.id}','${tx.userId}',${tx.amount})" title="Mark Sent">✅</button><button class="btn btn-danger" onclick="rejectWithdrawal('${tx.id}')" title="Reject">❌</button>` : tx.status==='approved'?'<span style="color:#28a745;font-weight:600">✓ Sent</span>':'<span style="color:#dc3545">✗ Rejected</span>'}
                </td>
            </tr>`;
    }).join('');
}

function renderInvestments() {
    const tbody = document.getElementById('investmentsTable');
    if (!tbody) return;
    if (allInvestments.length === 0) { tbody.innerHTML = '<tr><td colspan="7" class="empty">No investments</td></tr>'; return; }
    tbody.innerHTML = allInvestments.map(inv => {
        const user = allUsers[inv.userId] || {};
        return `
            <tr>
                <td><strong>${user.name?.split(' ')[0]||'User'}</strong></td><td>${inv.productName||'N/A'}</td>
                <td style="color:#28a745">₦${(inv.amount||0).toLocaleString()}</td>
                <td>₦${(inv.dailyReturn||0).toLocaleString()}/day</td>
                <td>${formatDate(inv.startDate)}</td>
                <td><span class="status ${inv.status||'active'}">${inv.status||'active'}</span></td>
                <td><button class="btn btn-info" onclick="viewInvestment('${inv.id}')">👁️</button></td>
            </tr>`;
    }).join('');
}

function updateStats() {
    document.getElementById('totalUsers').textContent = Object.keys(allUsers).length;
    let totalDep=0, totalWith=0, pending=0, platBal=0, totalInv=0;
    allTransactions.forEach(tx => {
        if (tx.type==='deposit' && tx.status==='approved') totalDep += (tx.amount||0);
        if (tx.type==='withdrawal' && tx.status==='approved') totalWith += (tx.amount||0);        if (tx.status==='pending') pending++;
    });
    Object.values(allUsers).forEach(u => platBal += (u.balance||0));
    allInvestments.forEach(i => { if (i.status==='active') totalInv += (i.amount||0); });
    document.getElementById('totalDeposits').textContent = '₦'+totalDep.toLocaleString();
    document.getElementById('totalWithdrawn').textContent = '₦'+totalWith.toLocaleString();
    document.getElementById('pendingCount').textContent = pending;
    document.getElementById('platformBalance').textContent = '₦'+platBal.toLocaleString();
    document.getElementById('totalInvestments').textContent = '₦'+totalInv.toLocaleString();
}

// ============ MODALS & ACTIONS ============

window.viewUserDetails = function(uid) {
    const u = allUsers[uid]; if (!u) return;
    document.getElementById('userModalBody').innerHTML = `<p><strong>Name:</strong> ${u.name}</p><p><strong>Email:</strong> ${u.email}</p><p><strong>Balance:</strong> ₦${(u.balance||0).toLocaleString()}</p><p><strong>Status:</strong> ${u.accountStatus||'active'}</p><button class="btn btn-primary" onclick="closeModal('userModal')">Close</button>`;
    document.getElementById('userModal').classList.add('show');
};

window.editUserBalance = function(uid) {
    const u = allUsers[uid]; if (!u) return;
    document.getElementById('editBalanceBody').innerHTML = `
        <div class="form-group"><label>Current:</label><input type="text" value="₦${(u.balance||0).toLocaleString()}" disabled></div>
        <div class="form-group"><label>Action:</label><select id="balanceAction"><option value="add">Add</option><option value="subtract">Subtract</option><option value="set">Set</option></select></div>
        <div class="form-group"><label>Amount:</label><input type="number" id="balanceAmount" min="0"></div>
        <button class="btn btn-success" onclick="updateBalance('${uid}')">Update</button>
        <button class="btn btn-danger" onclick="closeModal('editBalanceModal')">Cancel</button>`;
    document.getElementById('editBalanceModal').classList.add('show');
};

window.updateBalance = async function(uid) {
    const action = document.getElementById('balanceAction').value;
    const amount = parseFloat(document.getElementById('balanceAmount').value);
    if (isNaN(amount)) { showAlert('Invalid amount','danger'); return; }
    let newBal = allUsers[uid].balance || 0;
    if (action==='add') newBal += amount; else if (action==='subtract') newBal -= amount; else newBal = amount;
    try { await update(ref(db, 'users/'+uid), { balance: newBal }); showAlert('✅ Updated','success'); closeModal('editBalanceModal'); }
    catch (e) { showAlert('Error: '+e.message,'danger'); }
};

window.toggleUserStatus = async function(uid, current) {
    const next = current === 'active' ? 'paused' : 'active';
    try { await update(ref(db, 'users/'+uid), { accountStatus: next }); showAlert('✅ User '+next,'success'); }
    catch (e) { showAlert('Error','danger'); }
};

window.approveDeposit = async function(txId, uid, amount) {
    try {
        const user = allUsers[uid];
        await update(ref(db, 'transactions/'+txId), { status: 'approved' });        await update(ref(db, 'users/'+uid), { balance: (user?.balance||0)+amount, totalDeposited: (user?.totalDeposited||0)+amount, hasDeposited: true });
        showAlert('✅ Approved','success'); loadAllData();
    } catch (e) { showAlert('Error: '+e.message,'danger'); }
};

window.rejectDeposit = async function(txId, uid, amount) {
    if (!confirm('Reject this deposit?')) return;
    try {
        await update(ref(db, 'transactions/'+txId), { status: 'rejected', rejectedAt: new Date().toISOString(), adminNote: 'Rejected by admin' });
        showAlert('❌ Deposit rejected','success'); loadAllData();
    } catch (e) { showAlert('Error: '+e.message,'danger'); }
};

window.approveWithdrawal = async function(txId, uid, amount) {
    try {
        await update(ref(db, 'transactions/'+txId), { status: 'approved', processedAt: new Date().toISOString(), adminNote: 'Approved and sent by admin' });
        showAlert('✅ Withdrawal approved & sent','success'); loadAllData();
    } catch (e) { showAlert('Error: '+e.message,'danger'); }
};




// ✅ FIXED: rejectWithdrawal with proper refund
window.rejectWithdrawal = async function(txId) {
    if (!confirm('Reject this withdrawal? User balance will be refunded.')) return;
    
    try {
        const tx = allTransactions.find(t => t.id === txId);
        if (!tx) { 
            showAlert('❌ Transaction not found','danger'); 
            return; 
        }
        
        const user = allUsers[tx.userId];
        if (!user) {
            showAlert('❌ User not found','danger');
            return;
        }
        
        console.log('🔄 Refunding ₦' + tx.amount + ' to user:', tx.userId);
        console.log('Current balance:', user.balance);
        
        // 1. Update transaction status to rejected
        await update(ref(db, 'transactions/' + txId), { 
            status: 'rejected',
            rejectedAt: new Date().toISOString(),
            adminNote: 'Rejected by admin - Balance refunded'
        });
        
        // 2. ✅ REFUND user balance - Add back the withdrawn amount
        const currentBalance = user.balance || 0;
        const newBalance = currentBalance + tx.amount;
        
        await update(ref(db, 'users/' + tx.userId), { 
            balance: newBalance,
            lastRefund: serverTimestamp()
        });
        
        // 3. Record refund in transactions
        await push(ref(db, 'transactions'), {
            userId: tx.userId,
            type: 'refund',
            amount: tx.amount,
            description: `Withdrawal rejected - Balance refunded`,
            originalTxId: txId,
            status: 'completed',
            timestamp: serverTimestamp()
        });
        
        showAlert(`✅ Withdrawal rejected & ₦${tx.amount} refunded to user balance`, 'success');
        
        // 4. Reload data to show updated balance
        setTimeout(() => {
            loadAllData();
        }, 1000);
        
    } catch (e) {
        console.error('❌ Reject error:', e);
        showAlert('Error: ' + e.message, 'danger');
    }
};










window.viewInvestment = function(invId) {
    const inv = allInvestments.find(i => i.id === invId);
    if (!inv) return;
    alert('Plan: '+inv.productName+'\nAmount: ₦'+inv.amount);
};
window.filterUsers = function() { const s=document.getElementById('userSearch').value.toLowerCase(); document.querySelectorAll('#usersTable tr').forEach(r => r.style.display = r.textContent.toLowerCase().includes(s)?'':'none'); };
window.filterDeposits = function() { const s=document.getElementById('depositSearch').value.toLowerCase(); document.querySelectorAll('#depositsTable tr').forEach(r => r.style.display = r.textContent.toLowerCase().includes(s)?'':'none'); };
window.filterWithdrawals = function() { const s=document.getElementById('withdrawSearch').value.toLowerCase(); document.querySelectorAll('#withdrawalsTable tr').forEach(r => r.style.display = r.textContent.toLowerCase().includes(s)?'':'none'); };

window.logout = async function() { if (confirm('Logout?')) { await signOut(auth); window.location.href='index.html'; } };

function showAlert(msg, type) {
    const box = document.getElementById('alertBox');
    box.textContent = msg;
    box.className = 'alert alert-'+type+' show';
    setTimeout(() => box.classList.remove('show'), 5000);
}

function closeModal(id) { document.getElementById(id).classList.remove('show'); }
window.onclick = function(e) { if (e.target.classList.contains('modal')) e.target.classList.remove('show'); };

console.log('✅ admin.js loaded - FIXED');