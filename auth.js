// auth.js - SIMPLE & WORKING
import { auth, db, ref, set, get, child, update } from "./firebase-config.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";

// ===== SHOW ALERT MESSAGE =====
window.showAlert = function(message, type = 'info') {
    const colors = {
        success: { bg: '#d4edda', color: '#155724', border: '#c3e6cb' },
        danger: { bg: '#f8d7da', color: '#721c24', border: '#f5c6cb' },
        info: { bg: '#d1ecf1', color: '#0c5460', border: '#bee5eb' }
    };
    const c = colors[type] || colors.info;
    
    const alert = document.createElement('div');
    alert.style.cssText = `
        position: fixed; top: 20px; right: 20px; z-index: 9999;
        padding: 15px 25px; background: ${c.bg}; color: ${c.color};
        border: 2px solid ${c.border}; border-radius: 8px;
        font-weight: 500; animation: slideIn 0.3s ease;
    `;
    alert.textContent = message;
    document.body.appendChild(alert);
    setTimeout(() => alert.remove(), 4000);
};

// Add animation styles
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn { from { transform: translateX(400px); } to { transform: translateX(0); } }
`;
document.head.appendChild(style);

// ===== SIGNUP FUNCTION =====
window.signup = async function() {
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const phone = document.getElementById('signupPhone').value.trim();
    const password = document.getElementById('signupPassword').value;
    const refCode = document.getElementById('referralCode').value.trim();

    // Validation
    if (!name || !email || !phone || !password) {
        showAlert('Please fill all required fields', 'danger');
        return;
    }
    if (password.length < 6) {
        showAlert('Password must be at least 6 characters', 'danger');
        return;
    }
    if (phone.length < 10) {        showAlert('Enter valid phone number', 'danger');
        return;
    }

    try {
        // Create Firebase Auth user
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Generate referral code
        const myRefCode = 'REF' + Math.random().toString(36).substring(2, 10).toUpperCase();

        // Save to database
        await set(ref(db, 'users/' + user.uid), {
            uid: user.uid,
            name: name,
            email: email,
            phone: phone,
            balance: 300,  // ₦300 welcome bonus
            totalDeposited: 0,
            totalWithdrawn: 0,
            totalEarned: 300,
            referralCode: myRefCode,
            referredBy: refCode || null,
            accountStatus: 'active',
            hasDeposited: false,
            hasInvested: false,
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString(),
            totalReferrals: 0,
            referralEarnings: 0
        });

        showAlert('Account created! ₦300 bonus added.', 'success');
        
        // Redirect to dashboard
        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 1500);

    } catch (error) {
        console.error('Signup error:', error);
        let msg = 'Signup failed. Try again.';
        if (error.code === 'auth/email-already-in-use') msg = 'Email already registered. Login instead.';
        if (error.code === 'auth/invalid-email') msg = 'Invalid email address.';
        if (error.code === 'auth/weak-password') msg = 'Password too weak (min 6 chars).';
        showAlert(msg, 'danger');
    }
};
// ===== LOGIN FUNCTION =====
window.login = async function() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!email || !password) {
        showAlert('Enter email and password', 'danger');
        return;
    }

    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // ADMIN CHECK
        if (email === 'admin@platform.com') {
            showAlert('Welcome Admin!', 'success');
            setTimeout(() => {
                window.location.href = 'admin.html';
            }, 1000);
            return;
        }

        // Check if account is active
        const snapshot = await get(child(ref(db), 'users/' + user.uid));
        const userData = snapshot.val();

        if (userData && userData.accountStatus === 'paused') {
            showAlert('Account paused. Contact support.', 'danger');
            await signOut(auth);
            return;
        }

        // Update last login
        await update(ref(db, 'users/' + user.uid), {
            lastLogin: new Date().toISOString()
        });

        showAlert('Login successful!', 'success');
        
        // Redirect to dashboard
        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 1000);

    } catch (error) {
        console.error('Login error:', error);
        let msg = 'Login failed. Check credentials.';
        if (error.code === 'auth/user-not-found') msg = 'No account with this email.';
        if (error.code === 'auth/wrong-password') msg = 'Wrong password.';        if (error.code === 'auth/invalid-email') msg = 'Invalid email.';
        if (error.code === 'auth/too-many-requests') msg = 'Too many attempts. Try later.';
        showAlert(msg, 'danger');
    }
};

// ===== LOGOUT FUNCTION =====
window.logout = async function() {
    if (!confirm('Logout?')) return;
    await signOut(auth);
    window.location.href = 'index.html';
};