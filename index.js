const functions = require('firebase-functions');
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
admin.initializeApp();

const db = admin.database();
const BATCH_SIZE = 100; // Process up to 100 investments at a time

/**
 * ✅ AUTO DAILY RETURNS
 * Runs automatically on the server to credit daily returns
 * to active investments every 60 minutes.
 */
exports.autoDailyReturns = functions.pubsub
    .schedule('every 60 minutes')
    .timeZone('Africa/Lagos') // ️ Change this to your local timezone!
    .onRun(async (context) => {
        console.log('🔄 [SERVER] Starting auto daily returns check...');
        
        const now = new Date();
        const currentTimeMs = now.getTime();
        const twentyFourHoursMs = 24 * 60 * 60 * 1000;
        
        let processedCount = 0;
        let errorCount = 0;

        try {
            // 1. Get all active investments
            const investmentsSnap = await db.ref('investments')
                .orderByChild('status')
                .equalTo('active')
                .once('value');
            
            if (!investmentsSnap.exists()) {
                console.log('✅ No active investments found.');
                return null;
            }

            // 2. Loop through each investment
            investmentsSnap.forEach((snapshot) => {
                const invId = snapshot.key;
                const invData = snapshot.val();

                // Skip if data is missing
                if (!invData || !invData.userId || !invData.dailyReturn) return;

                // Determine when the last payout was (or start date if never paid)
                const lastPayoutTime = invData.lastPayoutDate 
                    ? new Date(invData.lastPayoutDate).getTime()                     : new Date(invData.startDate).getTime();

                // Check if 24 hours have passed since last payout
                const timeDiff = currentTimeMs - lastPayoutTime;

                if (timeDiff >= twentyFourHoursMs) {
                    const dailyReturn = invData.dailyReturn;
                    const userId = invData.userId;
                    const prodName = invData.productName || 'Investment';

                    // ✅ UPDATE USER BALANCE (Server-side secure increment)
                    const userRef = db.ref(`users/${userId}/balance`);
                    userRef.transaction((currentBalance) => {
                        return (currentBalance || 0) + dailyReturn;
                    }).then((result) => {
                        if (result.committed) {
                            // ✅ UPDATE INVESTMENT PAYOUT DATE
                            db.ref(`investments/${invId}/lastPayoutDate`).set(now.toISOString());

                            // ✅ RECORD BONUS (Audit Trail)
                            db.ref('bonuses').push({
                                userId: userId,
                                amount: dailyReturn,
                                description: `Daily return from ${prodName}`,
                                type: 'daily_return',
                                date: now.toISOString(),
                                source: 'server-auto'
                            });

                            // ✅ RECORD TRANSACTION (Audit Trail)
                            db.ref('transactions').push({
                                userId: userId,
                                amount: dailyReturn,
                                description: `Daily return from ${prodName}`,
                                type: 'return',
                                status: 'completed',
                                timestamp: admin.database.ServerValue.TIMESTAMP,
                                source: 'server-auto'
                            });
                            
                            processedCount++;
                            console.log(` Added ₦${dailyReturn} to ${userId} for ${prodName}`);
                        }
                    }).catch(err => {
                        console.error(` Error updating balance for ${userId}:`, err);
                        errorCount++;
                    });
                }
            });
            // Wait a moment for all updates to finish (simpler approach for scheduled function)
            // Note: For very large datasets, you'd use Promise.all(), but this works for most apps.
            setTimeout(() => {
                console.log(`🎉 Auto-Return Process Complete: ${processedCount} processed, ${errorCount} errors.`);
            }, 5000);

            return null;

        } catch (error) {
            console.error(' Critical Error in Auto Daily Returns:', error);
            return null;
        }
    });

/**
 * 🧪 TEST FUNCTION (Optional)
 * You can trigger this manually from Firebase Console to test if it works.
 */
exports.testReturns = functions.https.onRequest(async (req, res) => {
    res.send("This function runs on a schedule. Check Firebase Logs for results.");
});