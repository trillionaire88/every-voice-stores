/* Every Voice Pty Ltd (ABN 37 696 098 218) — GST-Free Stripe Checkout & Invoice Handler
 * Not registered for GST — no GST added; invoices are never labelled "Tax Invoice".
 */
(function () {
  "use strict";

  var DEFAULT_CONFIG = {
    merchant: {
      legalName: "Every Voice Pty Ltd",
      abn: "37 696 098 218",
      location: "Brisbane, QLD, Australia",
      currency: "AUD",
      gstRegistered: false,
      automaticTaxEnabled: false,
      gstNotice: "Not registered for GST — no GST added",
      invoiceNotice:
        "Every Voice Pty Ltd (ABN 37 696 098 218) is not registered for GST. No GST is added and invoices are not labelled Tax Invoice.",
      contactEmail: "jeremy@everyvoicegroup.com",
      contactPhone: "0439 303 839"
    },
    verifiedPaymentLinks: {
      "home-record-book": {
        "Single sample": {
          productName: "Home Record Book Single sample",
          amountAud: 39,
          url: "https://buy.stripe.com/fZu3cpe4x6MLbfv92K0co04"
        },
        "25-pack": {
          productName: "Home Record Book 25-pack",
          amountAud: 599,
          url: "https://buy.stripe.com/9B64gtbWpfjh5Vb3Iq0co05"
        },
        "50-pack": {
          productName: "Home Record Book 50-pack",
          amountAud: 1050,
          url: "https://buy.stripe.com/8x2fZbf8Bfjh97nfr80co06"
        }
      }
    },
    stores: {}
  };

  var config = DEFAULT_CONFIG;

  function currentStoreSlug() {
    var path = window.location.pathname || "";
    var match = path.match(/\/([^/]+)\.html$/i);
    return match ? match[1] : "every-voice-store";
  }

  function currentStoreName() {
    var h1 = document.querySelector("header .brand") || document.querySelector("h1");
    return h1 ? h1.textContent.trim() : currentStoreSlug();
  }

  function getLiveCart() {
    try {
      if (typeof cart !== "undefined" && Array.isArray(cart)) return cart;
    } catch (_) {}
    if (Array.isArray(window.cart)) return window.cart;
    return [];
  }

  function findVerifiedLink(slug, sku) {
    var store = config.stores && config.stores[slug];
    if (store && store.links && store.links[sku]) return store.links[sku];
    var verified = config.verifiedPaymentLinks || {};
    if (verified[slug] && verified[slug][sku]) return verified[slug][sku];
    return null;
  }

  function injectStyles() {
    if (document.getElementById("ev-stripe-styles")) return;
    var style = document.createElement("style");
    style.id = "ev-stripe-styles";
    style.textContent = [
      ".ev-stripe-btn{width:100%;margin-top:10px;background:#635bff;color:#ffffff;border:0;padding:13px 16px;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit;display:block;text-align:center;text-decoration:none}",
      ".ev-stripe-btn:hover{filter:brightness(1.08)}",
      ".ev-stripe-note{margin:10px 0 0;font-size:11.5px;line-height:1.45;opacity:.85}",
      ".ev-stripe-backdrop{position:fixed;inset:0;background:rgba(2,6,23,.72);z-index:120;display:none;align-items:center;justify-content:center;padding:16px}",
      ".ev-stripe-backdrop.open{display:flex}",
      ".ev-stripe-modal{background:#0f172a;color:#f1f5f9;border:1px solid #334155;border-radius:16px;max-width:540px;width:100%;max-height:90vh;overflow-y:auto;padding:22px;box-shadow:0 24px 64px rgba(0,0,0,.55);font-family:system-ui,-apple-system,sans-serif}",
      ".ev-stripe-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}",
      ".ev-stripe-head h3{margin:0;font-size:18px;color:#fff}",
      ".ev-stripe-close{background:#1e293b;color:#f1f5f9;border:1px solid #334155;border-radius:8px;width:32px;height:32px;cursor:pointer;font-size:18px;line-height:1}",
      ".ev-stripe-badge{display:inline-block;background:#1e293b;border:1px solid #475569;color:#cbd5e1;font-size:11.5px;padding:4px 10px;border-radius:999px;margin-bottom:12px}",
      ".ev-stripe-summary{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:12px 14px;margin:12px 0;font-size:13px;line-height:1.55}",
      ".ev-stripe-summary ul{margin:6px 0 8px 18px;padding:0}",
      ".ev-stripe-actions{display:flex;flex-direction:column;gap:10px;margin-top:14px}",
      ".ev-stripe-btn.secondary{background:#1e293b;border:1px solid #475569;color:#f1f5f9}",
      ".ev-stripe-btn.instant{background:#16a34a;color:#ffffff}",
      ".ev-stripe-status{margin-top:10px;font-size:12.5px;color:#86efac;min-height:18px}"
    ].join("");
    document.head.appendChild(style);
  }

  function ensureModal() {
    var existing = document.getElementById("evStripeBackdrop");
    if (existing) return existing;
    var backdrop = document.createElement("div");
    backdrop.id = "evStripeBackdrop";
    backdrop.className = "ev-stripe-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "evStripeTitle");
    backdrop.innerHTML =
      '<div class="ev-stripe-modal">' +
      '  <div class="ev-stripe-head">' +
      '    <h3 id="evStripeTitle">Stripe Checkout &amp; Invoice (AUD, No GST)</h3>' +
      '    <button type="button" class="ev-stripe-close" id="evStripeClose" aria-label="Close">&times;</button>' +
      "  </div>" +
      '  <div class="ev-stripe-badge" id="evStripeBadge"></div>' +
      '  <div class="ev-stripe-summary" id="evStripeSummary"></div>' +
      '  <div class="ev-stripe-actions" id="evStripeActions"></div>' +
      '  <div class="ev-stripe-status" id="evStripeStatus" role="status" aria-live="polite"></div>' +
      "</div>";
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) backdrop.classList.remove("open");
    });
    document.body.appendChild(backdrop);
    document.getElementById("evStripeClose").addEventListener("click", function () {
      backdrop.classList.remove("open");
    });
    return backdrop;
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function openStripeModal() {
    var backdrop = ensureModal();
    var m = config.merchant || DEFAULT_CONFIG.merchant;
    var slug = currentStoreSlug();
    var storeName = currentStoreName();
    var items = getLiveCart();

    var nameInput = document.getElementById("customer_name");
    var emailInput = document.getElementById("customer_email");
    var addrInput = document.getElementById("shipping_address");
    var customerName = nameInput ? nameInput.value.trim() : "";
    var customerEmail = emailInput ? emailInput.value.trim() : "";
    var shippingAddress = addrInput ? addrInput.value.trim() : "";

    var badge = document.getElementById("evStripeBadge");
    badge.textContent = m.legalName + " · ABN " + m.abn + " · " + m.gstNotice;

    var summary = document.getElementById("evStripeSummary");
    var actions = document.getElementById("evStripeActions");
    var status = document.getElementById("evStripeStatus");
    status.textContent = "";
    actions.innerHTML = "";

    var total = items.reduce(function (s, i) {
      return s + Number(i.price || 0) * Number(i.qty || 1);
    }, 0);

    var instantMatch = null;
    if (items.length === 1) {
      instantMatch = findVerifiedLink(slug, items[0].sku);
    }

    if (!items.length) {
      summary.innerHTML =
        "<p style='margin:0 0 8px'><strong>No items in your cart yet.</strong></p>" +
        "<p style='margin:0'>" +
        escapeHtml(m.invoiceNotice) +
        " Add items to your cart or send a quote request and we will issue a written quote with a secure Stripe Invoice payment link (AUD, no GST added) once stock and freight are confirmed.</p>";
    } else {
      var listHtml = items
        .map(function (it) {
          return (
            "<li>" +
            escapeHtml(it.name) +
            " (" +
            escapeHtml(it.sku) +
            ") &times; " +
            Number(it.qty || 1) +
            " &mdash; A$" +
            (Number(it.price || 0) * Number(it.qty || 1)).toFixed(2) +
            "</li>"
          );
        })
        .join("");
      summary.innerHTML =
        "<strong>" +
        escapeHtml(storeName) +
        " — Quote / Stripe Invoice Summary</strong>" +
        "<ul>" +
        listHtml +
        "</ul>" +
        "<div><strong>Estimated Total: A$" +
        total.toFixed(2) +
        " AUD (No GST added)</strong></div>" +
        "<div style='margin-top:6px;font-size:12px;color:#94a3b8'>" +
        escapeHtml(m.invoiceNotice) +
        " Freight and supplier availability are confirmed in writing before payment is taken.</div>";
    }

    if (instantMatch && instantMatch.url) {
      var instantBtn = document.createElement("a");
      instantBtn.className = "ev-stripe-btn instant";
      instantBtn.href = instantMatch.url;
      instantBtn.target = "_blank";
      instantBtn.rel = "noopener noreferrer";
      instantBtn.textContent =
        "Pay Now via Stripe Checkout — A$" + Number(instantMatch.amountAud).toFixed(2) + " AUD (No GST)";
      actions.appendChild(instantBtn);
    }

    var linesText = items.length
      ? items
          .map(function (i) {
            return i.name + " (" + i.sku + ") x " + i.qty + " @ A$" + Number(i.price).toFixed(2);
          })
          .join("\n")
      : "(General quote enquiry)";

    var bodyText =
      "Stripe Invoice Request (AUD — No GST added)\n" +
      "Store: " +
      storeName +
      " (" +
      slug +
      ")\n" +
      "Seller: " +
      m.legalName +
      " (ABN " +
      m.abn +
      ", not registered for GST)\n\n" +
      "Customer Name: " +
      (customerName || "[Please enter your name]") +
      "\n" +
      "Customer Email: " +
      (customerEmail || "[Please enter your email]") +
      "\n" +
      "Delivery Address (AU): " +
      (shippingAddress || "[Please enter your delivery postcode/address]") +
      "\n\n" +
      "Items:\n" +
      linesText +
      "\n\n" +
      (items.length ? "Estimated Subtotal: A$" + total.toFixed(2) + " AUD (no GST added)\n" : "") +
      "Please confirm supplier availability, freight, and send a GST-free Stripe Invoice link (standard invoice, not a tax invoice).";

    var mailtoUrl =
      "mailto:" +
      m.contactEmail +
      "?subject=" +
      encodeURIComponent("Stripe Invoice Request (No GST) — " + storeName) +
      "&body=" +
      encodeURIComponent(bodyText);

    var emailBtn = document.createElement("a");
    emailBtn.className = "ev-stripe-btn";
    emailBtn.href = mailtoUrl;
    emailBtn.textContent = "Request Written Quote & Stripe Invoice (AUD, No GST)";
    emailBtn.addEventListener("click", function () {
      status.textContent =
        "Opening your email client to request a GST-free Stripe Invoice from " + m.contactEmail + ".";
      if (items.length && customerEmail) {
        fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            store_slug: slug,
            payment_method: "stripe_invoice_no_gst",
            items: items.map(function (i) {
              return { sku: i.sku, qty: i.qty };
            }),
            sku: items[0].sku,
            qty: items[0].qty,
            customer_name: customerName,
            customer_email: customerEmail,
            shipping_address: shippingAddress
          })
        }).catch(function () {});
      }
    });
    actions.appendChild(emailBtn);

    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "ev-stripe-btn secondary";
    copyBtn.textContent = "Copy Quote Request Details";
    copyBtn.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(bodyText)
          .then(function () {
            status.textContent = "Copied quote details. Send to " + m.contactEmail + " or call " + m.contactPhone + ".";
          })
          .catch(function () {
            status.textContent = "Email " + m.contactEmail + " or call " + m.contactPhone + ".";
          });
      } else {
        status.textContent = "Email " + m.contactEmail + " or call " + m.contactPhone + ".";
      }
    });
    actions.appendChild(copyBtn);

    backdrop.classList.add("open");
  }

  function enhanceStorefront() {
    injectStyles();
    var drawer = document.getElementById("cartDrawer");
    if (drawer && !document.getElementById("evStripeCheckoutBtn")) {
      var form = drawer.querySelector("form");
      if (form) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.id = "evStripeCheckoutBtn";
        btn.className = "ev-stripe-btn";
        btn.textContent = "Request Quote / Pay via Stripe Invoice (No GST)";
        btn.addEventListener("click", openStripeModal);
        form.insertAdjacentElement("afterend", btn);

        var note = document.createElement("p");
        note.className = "ev-stripe-note";
        note.textContent =
          "Every Voice Pty Ltd (ABN 37 696 098 218) — Not registered for GST (no GST added; invoices are not labelled Tax Invoice).";
        btn.insertAdjacentElement("afterend", note);
      }
    }

    var askSection = document.getElementById("ask");
    if (askSection && !askSection.querySelector(".ev-stripe-ask-note")) {
      var askNote = document.createElement("p");
      askNote.className = "ask-note ev-stripe-ask-note";
      askNote.style.marginTop = "12px";
      askNote.textContent =
        "Confirmed quotes can be settled securely via Stripe Checkout / Stripe Invoice (Card, Apple Pay, Google Pay, or Private Bank Transfer via Stripe Invoice — No GST added, Every Voice Pty Ltd ABN 37 696 098 218).";
      var askBox = askSection.querySelector(".ask") || askSection;
      askBox.appendChild(askNote);
    }
  }

  function init() {
    enhanceStorefront();
    fetch("../stripe-config.json")
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (loaded) {
        if (loaded && loaded.merchant) config = loaded;
      })
      .catch(function () {});
  }

  window.EveryVoiceStripe = {
    openModal: openStripeModal,
    getConfig: function () {
      return config;
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
