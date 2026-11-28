// Deema — Firebase configuration
// Project: deema-428cb (set with `firebase use --add` / .firebaserc)
//
// Deploy the owner-only Firestore rules from the repository root with:
// firebase deploy --only firestore:rules

const firebaseConfig = {
  apiKey: "AIzaSyCnP3WlmJfASIUPO69uoJ_Ls0Pdr0hiCGs",
  authDomain: "deema-428cb.firebaseapp.com",
  projectId: "deema-428cb",
  storageBucket: "deema-428cb.firebasestorage.app",
  messagingSenderId: "440060241883",
  appId: "1:440060241883:web:07b19d1caf15de26b829fe"
};

window.DEEMA_FIREBASE_CONFIG = firebaseConfig;
window.DEEMA_FIREBASE_ENABLED = true;
const isLocalDeemaHost = ["localhost", "127.0.0.1", "admin.localhost"].includes(window.location.hostname);
const isRepositoryLiveServer = /\/apps\/(?:admin|storefront)\/public(?:\/|$)/.test(window.location.pathname);

if (isLocalDeemaHost && isRepositoryLiveServer) {
  window.DEEMA_STOREFRONT_URL = new URL("/apps/storefront/public/", window.location.origin).href;
  window.DEEMA_ADMIN_URL = new URL("/apps/admin/public/", window.location.origin).href;
} else if (window.location.hostname === "admin.localhost") {
  window.DEEMA_ADMIN_URL = new URL("/", window.location.origin).href;
  window.DEEMA_STOREFRONT_URL = window.location.origin.replace("admin.localhost", "localhost") + "/";
} else if (isLocalDeemaHost) {
  window.DEEMA_ADMIN_URL = new URL("/", window.location.origin).href;
  window.DEEMA_STOREFRONT_URL = new URL("/", window.location.origin).href;
} else {
  window.DEEMA_STOREFRONT_URL = "https://deemabeauty.co.za/";
  window.DEEMA_ADMIN_URL = new URL("/", window.location.origin).href;
}
