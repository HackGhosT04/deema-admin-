// Shared Deema authentication with role-based admin access.
//
// Customers and admins use the same Firebase Auth sign-in. The signed-in UID
// is checked against the Firestore `admins` registry to choose a destination.
// Any verified address at the admin domain (@deemabeauty.co.za) may claim the single
// admin seat; only the first such account ever gets it. Every admin page has a
// guard that sends unauthorized sessions to login.html.
//
// Admin email uniqueness: an admin email may NEVER double as a customer
// account. Enforced in two places:
//   * admins/{uid}.email must match the signed-in user's email, and
//     admins/by-email/index/{emailLower} maps every admin email to its uid.
//   * The `admins` collection is private — customers can't read it, so they
//     can't discover admin addresses, and the email index can't be spoofed.
//
// Only a verified address at the admin domain may claim the single admin seat.

(function () {
  "use strict";

  var IS_LOGIN_PAGE = document.body.dataset.page === "login";
  var LOCAL_PREVIEW_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]", "admin.localhost"];
  var IS_LOCAL_DASHBOARD_PREVIEW =
    document.body.dataset.page === "dashboard" &&
    window.DEEMA_FIREBASE_ENABLED !== true &&
    LOCAL_PREVIEW_HOSTS.indexOf(window.location.hostname) !== -1;
  var REDIRECT_URL = new URL("login.html", window.DEEMA_ADMIN_URL || window.location.href).href;

  // Demo dashboard data is only ever shown on a local preview host. On any
  // real (public) host the auth guard below runs and redirects unauthenticated
  // visitors to login.html — there is no preview bypass in production.
  window.DEEMA_ADMIN_PREVIEW = IS_LOCAL_DASHBOARD_PREVIEW;
  if (IS_LOCAL_DASHBOARD_PREVIEW) return;

  // ---- Firebase bootstrap (compat SDK, mirrors Deema/firebase-init.js) ----
  var SDK_BASE = "https://www.gstatic.com/firebasejs/10.12.2";
  var SDK_SCRIPTS = ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js", "firebase-storage-compat.js"];

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }

  var ADMIN_FB = (function () {
    var cfg = window.DEEMA_FIREBASE_CONFIG;
    if (!cfg) return Promise.reject(new Error("Admin auth: Firebase config missing."));
    return Promise.all(SDK_SCRIPTS.map(function (n) { return loadScript(SDK_BASE + "/" + n); }))
      .then(function () {
        var app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
        var auth = app.auth();
        var db = app.firestore();
        return auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).then(function () {
          return { app: app, auth: auth, db: db };
        });
      });
  })();

  // ---- Helpers ----

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Any verified address at this domain may claim the single admin seat.
  // Only the first such account ever gets it (enforced by admins/registry).
  var ADMIN_EMAIL_DOMAIN = "deemabeauty.co.za";
  var ADMIN_EMAIL_RE = new RegExp("^[^@\\s]+@" + ADMIN_EMAIL_DOMAIN.replace(/\./g, "\\.") + "$", "i");

  function normEmail(e) { return String(e || "").trim().toLowerCase(); }
  function isAdminBootstrapEmail(email) { return ADMIN_EMAIL_RE.test(String(email || "").trim()); }

  // True when the uid has an admin doc whose recorded email matches the
  // account's actual email. That doc is what makes the email "an admin
  // email" — unique and separate from every customer address.
  function isAdminDoc(db, user) {
    if (!user.emailVerified) return Promise.resolve(false);
    var emailLower = normEmail(user.email);
    return db.collection("admins").doc(user.uid).get().then(function (snap) {
      if (!snap.exists) return false;
      var recorded = normEmail(snap.get("email"));
      if (recorded && recorded !== emailLower) return false; // stale/foreign doc
      return db.collection("admins").doc("registry").get().then(function (registry) {
        return registry.exists && registry.get("uid") === user.uid;
      });
    });
  }

  // Reserve the email in the unique by-email index. A transaction makes the
  // claim race-free: two admins can never claim the same address, and if the
  // uid already owns the slot it is idempotent.
  function reserveEmail(db, uid, emailLower) {
    var ref = db.collection("admins").doc("by-email").collection("index").doc(emailLower);
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        if (snap.exists) {
          if (snap.get("uid") === uid) return; // already ours
          throw new Error("That email is already claimed by another admin.");
        }
        tx.set(ref, { uid: uid, claimedAt: new Date().toISOString() });
      });
    });
  }



  // True when the email is recorded in the admin email index (i.e. it is an
  // admin-only address and must not be usable as a customer account).
  window.isAdminEmail = function (email) {
    var emailLower = normEmail(email);
    if (!EMAIL_RE.test(emailLower)) return Promise.resolve(false);
    return ADMIN_FB.then(function (fb) {
      return fb.db.collection("admins").doc("by-email").collection("index").doc(emailLower).get();
    }).then(function (snap) { return snap.exists; }).catch(function () { return false; });
  };

  function friendlyError(err) {
    var code = err && err.code;
    if (code === "auth/invalid-email" || code === "auth/user-not-found" || code === "auth/wrong-password" ||
      code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") {
      return "Incorrect email or password.";
    }
    if (code === "auth/too-many-requests") return "Too many attempts. Please wait and try again.";
    if (code === "auth/network-request-failed") return "Network problem — check your connection.";
    if (code === "permission-denied") return "Firebase blocked access to admin records. Deploy the current Firestore rules, then try again.";
    return (err && err.message) || "Sign-in failed. Please try again.";
  }

  // ---- Shared sign-in (one login for customers AND admins) ----
  // Signs the person in with the same Firebase Auth project used by the
  // customer storefront, then decides where they belong:
  //   * admins/{uid} doc exists -> admin  -> { role: "admin", redirect: "admin.html" }
  //   * otherwise                -> customer -> { role: "user", redirect: "Deema/account.html" }
  var USER_DASHBOARD_URL = new URL("Deema/account.html", window.DEEMA_STOREFRONT_URL || window.location.href).href;
  var ADMIN_DASHBOARD_URL = new URL("admin.html", window.DEEMA_ADMIN_URL || window.location.href).href;

  function emailVerificationSettings(forAdmin) {
    var continueUrl = forAdmin ? window.DEEMA_ADMIN_URL : window.DEEMA_STOREFRONT_URL;
    return {
      url: new URL("login.html?verified=1", continueUrl || window.location.href).href,
      handleCodeInApp: false
    };
  }

  // Any address at the admin domain may claim the single admin seat. Email
  // verification is not required for now; the domain + single-seat rule gate it.
  function claimAdminSeat(fb, user) {
    var emailLower = normEmail(user.email);
    if (!isAdminBootstrapEmail(emailLower)) return Promise.resolve(false);
    if (!user.emailVerified) {
      var verificationRequired = new Error("Verify your admin email address before claiming dashboard access.");
      verificationRequired.friendly = verificationRequired.message;
      return Promise.reject(verificationRequired);
    }
    return fb.db.runTransaction(function (tx) {
      var regRef = fb.db.collection("admins").doc("registry");
      var userRef = fb.db.collection("admins").doc(user.uid);
      return tx.get(regRef).then(function (reg) {
        var claimed = reg.exists && reg.get("uid");
        return tx.get(userRef).then(function (own) {
          if (own.exists) {
            var recordedEmail = normEmail(own.get("email"));
            if (recordedEmail && recordedEmail !== emailLower) {
              var mismatch = new Error("This admin record belongs to a different email address.");
              mismatch.friendly = mismatch.message;
              throw mismatch;
            }
            if (claimed && claimed !== user.uid) {
              var taken = new Error("This account does not have admin access. The single admin seat is already claimed.");
              taken.friendly = taken.message;
              throw taken;
            }
            if (!claimed) {
              tx.set(regRef, { uid: user.uid, email: emailLower, claimedAt: new Date().toISOString() });
            }
            return;
          }
          if (claimed) {
            var taken = new Error("This account does not have admin access. The single admin seat is already claimed.");
            taken.friendly = taken.message;
            throw taken;
          }
          tx.set(userRef, { role: "owner", email: user.email, createdAt: new Date().toISOString() });
          tx.set(regRef, { uid: user.uid, email: emailLower, claimedAt: new Date().toISOString() });
        });
      });
    }).then(function () { return true; }).catch(function (err) {
      // permission-denied (rules not yet deployed / seat claimed) -> not admin
      if (err.friendly) throw err;
      if (err && err.code === "permission-denied") {
        var rulesError = new Error("Firebase blocked admin setup. Deploy the updated Firestore rules, then sign in again.");
        rulesError.friendly = rulesError.message;
        throw rulesError;
      }
      throw err;
    });
  }

  function resolveSignedInUser(fb, user) {
    return isAdminDoc(fb.db, user).then(function (isAdmin) {
      if (isAdmin) {
        return reserveEmail(fb.db, user.uid, normEmail(user.email)).then(function () {
          return { role: "admin", redirect: ADMIN_DASHBOARD_URL, uid: user.uid, email: user.email };
        });
      }
      return claimAdminSeat(fb, user).then(function (claimed) {
        if (!claimed) {
          return { role: "user", redirect: USER_DASHBOARD_URL, uid: user.uid, email: user.email };
        }
        return reserveEmail(fb.db, user.uid, normEmail(user.email)).then(function () {
          return { role: "admin", redirect: ADMIN_DASHBOARD_URL, uid: user.uid, email: user.email };
        });
      });
    });
  }

  window.unifiedSignIn = function (email, password) {
    var emailTrimmed = String(email || "").trim();
    if (!EMAIL_RE.test(normEmail(emailTrimmed))) {
      var m = "Enter a valid email address.";
      return Promise.reject(Object.assign(new Error(m), { friendly: m }));
    }
    return ADMIN_FB.then(function (fb) {
      return fb.auth.signInWithEmailAndPassword(emailTrimmed, password).then(function (cred) {
        return cred.user.reload().then(function () {
          if (cred.user.emailVerified) return resolveSignedInUser(fb, cred.user);
          return cred.user.sendEmailVerification(emailVerificationSettings(isAdminBootstrapEmail(cred.user.email)))
            .then(function () {
              return { role: "verification", email: cred.user.email, message: "We sent a verification link. Check your inbox and spam folder." };
            })
            .catch(function (error) {
              if (error.code === "auth/too-many-requests") {
                return { role: "verification", email: cred.user.email, message: "A verification link was sent recently. Check your inbox and spam folder before requesting another." };
              }
              throw error;
            });
        });
      });
    }).catch(function (err) {
      if (!err.friendly) err.friendly = friendlyError(err);
      throw err;
    });
  };

  window.unifiedGoogleSignIn = function () {
    return ADMIN_FB.then(function (fb) {
      var provider = new firebase.auth.GoogleAuthProvider();
      return fb.auth.signInWithPopup(provider).then(function (cred) {
        return cred.user.reload().then(function () {
          if (cred.user.emailVerified) return resolveSignedInUser(fb, cred.user);
          return cred.user.sendEmailVerification(emailVerificationSettings(isAdminBootstrapEmail(cred.user.email))).then(function () {
            return { role: "verification", email: cred.user.email };
          });
        });
      });
    }).catch(function (err) {
      if (!err.friendly) err.friendly = friendlyError(err);
      throw err;
    });
  };

  // Registration for the configured bootstrap email sends verification first.
  // The admin seat is claimed later, only after that address is verified.
  window.unifiedRegister = function (firstName, lastName, email, password) {
    var emailLower = normEmail(email);
    if (!EMAIL_RE.test(emailLower)) {
      var m0 = "Enter a valid email address.";
      return Promise.reject(Object.assign(new Error(m0), { friendly: m0 }));
    }
    var wantsAdmin = isAdminBootstrapEmail(emailLower);
    return ADMIN_FB.then(function (fb) {
      return fb.auth.createUserWithEmailAndPassword(emailLower, password).then(function (cred) {
        var user = cred.user;
        return user.sendEmailVerification(emailVerificationSettings(wantsAdmin)).then(function () {
          if (wantsAdmin) return { role: "verification", email: user.email };
          var profile = {
            firstName: String(firstName || "").trim() || emailLower.split("@")[0],
            lastName: String(lastName || "").trim(),
            email: user.email,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          };
          return fb.db.collection("profiles").doc(user.uid).set(profile)
            .then(function () {
              return { role: "verification", email: emailLower };
            });
        });
      });
    }).catch(function (err) {
      if (!err.friendly) {
        var code = err && err.code;
        if (code === "auth/email-already-in-use") err.friendly = "An account with this email already exists. Try signing in.";
        else if (code === "auth/weak-password") err.friendly = "Password must be at least 6 characters.";
        else if (code === "permission-denied") err.friendly = "The account was created and verification was sent, but its profile could not be saved. Verify your email, then sign in again.";
        else err.friendly = friendlyError(err);
      }
      throw err;
    });
  };

  window.unifiedResendEmailVerification = function () {
    return ADMIN_FB.then(function (fb) {
      var user = fb.auth.currentUser;
      if (!user) throw new Error("Sign in again before requesting a verification email.");
      return user.sendEmailVerification(emailVerificationSettings(isAdminBootstrapEmail(user.email)));
    });
  };

  window.unifiedConfirmEmailVerification = function () {
    return ADMIN_FB.then(function (fb) {
      var user = fb.auth.currentUser;
      if (!user) throw new Error("Sign in with the account you just verified.");
      return user.reload().then(function () {
        if (!user.emailVerified) {
          var error = new Error("Your email is not verified yet. Open the link in your inbox, then try again.");
          error.code = "auth/email-not-verified";
          throw error;
        }
        return user.getIdToken(true).then(function () {
          return resolveSignedInUser(fb, user);
        });
      });
    });
  };

  window.unifiedSignOut = function () {
    return ADMIN_FB.then(function (fb) { return fb.auth.signOut(); });
  };

  window.unifiedPasswordReset = function (email) {
    var emailTrimmed = String(email || "").trim();
    if (!EMAIL_RE.test(normEmail(emailTrimmed))) {
      var message = "Enter a valid email address.";
      return Promise.reject(Object.assign(new Error(message), { friendly: message }));
    }
    return ADMIN_FB.then(function (fb) {
      var actionCodeSettings = {
        url: new URL("Deema/reset-password.html?reset=complete", window.DEEMA_STOREFRONT_URL || window.location.href).href,
        handleCodeInApp: false
      };
      return fb.auth.sendPasswordResetEmail(emailTrimmed, actionCodeSettings);
    }).catch(function (err) {
      if (err && (err.code === "auth/user-not-found" || err.code === "auth/email-not-found")) return;
      if (!err.friendly) err.friendly = friendlyError(err);
      throw err;
    });
  };

  // ---- Product catalogue (admin uploads) ----
  // Uploaded products live in the Firestore `products` collection; product
  // images go to Cloud Storage under products/<uid>/<timestamp>-<name>.
  // Only verified admins may write (see firestore.rules / storage.rules).

  function productData(doc) {
    var d = doc.data() || {};
    return {
      id: doc.id,
      name: d.name || "",
      description: d.description || "",
      subtitle: d.subtitle || "",
      ingredients: d.ingredients || "",
      directions: Array.isArray(d.directions) ? d.directions : [],
      price: Number(d.price) || 0,
      stock: Number(d.stock) || 0,
      reservedStock: Number(d.reservedStock) || 0,
      category: d.category || "",
      badge: d.badge || "",
      isBundle: d.isBundle === true,
      imageUrl: d.imageUrl || "",
      imageAlt: d.imageAlt || "",
      imagePath: d.imagePath || "",
      visible: d.visible !== false,
      createdAt: d.createdAt
    };
  }

  window.adminListProducts = function () {
    return ADMIN_FB.then(function (fb) {
      return fb.db.collection("products").orderBy("createdAt", "desc").get();
    }).then(function (snap) {
      return snap.docs.map(productData);
    });
  };

  window.adminSaveProduct = function (product, imageFile) {
    return ADMIN_FB.then(function (fb) {
      var user = fb.auth.currentUser;
      if (!user) return Promise.reject(new Error("Not signed in."));
      var stock = Number(product.stock);
      var reservedStock = Number(product.reservedStock);
      if (!Number.isSafeInteger(stock) || stock < 0 || stock > 100000 ||
          !Number.isSafeInteger(reservedStock) || reservedStock < 0 || reservedStock > stock) {
        return Promise.reject(new Error("Available stock must be a whole number, and total stock must include all reserved units."));
      }
      var payload = {
        name: String(product.name || "").trim(),
        description: String(product.description || "").trim(),
        subtitle: String(product.subtitle || "").trim(),
        ingredients: String(product.ingredients || "").trim(),
        directions: Array.isArray(product.directions) ? product.directions : [],
        price: Number(product.price) || 0,
        stock: stock,
        reservedStock: reservedStock,
        category: String(product.category || "").trim(),
        badge: String(product.badge || "").trim(),
        isBundle: product.isBundle === true,
        visible: product.visible !== false,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      if (!payload.name) return Promise.reject(new Error("Product needs a name."));

      var upload = imageFile
        ? uploadProductImage(fb, user.uid, imageFile)
        : Promise.resolve(null);

      return upload.then(function (img) {
        if (img) {
          payload.imageUrl = img.url;
          payload.imagePath = img.path;
          payload.imageAlt = "Photo of " + payload.name;
        }
        if (product.id) {
          return fb.db.collection("products").doc(product.id).update(payload)
            .then(function () { return product.id; });
        }
        payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        payload.ownerUid = user.uid;
        return fb.db.collection("products").add(payload)
          .then(function (ref) { return ref.id; });
      });
    });
  };

  function uploadProductImage(fb, uid, file) {
    if (!fb.app) return Promise.reject(new Error("Storage unavailable."));
    var storage = firebase.storage(fb.app);
    var safe = String(file.name || "image").replace(/[^a-zA-Z0-9._-]/g, "_");
    var path = "products/" + uid + "/" + Date.now() + "-" + safe;
    var task = storage.ref(path).put(file, { contentType: file.type || "image/jpeg" });
    return task.then(function (snap) { return snap.ref.getDownloadURL(); })
      .then(function (url) { return { url: url, path: path }; });
  }

  window.adminDeleteProduct = function (product) {
    return ADMIN_FB.then(function (fb) {
      var drop = product.imagePath
        ? firebase.storage(fb.app).ref(product.imagePath).delete()
        : Promise.resolve();
      return drop.then(function () {
        return fb.db.collection("products").doc(product.id).delete();
      });
    });
  };

  // Sign the admin out (ends the real Firebase session).
  window.adminLogout = function () {
    return ADMIN_FB.then(function (fb) { return fb.auth.signOut(); }).catch(function () { /* already out */ });
  };

  // Page guard: waits for the auth state, enforces the admin session.
  //   cb(user) runs only when a verified admin is signed in.
  window.adminGuard = function (cb) {
    return ADMIN_FB.then(function (fb) {
      return new Promise(function (resolve) {
        var done = false;
        var off = fb.auth.onAuthStateChanged(function (user) {
          if (done) return;
          done = true;
          off();
          if (!user) { location.replace(REDIRECT_URL); return; }
          isAdminDoc(fb.db, user).then(function (ok) {
            if (!ok) {
              // Signed in but not an admin (e.g. a customer account on
              // this browser) — clear it and bounce to the login page.
              fb.auth.signOut().then(function () { location.replace(REDIRECT_URL); });
              return;
            }
            if (cb) cb(user);
            resolve(user);
          }, function () { location.replace(REDIRECT_URL); });
        });
      });
    }).catch(function (err) {
      console.error("Admin guard failed:", err);
      location.replace(REDIRECT_URL);
    });
  };

  // Hook for page scripts (admin.js): resolves with { app, auth, db } only
  // after a verified admin session exists; rejects otherwise.
  window.adminReady = function () {
    return window.adminGuard().then(function (user) {
      return ADMIN_FB.then(function (fb) {
        return { app: fb.app, auth: fb.auth, db: fb.db, user: user };
      });
    });
  };

  // On every page except the login page, guard automatically.
  if (!IS_LOGIN_PAGE) window.adminGuard();

  // Real logout: any Logout control (sidebar link or user-menu button)
  // ends the Firebase session before navigating.
  document.addEventListener("click", function (e) {
    var el = e.target.closest('a[href="login.html"], button[data-v="login.html"]');
    if (!el) return;
    e.preventDefault();
    window.adminLogout().finally(function () { location.href = REDIRECT_URL; });
  });
})();
