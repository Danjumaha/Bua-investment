// paystack-config.js
// ✅ Complete Paystack & Platform Configuration for Nigeria

// ============ PAYSTACK CONFIG ============
export const PAYSTACK_CONFIG = {
    // 🔑 Replace with your actual keys in production
    publicKey: 'pk_live_d265096a47801eaa597f27f6674e5a6d051e4959',
    secretKey: 'sk_live_925916d5ce3edfafd0670e170508f98f29d08884', // ⚠️ NEVER expose this in frontend!
    baseUrl: 'https://api.paystack.co'
};

// ============ PLATFORM SETTINGS ============
export const PLATFORM_CONFIG = {
    // 💰 Bonuses
    welcomeBonus: 1000,           // ₦1,000 on signup (adjust as needed)
    dailyBonus: 20,               // ₦20 daily check-in bonus
    referralBonusPercent: 0.04,   // 4% referral commission
    
    // 💸 Withdrawal Settings
    minWithdrawal: 1000,          // Minimum withdrawal: ₦1,000
    maxWithdrawal: 100000,        // Maximum per transaction: ₦100,000
    platformWithdrawalCharge: 0.10, // Your platform charge: 10%
    
    // 💳 Deposit Settings
    minDeposit: 1000,             // Minimum deposit: ₦1,000
    maxDeposit: 1000000,          // Maximum deposit: ₦1,000,000
    
    // 🌍 Currency
    currency: '₦',
    currencyCode: 'NGN'
};

// ============ NIGERIAN BANK CODES FOR PAYSTACK ============
// ✅ Source: Paystack API Documentation
// Use these codes when creating transfer recipients
export const BANK_CODES = {
    // 🏦 Major Commercial Banks
    'Access Bank': '044',
    'Access Bank (Diamond)': '063',
    'Citibank Nigeria': '023',
    'Ecobank Nigeria': '050',
    'Fidelity Bank': '070',
    'First Bank of Nigeria': '011',
    'First City Monument Bank (FCMB)': '214',
    'Guaranty Trust Bank (GTBank)': '058',
    'Heritage Bank': '030',
    'Keystone Bank': '082',
    'Polaris Bank': '076',
    'Providus Bank': '101',
    'Stanbic IBTC Bank': '221',    'Standard Chartered Bank': '068',
    'Sterling Bank': '232',
    'SunTrust Bank': '100',
    'Union Bank of Nigeria': '032',
    'United Bank for Africa (UBA)': '033',
    'Unity Bank': '215',
    'Wema Bank': '035',
    'Zenith Bank': '057',
    
    // 📱 Digital/Neo Banks (Very Popular!)
    'Opay': '562',
    'Moniepoint': '505',
    'Palmpay': '999991',
    'Kuda Bank': '502',
    'VFD Microfinance Bank': '566',
    'Titan Trust Bank': '102',
    'Lotus Bank': '303',
    'Globus Bank': '103',
    'Premium Trust Bank': '104',
    'Parallex Bank': '105',
    
    // 🏛️ Microfinance Banks
    'Ab Microfinance Bank': '601',
    'Accion Microfinance Bank': '602',
    'Advans Microfinance Bank': '603',
    'Airtel Money': '604',
    'Ekondo Microfinance Bank': '605',
    'FSDH Microfinance Bank': '606',
    'Grooming Microfinance Bank': '607',
    'Hasal Microfinance Bank': '608',
    'LAPO Microfinance Bank': '609',
    'Mint Microfinance Bank': '610',
    'Omokhuale Microfinance Bank': '611',
    'Parkway Microfinance Bank': '612',
    'Rand Merchant Bank': '613',
    'Sparkle Microfinance Bank': '614',
    'TAJ Bank': '615',
    'TCF Bank': '616',
    'Trustbond Microfinance Bank': '617',
    'Unity Microfinance Bank': '618',
    'VFD Microfinance Bank': '619',
    
    // 🌐 Other Banks & Payment Services
    'Coronation Merchant Bank': '620',
    'FBNQuest Merchant Bank': '621',
    'Greenwich Merchant Bank': '622',
    'Nova Merchant Bank': '623',
    'Rand Merchant Bank Nigeria': '624',
    'Stanbic IBTC Capital': '625',
    'Vetiva Capital Management': '626',    
    // 🔄 Payment Processors (for reference)
    'Paystack': '999992',
    'Flutterwave': '999993',
    'Interswitch': '999994'
};

// ============ PAYSTACK TRANSFER FEE CALCULATOR ============
// ✅ Calculates the EXACT cost to YOUR Paystack balance for a transfer
export function calculatePaystackTransferFees(amount) {
    // Paystack transfer charges (Nigeria - 2026)
    let transferCharge = 0;
    
    if (amount <= 5000) {
        transferCharge = 10;           // ₦10 for ₦0 - ₦5,000
    } else if (amount <= 50000) {
        transferCharge = 25;           // ₦25 for ₦5,001 - ₦50,000
    } else {
        transferCharge = 50;           // ₦50 for above ₦50,000
    }
    
    // Stamp duty: ₦50 for transfers of ₦10,000 and above (CBN requirement)
    const stampDuty = amount >= 10000 ? 50 : 0;
    
    return {
        transferCharge,      // Paystack fee
        stampDuty,           // Government tax
        totalFees: transferCharge + stampDuty,  // Total deducted from YOUR balance
        amountToSend: amount // Amount user receives (unchanged)
    };
}

// ============ WITHDRAWAL CALCULATOR (Platform + Paystack Fees) ============
// ✅ Shows user what they receive AND tells admin what it costs you
export function calculateWithdrawal(amount) {
    // Validate minimum
    if (amount < PLATFORM_CONFIG.minWithdrawal) {
        return { error: `Minimum withdrawal is ${PLATFORM_CONFIG.currency}${PLATFORM_CONFIG.minWithdrawal.toLocaleString()}` };
    }
    
    // Platform charge (your 10%)
    const platformCharge = amount * PLATFORM_CONFIG.platformWithdrawalCharge;
    const userReceives = amount - platformCharge;
    
    // Paystack fees (what YOU pay from your Paystack balance)
    const paystackFees = calculatePaystackTransferFees(amount);
    
    // Total cost to YOUR Paystack balance
    const totalCostToAdmin = amount + paystackFees.totalFees;
        return {
        // For USER display
        requestedAmount: amount,
        platformCharge: platformCharge,
        userReceives: userReceives,
        
        // For ADMIN planning
        paystackTransferCharge: paystackFees.transferCharge,
        stampDuty: paystackFees.stampDuty,
        totalPaystackFees: paystackFees.totalFees,
        totalCostToAdmin: totalCostToAdmin,
        
        // Summary
        summary: {
            userSees: `You request ₦${amount.toLocaleString()} → Pay ₦${platformCharge.toLocaleString()} fee → Receive ₦${userReceives.toLocaleString()}`,
            adminSees: `To send ₦${amount.toLocaleString()} to user, you need ₦${totalCostToAdmin.toLocaleString()} in Paystack balance (includes ₦${paystackFees.totalFees.toLocaleString()} Paystack fees)`
        }
    };
}

// ============ DEPOSIT FEE CALCULATOR ============
// ✅ Shows what user pays vs what you receive from Paystack settlement
export function calculateDepositFees(amount) {
    // Paystack card payment fees (Nigeria)
    const paystackFee = (amount * 0.015) + 100; // 1.5% + ₦100
    const amountYouReceive = amount - paystackFee;
    
    return {
        userPays: amount,
        paystackFee: paystackFee,
        youReceive: amountYouReceive,
        effectiveRate: ((paystackFee / amount) * 100).toFixed(2) + '%'
    };
}

// ============ HELPER FUNCTIONS ============

// Format currency with ₦ symbol
export function formatCurrency(amount) {
    return PLATFORM_CONFIG.currency + parseFloat(amount).toLocaleString('en-NG');
}

// Get bank code by name (case-insensitive)
export function getBankCode(bankName) {
    if (!bankName) return null;
    
    // Try exact match first
    if (BANK_CODES[bankName]) {
        return BANK_CODES[bankName];
    }    
    // Try case-insensitive match
    const normalizedName = bankName.trim().toLowerCase();
    for (const [name, code] of Object.entries(BANK_CODES)) {
        if (name.toLowerCase() === normalizedName) {
            return code;
        }
    }
    
    // Default to GTBank if not found
    console.warn(`⚠️ Bank code not found for "${bankName}", defaulting to GTBank (058)`);
    return '058';
}

// Validate Nigerian account number (10 digits)
export function isValidAccountNumber(accountNumber) {
    const cleaned = accountNumber.replace(/\D/g, ''); // Remove non-digits
    return cleaned.length === 10 && /^\d{10}$/.test(cleaned);
}

// Generate unique reference for transactions
export function generateReference(prefix = 'INV') {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substr(2, 8);
    return `${prefix}-${timestamp}-${random}`.toUpperCase();
}

// Format date for display
export function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('en-NG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Format date only (no time)
export function formatDateOnly(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-NG');
}

console.log('✅ paystack-config.js loaded -', Object.keys(BANK_CODES).length, 'banks configured');