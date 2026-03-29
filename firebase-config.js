// firebase-config.js - Upgraded with all required exports + debug mode
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { 
    getDatabase, 
    ref, 
    set, 
    get, 
    child, 
    update, 
    remove, 
    onValue, 
    push, 
    serverTimestamp, 
    increment 
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyCtJ7zv1FoXx4xFsFwgFy8wNtnJC9Cyrbo",
    authDomain: "investment-41ad6.firebaseapp.com",
    databaseURL: "https://investment-41ad6-default-rtdb.firebaseio.com",
    projectId: "investment-41ad6",
    storageBucket: "investment-41ad6.firebasestorage.app",
    messagingSenderId: "711442470376",
    appId: "1:711442470376:web:2d5fc3bfc0cd7cef3f805d"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize services
export const auth = getAuth(app);
export const db = getDatabase(app);

// Export all database functions needed by dashboard.js
export { 
    ref, 
    set, 
    get, 
    child, 
    update, 
    remove, 
    onValue, 
    push, 
    serverTimestamp, 
    increment,
    onAuthStateChanged  // Added for flexibility
};

// 🔍 DEBUG MODE: Log Firebase initialization
console.log('🔥 Firebase initialized:', {
    app: app.name,
    auth: !!auth,
    db: !!db,
    databaseURL: firebaseConfig.databaseURL
});

// Optional: Enable Firebase debug logging (uncomment for troubleshooting)
// import { setLogLevel } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
// setLogLevel('debug');